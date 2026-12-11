import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initialWorkspace, createRateTable, publishDraft, eligibleTables, calculateClient } from './workspace.js'
import { loadWorkspace, saveWorkspace } from './workspaceStorage.js'

test('workspace v2 migration preserves legacy records and upgrades schema', () => {
  const legacy = initialWorkspace()
  legacy.schemaVersion = 2
  legacy.rateTables[0].legacyMarker = 'preserve-me'
  const map = new Map([['freightwise-workspace-v2', JSON.stringify(legacy)]])
  globalThis.localStorage = { getItem: key => map.get(key) || null, setItem: (key, value) => map.set(key, value) }
  const migrated = loadWorkspace()
  assert.equal(migrated.schemaVersion, 3)
  assert.equal(migrated.rateTables.length, legacy.rateTables.length)
  assert.equal(migrated.rateTables[0].legacyMarker, 'preserve-me')
  assert.equal(migrated.rateTables[0].chargeBasis, undefined)
  assert.equal(saveWorkspace(migrated), true)
})

test('published CBM tables are eligible and calculate using selected CBM basis', () => {
  const workspace = initialWorkspace()
  const clientId = workspace.clients[0].id
  const draft = createRateTable(workspace, { name: 'CBM Demo Schedule', type: 'publish', effectiveDate: '2026-01-01', freightMode: 'SEA', serviceMode: 'Port to Port', chargeBasis: 'CBM', pricingOption: 'Fixed Bracket Pricing', identifier: 'BULK' })
  const published = publishDraft(draft, workspace)
  workspace.rateTables.push(published)
  const eligible = eligibleTables(workspace, clientId, 'publish')
  assert.ok(eligible.some(t => t.id === published.id))
  const result = calculateClient(workspace, { clientId, rateType: 'publish', rateTableId: published.id, strategy: 'fixed', origin: 'Manila', destination: 'Pampanga', cbm: '1.25' })
  assert.deepEqual(result.errors, {})
  assert.equal(result.chargeBasis, 'CBM')
  assert.equal(result.quantity, 1.25)
})
