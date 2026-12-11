import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  diagnosticReferences, matchCopilotShipment, normalizeServiceMode, prepareChargeCode,
  validateCopilotRequest, validateCopilotResponse
} from './copilot.js'
import { createRateTable, initialWorkspace, pricingOptions, publishDraft } from './workspace.js'
import { defaultsForBasis } from './pricing.js'

const charge = {
  freightMode: 'SEA', chargeBasis: 'CBM', pricingOption: pricingOptions[0],
  rateType: 'custom', identifier: 'TEST'
}
const cases = { 'Door to Door': 'D2D', 'Door to Port': 'D2P', 'Port to Door': 'P2D', 'Port to Port': 'P2P' }

for (const [serviceMode, code] of Object.entries(cases)) {
  test(`Copilot maps ${serviceMode} to ${code} and preserves the custom rate type`, () => {
    assert.equal(normalizeServiceMode(code.toLowerCase()), serviceMode)
    assert.equal(normalizeServiceMode(serviceMode.replaceAll(' ', '-')), serviceMode)
    const result = prepareChargeCode(initialWorkspace(), { ...charge, serviceMode })
    assert.equal(result.chargeCode, `SEA_${code}_TEST`)
    assert.equal(result.rateType, 'custom')
    assert.equal(result.valid, true)
  })
}

test('invalid service or model payload cannot produce an applicable charge code', () => {
  assert.equal(normalizeServiceMode('wrong door to port'), null)
  assert.equal(prepareChargeCode(initialWorkspace(), { ...charge, serviceMode: 'wrong door to port' }), null)
  assert.equal(validateCopilotResponse('shipping', { cbm: '1.2' }), false)
  assert.equal(validateCopilotResponse('shipping', { packageQuantity: 2.5 }), false)
  assert.equal(validateCopilotResponse('shipping', { cbm: 1.2, secretExtra: true }), false)
  assert.equal(validateCopilotRequest({ feature: 'shipping', text: 'May shipment', context: { clients: [] } }), false)
  assert.equal(validateCopilotRequest({ feature: 'shipping', text: 'May shipment', context: {} }), true)
})

test('shipping matches a valid configured route and quantity before deciding ambiguity', () => {
  const workspace = initialWorkspace()
  workspace.rateTables = []
  for (const name of ['MATCH', 'TOO_SMALL', 'WRONG_ROUTE']) {
    const pricing = defaultsForBasis('CBM')
    if (name === 'WRONG_ROUTE') {
      for (const config of Object.values(pricing)) {
        config.routes = [config.routes.find(row => row.origin !== 'Manila')]
        config.zones = []
      }
    }
    if (name === 'TOO_SMALL') {
      for (const config of Object.values(pricing)) {
        config.brackets = [{ min: 0, max: 0.01 }]
        for (const row of [...config.routes, ...config.zones]) row.rates = row.rates.slice(0, 1)
      }
    }
    workspace.rateTables.push(publishDraft(createRateTable(workspace, {
      ...charge, type: 'publish', serviceMode: 'Door to Port', name, identifier: name, pricing
    }), workspace))
  }

  const details = {
    client: 'CLI-0001', origin: 'manila', destination: 'Pampanga', rateType: 'publish',
    length: 40, width: 30, height: 25, packageQuantity: 2, unit: 'cm', serviceMode: 'D2P'
  }
  const preview = matchCopilotShipment(workspace, details)
  assert.equal(preview.valid, true)
  assert.equal(preview.match.table.chargeCode, 'SEA_D2P_MATCH')
  assert.equal(preview.match.form.cbm, 0.06)
  workspace.clients[0].status = 'inactive'
  assert.equal(matchCopilotShipment(workspace, details).valid, false)
})

test('shipping honors an explicitly selected legacy strategy and asks when ambiguous', () => {
  const workspace = initialWorkspace()
  const details = {
    client: 'ABC Trading Corporation', weightKg: 25, origin: 'Manila', destination: 'Pampanga',
    chargeCode: 'PUB-0001'
  }
  assert.equal(matchCopilotShipment(workspace, details).valid, false)
  const preferred = matchCopilotShipment(workspace, { ...details, pricingOption: pricingOptions[1] })
  assert.equal(preferred.valid, true)
  assert.equal(preferred.match.form.strategy, 'minimum')
})

test('diagnostics prioritize blocking findings, omit source data, and validate references', () => {
  const references = diagnosticReferences([
    { level: 'warning', message: 'Private client name', suggestedRate: 123, fixable: true },
    { level: 'error', category: 'Charge Code Issues' }
  ])
  assert.deepEqual(references.map(item => item.severity), ['error', 'warning'])
  assert.doesNotMatch(JSON.stringify(references), /Private client name|123/)
  const priority = { findingId: 1, explanation: 'Review classification', correction: 'Check the charge code' }
  assert.equal(validateCopilotResponse('diagnostics', { summary: 'Review rates', priorities: [priority] }, references), true)
  assert.equal(validateCopilotResponse('diagnostics', { summary: 'Review rates', priorities: [{ ...priority, findingId: 99 }] }, references), false)
})
