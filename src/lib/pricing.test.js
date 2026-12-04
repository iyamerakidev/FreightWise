import { test } from 'node:test'
import assert from 'node:assert/strict'

import {
  defaults,
  calculate,
  lookup,
  lookupZone,
  rateError,
  bracketError,
  newScenario,
  initialScenario,
  availableOrigins,
  availableDestinations,
  hasAvailableRoute,
  validConfig,
  validRow,
  boundaryWarnings
} from './pricing.js'

// ==========================================
// FREIGHTWISE — AUTOMATED PRICING TESTS
// ==========================================


// ==========================================
// TEST 1: DEFAULT CONFIGURATION
// ==========================================

test('Default pricing configuration is valid', () => {
  const data = defaults()

  assert.equal(validConfig(data.minimum), true)
  assert.equal(validConfig(data.fixed), true)

  assert.equal(data.minimum.brackets.length, 4)
  assert.equal(data.fixed.brackets.length, 4)

  assert.equal(data.minimum.zones.length, 16)
  assert.equal(data.fixed.zones.length, 16)

  for (const config of Object.values(data)) {
    for (const row of [
      ...config.routes,
      ...config.zones
    ]) {
      assert.equal(validRow(config, row), true)
    }
  }
})


// ==========================================
// TEST 2: MINIMUM FIXED BRACKET PRICING
// ==========================================

test('Minimum fixed bracket uses fixed amount', () => {
  const data = defaults()

  const result = calculate(data, {
    strategy: 'minimum',
    origin: 'Manila',
    destination: 'Pampanga',
    weight: '45'
  })

  assert.deepEqual(result.errors, {})
  assert.equal(result.fixed, true)
  assert.equal(result.rate, 4200)
  assert.equal(result.total, 4200)
  assert.equal(result.bracket.min, 1)
  assert.equal(result.bracket.max, 50)
})


// ==========================================
// TEST 3: FIXED BRACKET PRICING
// ==========================================

test('Fixed bracket multiplies weight by rate', () => {
  const data = defaults()

  const result = calculate(data, {
    strategy: 'fixed',
    origin: 'Manila',
    destination: 'Pampanga',
    weight: '85'
  })

  assert.deepEqual(result.errors, {})
  assert.equal(result.fixed, false)
  assert.equal(result.rate, 85)
  assert.equal(result.total, 7225)
})


// ==========================================
// TEST 4: MINIMUM PRICING ABOVE FIRST BRACKET
// ==========================================

test('Minimum pricing uses per-kg rate above first bracket', () => {
  const data = defaults()

  const result = calculate(data, {
    strategy: 'minimum',
    origin: 'Manila',
    destination: 'Pampanga',
    weight: '85'
  })

  assert.deepEqual(result.errors, {})
  assert.equal(result.fixed, false)
  assert.equal(result.total, 7225)
})


// ==========================================
// TEST 5: CUSTOM ROUTE PRIORITY
// ==========================================

test('Custom route overrides nationwide zone default', () => {
  const data = defaults()

  const custom = data.minimum.routes.find(
    row =>
      row.origin === 'Manila' &&
      row.destination === 'Pampanga'
  )

  assert.ok(custom)

  custom.rates[0] = 5000

  const result = calculate(data, {
    strategy: 'minimum',
    origin: 'Manila',
    destination: 'Pampanga',
    weight: '45'
  })

  assert.deepEqual(result.errors, {})
  assert.equal(result.total, 5000)
  assert.equal(result.sourceType, 'custom')
})


// ==========================================
// TEST 6: NATIONWIDE ZONE FALLBACK
// ==========================================

test('Deleted custom route falls back to zone default', () => {
  const data = defaults()

  data.minimum.routes =
    data.minimum.routes.filter(
      row =>
        !(
          row.origin === 'Manila' &&
          row.destination === 'Pampanga'
        )
    )

  const result = calculate(data, {
    strategy: 'minimum',
    origin: 'Manila',
    destination: 'Pampanga',
    weight: '45'
  })

  assert.deepEqual(result.errors, {})
  assert.equal(result.sourceType, 'zone')
  assert.equal(result.total, 4200)
})


// ==========================================
// TEST 7: UPDATED ZONE RATES
// ==========================================

test('Calculator uses updated nationwide zone rates', () => {
  const data = defaults()

  data.minimum.routes = []

  const zone = lookupZone(
    data.minimum,
    'Manila',
    'Pampanga'
  )

  assert.ok(zone)

  const originalRow = data.minimum.zones.find(
    row => row.id === zone.id
  )

  originalRow.rates[0] = 5500

  const result = calculate(data, {
    strategy: 'minimum',
    origin: 'Manila',
    destination: 'Pampanga',
    weight: '45'
  })

  assert.deepEqual(result.errors, {})
  assert.equal(result.total, 5500)
  assert.equal(result.sourceType, 'zone')
})


// ==========================================
// TEST 8: MISSING ROUTE
// ==========================================

test('Calculation is blocked when no configured rate exists', () => {
  const data = defaults()

  data.minimum.routes = []
  data.minimum.zones = []

  const result = calculate(data, {
    strategy: 'minimum',
    origin: 'Manila',
    destination: 'Pampanga',
    weight: '45'
  })

  assert.ok(result.errors.route)

  assert.equal(
    lookup(
      data.minimum,
      'Manila',
      'Pampanga'
    ),
    null
  )
})


// ==========================================
// TEST 9: INVALID CUSTOM ROUTE RATE
// ==========================================

test('Invalid custom rate does not silently use zone default', () => {
  const data = defaults()

  const custom = data.minimum.routes.find(
    row =>
      row.origin === 'Manila' &&
      row.destination === 'Pampanga'
  )

  assert.ok(custom)

  custom.rates[0] = 0

  const result = calculate(data, {
    strategy: 'minimum',
    origin: 'Manila',
    destination: 'Pampanga',
    weight: '45'
  })

  assert.ok(result.errors.route)

  assert.equal(
    lookup(
      data.minimum,
      'Manila',
      'Pampanga'
    ),
    null
  )
})


// ==========================================
// TEST 10: REQUIRED FIELD VALIDATION
// ==========================================

test('Missing shipment details return validation errors', () => {
  const data = defaults()

  const result = calculate(data, {
    strategy: '',
    origin: '',
    destination: '',
    weight: ''
  })

  assert.ok(result.errors.strategy)
  assert.ok(result.errors.origin)
  assert.ok(result.errors.destination)
  assert.ok(result.errors.weight)
})


// ==========================================
// TEST 11: INVALID WEIGHT VALIDATION
// ==========================================

test('Invalid shipment weights are rejected', () => {
  const data = defaults()

  const invalidWeights = [
    '',
    '0',
    '-10',
    '45.5',
    'abc',
    '501'
  ]

  for (const weight of invalidWeights) {
    const result = calculate(data, {
      strategy: 'minimum',
      origin: 'Manila',
      destination: 'Pampanga',
      weight
    })

    assert.ok(
      result.errors.weight,
      `Weight ${weight} should be rejected`
    )
  }
})


// ==========================================
// TEST 12: RATE VALIDATION
// ==========================================

test('Rate validation accepts only valid positive rates', () => {
  assert.equal(rateError(100), '')
  assert.equal(rateError(95.50), '')
  assert.equal(rateError('4200'), '')

  assert.ok(rateError(''))
  assert.ok(rateError(null))
  assert.ok(rateError(undefined))
  assert.ok(rateError(0))
  assert.ok(rateError(-100))
  assert.ok(rateError('abc'))
  assert.ok(rateError(95.555))
  assert.ok(rateError(100000001))
})


// ==========================================
// TEST 13: WEIGHT BRACKET VALIDATION
// ==========================================

test('Weight brackets must be consecutive and valid', () => {
  assert.equal(
    bracketError([
      { min: 1, max: 50 },
      { min: 51, max: 100 },
      { min: 101, max: 150 }
    ]),
    ''
  )

  // Overlapping brackets

  assert.ok(
    bracketError([
      { min: 1, max: 50 },
      { min: 50, max: 100 }
    ])
  )

  // Gap between brackets

  assert.ok(
    bracketError([
      { min: 1, max: 50 },
      { min: 60, max: 100 }
    ])
  )

  // Invalid maximum

  assert.ok(
    bracketError([
      { min: 1, max: 0 }
    ])
  )

  // Empty brackets

  assert.ok(bracketError([]))
})


// ==========================================
// TEST 14: DYNAMIC WEIGHT BRACKETS
// ==========================================

test('Calculator supports newly configured weight brackets', () => {
  const data = defaults()

  data.fixed.brackets.push({
    min: 501,
    max: 1000
  })

  for (const row of [
    ...data.fixed.routes,
    ...data.fixed.zones
  ]) {
    row.rates.push(70)
  }

  const result = calculate(data, {
    strategy: 'fixed',
    origin: 'Manila',
    destination: 'Pampanga',
    weight: '750'
  })

  assert.deepEqual(result.errors, {})
  assert.equal(result.bracket.min, 501)
  assert.equal(result.bracket.max, 1000)
  assert.equal(result.rate, 70)
  assert.equal(result.total, 52500)
})


// ==========================================
// TEST 15: AVAILABLE ORIGIN LOCATIONS
// ==========================================

test('Origin dropdown only returns configured origins', () => {
  const data = defaults()

  data.minimum.zones = []

  data.minimum.routes =
    data.minimum.routes.filter(
      row =>
        row.origin === 'Manila' &&
        row.destination === 'Pampanga'
    )

  const origins = availableOrigins(
    data.minimum
  )

  assert.deepEqual(
    origins.map(location => location.name),
    ['Manila']
  )
})


// ==========================================
// TEST 16: AVAILABLE DESTINATION LOCATIONS
// ==========================================

test('Destination dropdown depends on selected origin', () => {
  const data = defaults()

  data.minimum.zones = []

  data.minimum.routes =
    data.minimum.routes.filter(
      row =>
        row.origin === 'Manila' &&
        row.destination === 'Pampanga'
    )

  const destinations = availableDestinations(
    data.minimum,
    'Manila'
  )

  assert.deepEqual(
    destinations.map(location => location.name),
    ['Pampanga']
  )
})


// ==========================================
// TEST 17: AVAILABLE ROUTE CHECK
// ==========================================

test('Route availability uses configured pricing tables', () => {
  const data = defaults()

  assert.equal(
    hasAvailableRoute(
      data.minimum,
      'Manila',
      'Pampanga'
    ),
    true
  )

  data.minimum.routes = []
  data.minimum.zones = []

  assert.equal(
    hasAvailableRoute(
      data.minimum,
      'Manila',
      'Pampanga'
    ),
    false
  )
})


// ==========================================
// TEST 18: SCENARIO GUIDE
// ==========================================

test('Scenario Guide generates valid configured scenarios', () => {
  const data = defaults()

  for (let i = 0; i < 10; i++) {
    const scenario = newScenario(data)

    const result = calculate(
      data,
      scenario
    )

    assert.deepEqual(result.errors, {})
    assert.ok(result.total > 0)
  }
})


// ==========================================
// TEST 19: SCENARIO STRATEGY FILTER
// ==========================================

test('Scenario Guide follows selected pricing strategy', () => {
  const data = defaults()

  const minimumScenario = newScenario(
    data,
    null,
    'minimum'
  )

  assert.equal(
    minimumScenario.strategy,
    'minimum'
  )

  const fixedScenario = newScenario(
    data,
    null,
    'fixed'
  )

  assert.equal(
    fixedScenario.strategy,
    'fixed'
  )
})


// ==========================================
// TEST 20: NO CONFIGURED SCENARIOS
// ==========================================

test('Scenario Guide does not invent unavailable rates', () => {
  const data = defaults()

  data.minimum.routes = []
  data.minimum.zones = []

  data.fixed.routes = []
  data.fixed.zones = []

  const scenario = newScenario(data)

  assert.equal(scenario.strategy, '')
  assert.equal(scenario.origin, '')
  assert.equal(scenario.destination, '')
  assert.equal(scenario.weight, '')
})


// ==========================================
// TEST 21: INITIAL SCENARIO
// ==========================================

test('Initial scenario uses current saved pricing configuration', () => {
  const data = defaults()

  const custom = data.minimum.routes.find(
    row =>
      row.origin === 'Manila' &&
      row.destination === 'Pampanga'
  )

  assert.ok(custom)

  custom.rates[0] = 6000

  const scenario = initialScenario(data)

  const result = calculate(
    data,
    scenario
  )

  assert.deepEqual(result.errors, {})
  assert.equal(result.total, 6000)
})


// ==========================================
// TEST 22: PRICING STRATEGY INDEPENDENCE
// ==========================================

test('Updating minimum pricing does not affect fixed pricing', () => {
  const data = defaults()

  const before = calculate(data, {
    strategy: 'fixed',
    origin: 'Manila',
    destination: 'Pampanga',
    weight: '45'
  })

  const custom = data.minimum.routes.find(
    row =>
      row.origin === 'Manila' &&
      row.destination === 'Pampanga'
  )

  assert.ok(custom)

  custom.rates[0] = 9999

  const after = calculate(data, {
    strategy: 'fixed',
    origin: 'Manila',
    destination: 'Pampanga',
    weight: '45'
  })

  assert.deepEqual(before.errors, {})
  assert.deepEqual(after.errors, {})
  assert.equal(before.total, after.total)
})


// ==========================================
// TEST 23: BRACKET BOUNDARY WARNINGS
// ==========================================

test('Boundary warnings detect decreasing freight charges', () => {
  const data = defaults()

  data.fixed.zones = []

  data.fixed.routes = [
    {
      id: 'boundary-test',
      origin: 'Manila',
      destination: 'Pampanga',
      rates: [100, 10, 10, 10]
    }
  ]

  const warnings = boundaryWarnings(
    data.fixed,
    'fixed'
  )

  assert.equal(warnings, 1)
})


// ==========================================
// END OF FREIGHTWISE PRICING TESTS
// ==========================================