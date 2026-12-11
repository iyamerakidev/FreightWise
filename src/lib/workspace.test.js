import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initialWorkspace, buildChargeCode, chargeCodeError, createRateTable, publishDraft, recommendRates, calculateBatch, calculateClient, demoShipment, demoRateFields, clone, eligibleTables, pricingOptions } from './workspace.js'
import { defaultsForBasis, calculate, bracketError, cargoVolume, pricingForBasis, inheritBracketRates } from './pricing.js'

import { filterDiagnosticIssues, inspectRateTable } from './rateResolution.js'

test('charge codes are generated deterministically in required format', () => {
  assert.equal(buildChargeCode({ freightMode: 'SEA', serviceMode: 'Port to Port', identifier: 'bulk test' }), 'SEA_P2P_BULK_TEST')
})

test('duplicate charge codes are rejected for newly created rate tables', () => {
  const workspace = initialWorkspace()
  const input = { name: 'New Demo Rate', type: 'publish', effectiveDate: '2026-12-11', freightMode: 'AIR', serviceMode: 'Door to Door', chargeBasis: 'KG', pricingOption: 'Fixed Bracket Pricing', identifier: 'UNIQUE', chargeCode: 'AIR_D2D_UNIQUE' }
  const first = createRateTable(workspace, input)
  workspace.rateTables.push(first)
  assert.match(chargeCodeError(workspace, 'AIR_D2D_UNIQUE'), /already in use/)
  assert.throws(() => createRateTable(workspace, { ...input, name: 'Another Demo Rate' }), /already in use/)
})

test('new table rejects incomplete charge-code shape', () => {
  const workspace = initialWorkspace()
  assert.throws(() => createRateTable(workspace, { name: 'Bad Demo Rate', type: 'publish', freightMode: 'AIR', serviceMode: 'Door to Door', chargeBasis: 'KG', pricingOption: 'Fixed Bracket Pricing', chargeCode: 'AIR_D2D' }), /FREIGHT_SERVICE_IDENTIFIER/)
})

test('CBM brackets use contiguous shared boundaries and reject gaps', () => {
  assert.equal(bracketError([{ min: 0, max: 1 }, { min: 1, max: 5 }], 'CBM'), '')
  assert.match(bracketError([{ min: 0, max: 1 }, { min: 1.01, max: 5 }], 'CBM'), /without gaps/)
})

test('Fixed bracket pricing calculates decimal CBM deterministically', () => {
  const data = defaultsForBasis('CBM')
  const row = data.fixed.routes.find(r => r.origin === 'Manila' && r.destination === 'Pampanga')
  const result = calculate(data, { strategy: 'fixed', origin: 'Manila', destination: 'Pampanga', cbm: '0.4' })
  assert.deepEqual(result.errors, {})
  assert.equal(result.chargeBasis, 'CBM')
  assert.equal(result.total, Math.round(row.rates[0] * 0.4 * 100) / 100)
})

test('Minimum fixed CBM schedule applies fixed first tier and per-CBM succeeding tiers', () => {
  const data = defaultsForBasis('CBM')
  const firstRate = data.minimum.routes.find(r => r.origin === 'Manila' && r.destination === 'Pampanga').rates[0]
  const first = calculate(data, { strategy: 'minimum', origin: 'Manila', destination: 'Pampanga', cbm: '0.75' })
  const next = calculate(data, { strategy: 'minimum', origin: 'Manila', destination: 'Pampanga', cbm: '1.25' })
  assert.equal(first.total, firstRate)
  assert.equal(first.index, 0)
  assert.equal(next.index, 1)
  assert.equal(next.total, Math.round(next.rate * 1.25 * 100) / 100)
})

test('CBM exact shared boundary belongs to the lower bracket and accepts decimal quantities', () => {
  const data = defaultsForBasis('CBM')
  const atBoundary = calculate(data, { strategy: 'fixed', origin: 'Manila', destination: 'Pampanga', cbm: '1' })
  const aboveBoundary = calculate(data, { strategy: 'fixed', origin: 'Manila', destination: 'Pampanga', cbm: '1.0001' })
  assert.equal(atBoundary.index, 0)
  assert.equal(aboveBoundary.index, 1)
})

const createAndPublish = (workspace, identifier, overrides) => {
  const rate = publishDraft(createRateTable(workspace, {
    name: identifier, type: 'publish', identifier, freightMode: 'AIR', serviceMode: 'Door to Door',
    chargeBasis: 'KG', pricingOption: pricingOptions[0], ...overrides
  }), workspace)
  workspace.rateTables.push(rate)
  return rate
}

const shipment = {
  clientId: 'demo-client-1', rateType: 'publish', strategy: 'fixed',
  origin: 'Manila', destination: 'Pampanga', weight: 25, chargeBasis: 'KG',
  freightMode: 'AIR', serviceMode: 'Door to Door'
}

test('comparison and batch price the minimum schedule at ₱4,200 rather than its ₱2,250 fixed rate', () => {
  const workspace = initialWorkspace()
  workspace.rateTables = []
  const minimum = createAndPublish(workspace, 'MINIMUM', { pricingOption: pricingOptions[1] })
  const fixedConfig = defaultsForBasis('KG')
  fixedConfig.fixed.routes.find(row => row.origin === 'Manila' && row.destination === 'Pampanga').rates[0] = 120
  const fixed = createAndPublish(workspace, 'FIXED', { pricing: fixedConfig })

  assert.equal(calculate(minimum.pricing, shipment).total, 2250)
  const results = recommendRates(workspace, { ...shipment, rateTableId: fixed.id })
  assert.deepEqual(results.map(rate => [rate.rateTableId, rate.total]), [[fixed.id, 3000], [minimum.id, 4200]])
  assert.ok(results.every(rate => rate.likeForLike))
  assert.equal(calculateBatch(workspace, { ...shipment, rateTableId: minimum.id }, [{ id: 'one' }]).total, 4200)
})

test('legacy rates retain the explicitly selected strategy', () => {
  const workspace = initialWorkspace()
  const table = workspace.rateTables[0]
  const form = { ...shipment, rateTableId: table.id }
  assert.equal(calculateClient(workspace, form).total, 2250)
  assert.equal(calculateClient(workspace, { ...form, strategy: 'minimum' }).total, 4200)
  assert.equal(table.pricingOption, undefined)
})

test('comparison needs weight and volume to add a different charge basis', () => {
  const workspace = initialWorkspace()
  const sea = createAndPublish(workspace, 'BULK', { freightMode: 'SEA', serviceMode: 'Port to Port', chargeBasis: 'CBM' })
  assert.ok(!recommendRates(workspace, shipment).some(rate => rate.rateTableId === sea.id))
  assert.ok(!recommendRates(workspace, { ...shipment, cbm: -1 }).some(rate => rate.rateTableId === sea.id))
  const volumeRate = recommendRates(workspace, { ...shipment, cbm: 0.4 }).find(rate => rate.rateTableId === sea.id)
  assert.equal(volumeRate.quantity, 0.4)
  assert.equal(volumeRate.chargeBasis, 'CBM')
  assert.equal(volumeRate.likeForLike, false)
})

test('publishDraft rejects incomplete, duplicate, mismatched, and changed published codes', () => {
  const workspace = initialWorkspace()
  const live = createAndPublish(workspace, 'EXISTING')
  const draft = { ...live, id: 'new-table', pricing: null, draftPricing: clone(live.pricing) }
  assert.throws(() => publishDraft(draft, workspace), /already in use/)
  assert.throws(() => publishDraft({ ...draft, chargeCode: 'SEA_D2P_WRONG' }, workspace), /does not match/)
  assert.throws(() => publishDraft({ ...draft, chargeCode: '' }, workspace), /FREIGHT_SERVICE_IDENTIFIER/)
  assert.throws(() => publishDraft({ ...live, draftPricing: draft.draftPricing,
    draftClassification: { chargeCode: 'AIR_D2D_RENAMED' } }, workspace), /cannot be changed/)
})

test('classifying a legacy draft isolates metadata and pricing until publication', () => {
  const workspace = initialWorkspace()
  const legacy = workspace.rateTables[0]
  const draft = {
    ...legacy, draftPricing: defaultsForBasis('CBM'),
    draftClassification: { freightMode: 'SEA', serviceMode: 'Door to Port', chargeBasis: 'CBM',
      pricingOption: pricingOptions[0], chargeCode: 'SEA_D2P_LEGACY' }
  }
  workspace.rateTables[0] = draft
  assert.equal(draft.chargeCode, undefined)
  assert.equal(draft.pricing.fixed.basis, undefined)
  assert.equal(eligibleTables(workspace, shipment.clientId, 'publish')[0].chargeCode, undefined)
  assert.equal(inspectRateTable(draft, 'latest').some(issue => issue.category === 'Missing Configuration'), false)
  assert.equal(inspectRateTable(draft, 'live').some(issue => issue.category === 'Missing Configuration'), true)
  const published = publishDraft(draft, workspace)
  assert.equal(published.chargeCode, 'SEA_D2P_LEGACY')
  assert.equal(published.pricing.fixed.basis, 'CBM')
  assert.equal(published.draftClassification, undefined)
  assert.equal(published.draftPricing, null)
})

test('demos find valid zone-only shipments and unique rate names and charge codes', () => {
  const workspace = initialWorkspace()
  const legacy = workspace.rateTables[0]
  legacy.pricing.minimum.routes = []
  const demo = demoShipment(workspace, 'minimum', 'publish')
  assert.equal(demo.rateTableId, legacy.id)
  assert.match(calculateClient(workspace, demo).source, /^Zone default/)
  const fields = demoRateFields(workspace, 'SEA', 'Port to Port', 'custom')
  workspace.rateTables.push({ id: 'other', ...fields })
  const next = demoRateFields(workspace, 'SEA', 'Port to Port', 'custom')
  assert.notEqual(fields.name, next.name)
  assert.notEqual(fields.chargeCode, next.chargeCode)
  assert.match(next.name, /SEA Port to Port/)
})

test('draft and live diagnostics search their applicable charge codes', () => {
  const table = { name: 'Audit rate', chargeCode: 'SEA_D2D_TEST', draftClassification: { chargeCode: 'SEA_D2D_DRAFT' } }
  const issues = [{ id: 'one', level: 'warning', message: 'Review pricing.' }, { id: 'two', level: 'error', message: 'Invalid brackets.' }]
  const report = { table, issues }
  assert.deepEqual(filterDiagnosticIssues(report, 'sea_d2d_test', 'error', {}), [issues[1]])
  assert.deepEqual(filterDiagnosticIssues(report, 'sea_d2d_draft', 'all', {}, 'live'), [])
  assert.deepEqual(filterDiagnosticIssues(report, 'sea_d2d_draft', 'acknowledged', { one: true }), [issues[0]])
})

test('CBM uses whole package counts and a common calculation for meters and centimeters', () => {
  const dimensions = { length: 40, width: 30, height: 25, quantity: 2, unit: 'cm' }
  assert.equal(cargoVolume(dimensions), 0.06)
  assert.equal(cargoVolume({ ...dimensions, length: 0.4, width: 0.3, height: 0.25, unit: 'm' }), 0.06)
  for (const quantity of ['', -1, 0, 1.5, Infinity]) assert.equal(cargoVolume({ ...dimensions, quantity }), null)
})

test('copying same-basis pricing preserves customized brackets and converting stays aligned', () => {
  const source = defaultsForBasis('CBM')
  source.fixed.brackets = [{ min: 0, max: 0.25 }]
  for (const row of [...source.fixed.routes, ...source.fixed.zones]) row.rates = [42]
  assert.deepEqual(pricingForBasis(source, 'CBM'), source)
  const converted = pricingForBasis(source, 'KG')
  assert.equal(converted.fixed.routes[0].rates.length, converted.fixed.brackets.length)
})

test('saving unchanged CBM brackets keeps the correct rate at each shared boundary', () => {
  const pricing = defaultsForBasis('CBM')
  const rates = [100, 90, 80, 70]
  for (const strategy of ['minimum', 'fixed']) {
    const config = pricing[strategy]
    assert.deepEqual(inheritBracketRates(config, rates, config.brackets, strategy), rates)
  }
})

