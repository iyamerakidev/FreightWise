import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cargoGroupErrors, cargoInput, cargoReducer, containerUtilization, summarizeCargo } from './cargo.js'
import { calculate, defaultsForBasis } from './pricing.js'
import {
  calculateClient, createRateTable, eligibleTables, initialWorkspace, pricingOptions, publishDraft, recommendRates
} from './workspace.js'

const large = { id: 'large', length: 100, width: 60, height: 50, quantity: '4' }
const small = { id: 'small', length: 80, width: 50, height: 40, quantity: '2' }

test('sums single and multiple cargo groups', () => {
  assert.deepEqual(summarizeCargo([large]), { volumes: [1.2], count: 4, volume: 1.2 })
  assert.deepEqual(summarizeCargo([large, small]), { volumes: [1.2, 0.32], count: 6, volume: 1.52 })
})

test('converts decimal dimensions from cm, m and inches without changing volume on unit switches', () => {
  const edit = (groups, unit, field, value) =>
    cargoReducer(groups, { type: 'edit', id: 'large', unit, field, value })
  let groups = [large]
  groups = edit(groups, 'cm', 'length', '125.5')
  groups = edit(groups, 'm', 'width', '0.5')
  groups = edit(groups, 'in', 'height', '12.5')
  assert.equal(cargoInput(groups[0], 'height', 'cm'), '31.75')
  assert.equal(cargoInput(groups[0], 'length', 'm'), '1.255')
  assert.equal(cargoInput(groups[0], 'width', 'in'), String(50 / 2.54))
  assert.equal(cargoInput(groups[0], 'height', 'in'), '12.5')
  assert.equal(summarizeCargo(groups).volume, 125.5 * 50 * 31.75 * 4 / 1_000_000)
})

test('adds, duplicates and removes by stable identity and keeps one group', () => {
  let groups = cargoReducer([large], { type: 'add', id: 'blank' })
  assert.equal(summarizeCargo(groups).volume, null)
  groups = cargoReducer(groups, { type: 'duplicate', source: 'large', id: 'copy' })
  assert.deepEqual(groups.map(group => group.id), ['large', 'copy', 'blank'])
  groups = cargoReducer(groups, { type: 'remove', id: 'blank' })
  assert.equal(summarizeCargo(groups).count, 8)
  groups = cargoReducer(groups, { type: 'remove', id: 'large' })
  assert.deepEqual(cargoReducer(groups, { type: 'remove', id: 'copy' }), [{ ...large, id: 'copy' }])
})

test('rejects incomplete, nonpositive, non-finite and fractional-count groups without partial totals', () => {
  for (const invalid of [{ length: '' }, { width: 0 }, { height: -1 }, { length: Infinity }, { quantity: '1.5' }, { quantity: '' }]) {
    const group = { ...small, ...invalid }
    assert.ok(Object.keys(cargoGroupErrors(group)).length)
    assert.equal(summarizeCargo([large, group]).volume, null)
    assert.equal(summarizeCargo([large, group]).count, null)
  }
})

test('estimates capacity with distinct remaining and excess volumes', () => {
  const standard = containerUtilization(1.52, 33)
  assert.equal(standard.percentage.toFixed(2), '4.61')
  assert.equal(standard.remaining.toFixed(3), '31.480')
  assert.equal(standard.excess, 0)
  assert.deepEqual(containerUtilization(3, 2), { percentage: 150, remaining: 0, excess: 1 })
  assert.equal(containerUtilization(1.52, 0), null)
  assert.equal(containerUtilization(null, 33), null)
})

function cargoPricing() {
  const pricing = defaultsForBasis('CBM')
  for (const config of Object.values(pricing)) {
    config.routes = [{ id: 'cargo-route', origin: 'Manila', destination: 'Pampanga', rates: [600, 950, 950, 950] }]
  }
  return pricing
}

test('uses full precision and preserves exact CBM boundaries in both pricing strategies', () => {
  const pricing = cargoPricing()
  const route = { origin: 'Manila', destination: 'Pampanga', chargeBasis: 'CBM' }
  const boundary = summarizeCargo([{ ...large, width: 50 }]).volume
  const justAbove = summarizeCargo([{ ...large, width: 50.000001 }]).volume
  assert.equal(justAbove.toFixed(3), '1.000')
  assert.equal(calculate(pricing, { ...route, strategy: 'minimum', cbm: String(boundary) }).total, 600)
  const minimum = calculate(pricing, { ...route, strategy: 'minimum', cbm: String(justAbove) })
  assert.equal(minimum.quantity, justAbove)
  assert.equal(minimum.index, 1)
  assert.equal(minimum.total, 950)
  assert.equal(calculate(pricing, { ...route, strategy: 'fixed', cbm: String(boundary) }).total, 600)
  assert.equal(calculate(pricing, { ...route, strategy: 'fixed', cbm: String(summarizeCargo([large, small]).volume) }).total, 1444)
})

test('saved Publish and Custom charge codes stay eligible and use the transferred volume in comparison', () => {
  const workspace = initialWorkspace()
  const [client, other] = workspace.clients
  const saved = ['publish', 'custom'].map((type, index) => {
    const draft = createRateTable(workspace, {
      name: `Cargo ${type}`, type, clientId: client.id, freightMode: 'SEA', serviceMode: 'Door to Port',
      chargeBasis: 'CBM', pricingOption: pricingOptions[index], identifier: type, pricing: cargoPricing()
    })
    workspace.rateTables.push(draft)
    assert.ok(!eligibleTables(workspace, client.id, type).some(rate => rate.id === draft.id))
    const rate = publishDraft(draft, workspace)
    workspace.rateTables[workspace.rateTables.length - 1] = rate
    return rate
  })
  const [published, custom] = saved
  assert.equal(eligibleTables(workspace, client.id, 'publish').find(rate => rate.id === published.id).chargeCode, 'SEA_D2P_PUBLISH')
  assert.equal(eligibleTables(workspace, client.id, 'custom').find(rate => rate.id === custom.id).chargeCode, 'SEA_D2P_CUSTOM')
  assert.ok(!eligibleTables(workspace, other.id, 'custom').some(rate => rate.id === custom.id))
  const shipment = {
    clientId: client.id, rateType: 'publish', rateTableId: published.id, strategy: 'fixed',
    origin: 'Manila', destination: 'Pampanga', cbm: String(summarizeCargo([large, small]).volume), weight: '45'
  }
  assert.equal(calculateClient(workspace, shipment).total, 1444)
  assert.equal(recommendRates(workspace, shipment).find(rate => rate.rateTableId === custom.id).total, 1444)
})
