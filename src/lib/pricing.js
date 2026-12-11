import {
  locations,
  locationByName,
  zones
} from '../data/locations.js'

// ==========================================
// PRICING STRATEGIES
// ==========================================

export const strategies = {
  minimum: 'Minimum Fixed Bracket Pricing',
  fixed: 'Fixed Bracket Pricing'
}

export const money = n =>
  new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP'
  }).format(n)

// ==========================================
// DEFAULT WEIGHT BRACKETS
// ==========================================

export const bracketsDefault = [
  { min: 1, max: 50 },
  { min: 51, max: 100 },
  { min: 101, max: 150 },
  { min: 151, max: 500 }
]

const base = [
  [65, 90, 130, 155],
  [95, 85, 140, 165],
  [135, 145, 85, 120],
  [160, 170, 125, 90]
]

const minimum = [
  [3000, 4200, 6000, 7200],
  [4400, 4000, 6500, 7800],
  [6300, 6800, 4000, 5600],
  [7500, 8000, 5800, 4200]
]

export const id = () =>
  globalThis.crypto?.randomUUID?.() ||
  `${Date.now()}-${Math.random()}`

// ==========================================
// DEFAULT RATE CONFIGURATION
// ==========================================

export function defaults() {
  const pairs = [
    ['Manila', 'Pampanga'],
    ['Manila', 'Albay'],
    ['Manila', 'Ilocos Norte'],
    ['Manila', 'Cagayan'],
    ['Manila', 'Isabela'],
    ['Manila', 'Cebu City'],
    ['Cebu City', 'Davao City'],
    ['Davao City', 'Manila'],
    ['Baguio City', 'Iloilo City'],
    ['Cavite', 'General Santos City'],
    ['Bacolod City', 'Bohol'],
    ['Las Piñas', 'Palawan'],
    ['Zamboanga City', 'Pangasinan'],
    ['Butuan City', 'Cagayan de Oro City']
  ]

  return Object.fromEntries(
    Object.keys(strategies).map(s => [
      s,
      {
        brackets: bracketsDefault.map(x => ({
          ...x
        })),

        zones: zones.flatMap((o, oi) =>
          zones.map((d, di) => ({
            id: `z-${oi}-${di}`,
            origin: o,
            destination: d,

            rates: [0, 1, 2, 3].map(i =>
              s === 'minimum' && i === 0
                ? minimum[oi][di]
                : base[oi][di] - 5 * i
            )
          }))
        ),

        routes: pairs
          .filter(([origin, destination]) =>
            locationByName(origin) &&
            locationByName(destination)
          )
          .map(([origin, destination], i) => {
            const a = locationByName(origin).z
            const b = locationByName(destination).z

            return {
              id: `r-${i}`,
              origin,
              destination,

              rates: [0, 1, 2, 3].map(j =>
                s === 'minimum' && j === 0
                  ? minimum[a][b]
                  : base[a][b] - 5 * j
              )
            }
          })
      }
    ])
  )
}

export function cargoVolume({ length, width, height, quantity, unit }) {
  const dimensions = [length, width, height].map(Number)
  const count = Number(quantity)
  if (!['cm', 'm'].includes(unit) || !Number.isSafeInteger(count) || count < 1 ||
      dimensions.some(value => !Number.isFinite(value) || value <= 0)) return null

  const [l, w, h] = dimensions
  const volume = l * w * h * count / (unit === 'cm' ? 1_000_000 : 1)
  return Number.isFinite(volume) && volume > 0 ? volume : null
}

export function defaultsForBasis(basis = 'KG') {
  const pricing = defaults()
  if (basis !== 'CBM') return pricing
  for (const config of Object.values(pricing)) {
    config.basis = 'CBM'
    config.brackets = [{ min: 0, max: 1 }, { min: 1, max: 5 }, { min: 5, max: 10 }, { min: 10, max: 25 }]
  }
  return pricing
}

export function pricingForBasis(source, basis = 'KG') {
  const pricing = JSON.parse(JSON.stringify(source || defaults()))
  for (const config of Object.values(pricing)) {
    if ((config.basis || 'KG') === basis) continue
    if (basis === 'CBM') {
      config.basis = 'CBM'
      config.brackets = [{ min: 0, max: 1 }, { min: 1, max: 5 }, { min: 5, max: 10 }, { min: 10, max: 25 }]
    } else {
      delete config.basis
      config.brackets = bracketsDefault.map(b => ({ ...b }))
    }
    for (const collection of ['routes', 'zones']) {
      config[collection] = config[collection].map(row => ({
        ...row,
        rates: config.brackets.map((_, index) => row.rates[Math.min(index, row.rates.length - 1)])
      }))
    }
  }
  return pricing
}

// ==========================================
// RATE VALIDATION
// ==========================================

export function rateError(v) {
  if (
    v === null ||
    v === undefined ||
    String(v).trim() === ''
  ) {
    return 'Rate is required.'
  }

  const value = Number(v)

  if (
    !Number.isFinite(value) ||
    value <= 0 ||
    value > 100000000 ||
    Math.abs(
      value * 100 - Math.round(value * 100)
    ) > 1e-6
  ) {
    return 'Enter a positive rate up to ₱100,000,000 (max 2 decimals).'
  }

  return ''
}

// ==========================================
// WEIGHT BRACKET VALIDATION
// ==========================================

export function bracketError(brackets, basis = 'KG') {
  if (!Array.isArray(brackets) || !brackets.length) {
    return 'At least one quantity bracket is required.'
  }

  if (brackets.length > 12) {
    return 'Maximum of 12 brackets.'
  }

  for (let i = 0; i < brackets.length; i++) {
    const { min, max } = brackets[i]

    if (basis === 'CBM') {
      if (!Number.isFinite(Number(min)) || !Number.isFinite(Number(max)) || Number(min) < 0 || Number(max) <= Number(min) || Number(max) > 100000) return 'CBM ranges must use valid decimal boundaries up to 100,000 CBM.'
      const expectedMin = i === 0 ? 0 : Number(brackets[i - 1].max)
      if (Number(min) !== expectedMin) return 'CBM brackets must start at 0 and share boundaries without gaps or overlaps.'
      continue
    }

    if (
      !Number.isInteger(min) ||
      !Number.isInteger(max) ||
      min < 1 ||
      max < min ||
      max > 100000
    ) {
      return 'Use positive whole-number limits, with maximum ≥ minimum (up to 100,000 kg).'
    }

    const expectedMin =
      i === 0
        ? 1
        : brackets[i - 1].max + 1

    if (min !== expectedMin) {
      return 'Brackets must start at 1 kg and be consecutive without gaps or overlaps.'
    }
  }

  return ''
}

// ==========================================
// CONFIGURATION VALIDATION
// ==========================================

export function inheritBracketRates(config, rates, brackets, strategy) {
  return brackets.map((bracket, index) => {
    if (index === 0) return rates[0]
    const previous = config.brackets.findIndex(range => bracket.min >= range.min &&
      (config.basis === 'CBM' ? bracket.min < range.max : bracket.min <= range.max))
    if (previous < 0) return rates.at(-1)
    if (previous === 0 && strategy === 'minimum') return rates[Math.min(1, rates.length - 1)]
    return rates[previous]
  })
}

export function validConfig(config) {
  return Boolean(
    config &&
    Array.isArray(config.routes) &&
    Array.isArray(config.zones) &&
    Array.isArray(config.brackets) &&
    !bracketError(config.brackets, config.basis || 'KG')
  )
}

export function validRow(config, row) {
  if (!validConfig(config) || !row) {
    return false
  }

  if (!Array.isArray(row.rates)) {
    return false
  }

  if (
    row.rates.length !== config.brackets.length
  ) {
    return false
  }

  return config.brackets.every(
    (_, i) => !rateError(row.rates[i])
  )
}

// ==========================================
// NATIONWIDE ZONE RATE LOOKUP
// ==========================================

export function lookupZone(
  config,
  origin,
  destination
) {
  if (!validConfig(config)) {
    return null
  }

  const a = locationByName(origin)
  const b = locationByName(destination)

  if (!a || !b) {
    return null
  }

  const zone = config.zones.find(
    r =>
      r.origin === a.zone &&
      r.destination === b.zone
  )

  if (!zone || !validRow(config, zone)) {
    return null
  }

  return {
    ...zone,
    source: `Zone default · ${a.zone} → ${b.zone}`,
    sourceType: 'zone'
  }
}

// ==========================================
// STRICT RATE LOOKUP
//
// Priority:
// 1. Exact Custom Route Rate
// 2. Nationwide Zone Default
// 3. No configured rate
// ==========================================

export function lookup(
  config,
  origin,
  destination
) {
  if (
    !validConfig(config) ||
    !locationByName(origin) ||
    !locationByName(destination)
  ) {
    return null
  }

  const exact = config.routes.find(
    r =>
      r.origin === origin &&
      r.destination === destination
  )

  // Custom routes always take priority.

  if (exact) {
    if (!validRow(config, exact)) {
      return null
    }

    return {
      ...exact,
      source: 'Custom route',
      sourceType: 'custom'
    }
  }

  // Use the configured zone rate only when
  // no exact custom route exists.

  return lookupZone(
    config,
    origin,
    destination
  )
}

// ==========================================
// AVAILABLE ORIGIN LOCATIONS
// ==========================================

export function availableOrigins(config) {
  if (!validConfig(config)) {
    return []
  }

  return locations.filter(origin =>
    locations.some(destination =>
      Boolean(
        lookup(
          config,
          origin.name,
          destination.name
        )
      )
    )
  )
}

// ==========================================
// AVAILABLE DESTINATION LOCATIONS
// ==========================================

export function availableDestinations(
  config,
  origin
) {
  if (
    !validConfig(config) ||
    !locationByName(origin)
  ) {
    return []
  }

  return locations.filter(destination =>
    Boolean(
      lookup(
        config,
        origin,
        destination.name
      )
    )
  )
}

// ==========================================
// AVAILABLE ROUTE CHECK
// ==========================================

export function hasAvailableRoute(
  config,
  origin,
  destination
) {
  return Boolean(
    lookup(config, origin, destination)
  )
}

// ==========================================
// SHIPPING CALCULATION
// ==========================================

export function calculate(
  data,
  {
    strategy = '',
    origin = '',
    destination = '',
    weight = '',
    cbm = '',
    chargeBasis = data?.[strategy]?.basis || 'KG'
  } = {}
) {
  const errors = {}

  const config = data?.[strategy]

  // Validate pricing strategy.

  if (!Object.hasOwn(strategies, strategy) ||
      !validConfig(config)) {
    errors.strategy = 'Select a valid pricing strategy.'
  }
  if (validConfig(config) && (config.basis || 'KG') !== chargeBasis) errors.chargeBasis = 'Selected quantity basis does not match the configured rates.'

  // Validate origin and destination.

  if (!locationByName(origin)) {
    errors.origin = 'Select an origin.'
  }

  if (!locationByName(destination)) {
    errors.destination = 'Select a destination.'
  }

  const isCbm = chargeBasis === 'CBM'
  const inputQuantity = isCbm ? cbm : weight
  const unit = isCbm ? 'CBM' : 'kg'
  const quantityLabel = isCbm ? 'CBM' : 'weight'
  const w = Number(inputQuantity)

  if (
    inputQuantity === null ||
    inputQuantity === undefined ||
    String(inputQuantity).trim() === ''
  ) {
    errors[isCbm ? 'cbm' : 'weight'] = `${quantityLabel} is required.`
  } else if (
    !Number.isFinite(w) || w <= 0 || (!isCbm && !Number.isInteger(w))
  ) {
    errors[isCbm ? 'cbm' : 'weight'] = isCbm ? 'Enter a positive decimal CBM quantity.' : 'Enter a positive whole-number weight.'
  } else if (
    validConfig(config) &&
    !config.brackets.some((b, i) => w <= Number(b.max) && (isCbm ? (i === 0 ? w >= Number(b.min) : w > Number(b.min)) : w >= b.min))
  ) {
    errors[isCbm ? 'cbm' : 'weight'] =
      `Quantity must be between ${isCbm ? '0' : '1'} and ${
        config.brackets
          .at(-1)
          .max.toLocaleString()
      } ${unit}.`
  }

  // Stop if shipment details are invalid.

  if (Object.keys(errors).length) {
    return { errors }
  }

  // Retrieve rates exclusively from Rate Management.

  const row = lookup(
    config,
    origin,
    destination
  )

  if (!row) {
    const exact = config.routes.find(
      r =>
        r.origin === origin &&
        r.destination === destination
    )

    return {
      errors: {
        route: exact
          ? 'The configured custom route contains invalid or missing rates. Update it in Rate Management.'
          : 'No valid rate is configured for this route. Configure a Custom Route Rate or Nationwide Zone Default in Rate Management.'
      }
    }
  }

  // Find the applicable weight bracket.

  const i = config.brackets.findIndex((b, index) => w <= Number(b.max) && (isCbm ? (index === 0 ? w >= Number(b.min) : w > Number(b.min)) : w >= Number(b.min)))

  if (i === -1) {
    return {
      errors: {
        [isCbm ? 'cbm' : 'weight']: `No applicable ${unit} bracket found.`
      }
    }
  }

  const b = config.brackets[i]

  // Retrieve the applicable configured rate.

  const rate = Number(row.rates[i])

  if (rateError(row.rates[i])) {
    return {
      errors: {
        route: 'The applicable rate is invalid or missing.'
      }
    }
  }

  // Minimum Fixed Bracket Pricing:
  // First bracket uses a fixed amount.
  // Remaining brackets use rate per kilogram.

  const fixed =
    strategy === 'minimum' && i === 0

  // Use cents to reduce floating-point errors.

  const total = fixed ? rate : Math.round(rate * w * 100) / 100

  return {
    errors: {},
    strategy,
    origin,
    destination,
    weight: w,
    quantity: w,
    chargeBasis,
    bracket: b,
    index: i,
    rate,
    fixed,
    total,
    source: row.source,
    sourceType: row.sourceType,
    rateId: row.id,
    rates: row.rates,

    formula: fixed
      ? `If min ≤ ${isCbm ? 'cargo volume' : 'actual weight'} ≤ max, apply fixed bracket amount.`
      : `${isCbm ? 'Cargo Volume' : 'Actual Weight'} × Bracket Rate`,

    sample: fixed
      ? `${b.min} ≤ ${w} ≤ ${b.max} → ${money(rate)}`
      : `${w} ${unit} × ${money(rate)}/${unit} = ${money(total)}`
  }
}

// ==========================================
// SCENARIO GUIDE DESCRIPTION
// ==========================================
export function narrative(r) {
  if (
    !r ||
    !r.errors ||
    Object.keys(r.errors).length
  ) {
    return 'No valid scenario is available. Configure rates in Rate Management.'
  }

  return (
    `${r.chargeBasis === 'CBM' ? `Shipment volume is ${r.quantity} CBM ` : `Client shipped ${r.weight.toLocaleString()} kilos `}` +
    `of cargo from ${r.origin} to ${r.destination} ` +
    `using ${strategies[r.strategy]}. ` +
    `Determine the applicable freight charge for the shipment ` +
    `based on the configured pricing rates. ` +
    `Additional charges are not included.`
  )
}

// ==========================================
// DYNAMIC SCENARIO GENERATOR
//
// Scenarios must use configured rates only.
// No hardcoded fallback rates.
// ==========================================

export function newScenario(
  data,
  previous = null,
  filter = 'all',
  random = Math.random
) {
  const choices =
    filter === 'all'
      ? Object.keys(strategies)
      : [filter]

  const validStrategies = choices.filter(
    strategy =>
      Object.hasOwn(strategies, strategy) &&
      validConfig(data?.[strategy])
  )

  const emptyScenario = {
    strategy: '',
    origin: '',
    destination: '',
    weight: '',
    cbm: ''
  }

  if (!validStrategies.length) {
    return emptyScenario
  }

  const pick = arr => {
    if (!arr.length) return null

    const index = Math.min(
      arr.length - 1,
      Math.max(
        0,
        Math.floor(random() * arr.length)
      )
    )

    return arr[index]
  }

  const isDifferent = candidate =>
    !previous ||
    [
      'strategy',
      'origin',
      'destination',
      'weight', 'cbm'
    ].some(
      key =>
        String(candidate[key]) !==
        String(previous[key])
    )

  const candidates = validStrategies
    .map(strategy => ({
      strategy,
      config: data[strategy],
      origins: availableOrigins(data[strategy])
    }))
    .filter(item => item.origins.length)

  if (!candidates.length) {
    return emptyScenario
  }

  let firstValid = null

  // Generate random scenarios from valid routes.

  for (let tries = 0; tries < 30; tries++) {
    const selected = pick(candidates)

    if (!selected) continue

    const { strategy, config, origins } = selected

    const origin = pick(origins)?.name

    if (!origin) continue

    const destinations =
      availableDestinations(config, origin)

    const destination = pick(destinations)?.name

    if (!destination) continue

    const bracket = pick(config.brackets)

    if (!bracket) continue

    const isCbm = config.basis === 'CBM'
    const quantity = isCbm
      ? bracket.min + (bracket.max - bracket.min) * (0.2 + random() * 0.7)
      : bracket.min +
      Math.min(
        bracket.max - bracket.min,
        Math.max(
          0,
          Math.floor(
            random() *
            (bracket.max - bracket.min + 1)
          )
        )
      )

    const candidate = {
      strategy,
      origin,
      destination,
      weight: isCbm ? '' : String(quantity),
      cbm: isCbm ? String(quantity) : ''
    }

    const result = calculate(data, candidate)

    if (Object.keys(result.errors).length) {
      continue
    }

    if (!firstValid) {
      firstValid = candidate
    }

    if (isDifferent(candidate)) {
      return candidate
    }
  }

  // Deterministic fallback using configured rates.

  for (const selected of candidates) {
    const { strategy, config, origins } = selected

    for (const origin of origins) {
      const destinations =
        availableDestinations(config, origin.name)

      for (const destination of destinations) {
        for (const bracket of config.brackets) {
          const quantities = config.basis === 'CBM' ? [bracket.min + (bracket.max - bracket.min) / 2, bracket.max] : [
            ...new Set([bracket.min, bracket.max])
          ]

          for (const weight of quantities) {
            const candidate = {
              strategy,
              origin: origin.name,
              destination: destination.name,
              weight: config.basis === 'CBM' ? '' : String(weight),
              cbm: config.basis === 'CBM' ? String(weight) : ''
            }

            const result = calculate(data, candidate)

            if (Object.keys(result.errors).length) {
              continue
            }

            if (!firstValid) {
              firstValid = candidate
            }

            if (isDifferent(candidate)) {
              return candidate
            }
          }
        }
      }
    }
  }

  // Return a valid configured scenario if
  // no different scenario is available.

  return firstValid || emptyScenario
}

// ==========================================
// INITIAL SCENARIO
// ==========================================

export function initialScenario(data = defaults()) {
  const preferred = {
    strategy: 'minimum',
    origin: 'Manila',
    destination: 'Pampanga',
    weight: data.minimum?.basis === 'CBM' ? '' : '45',
    cbm: data.minimum?.basis === 'CBM' ? '0.45' : ''
  }

  const result = calculate(data, preferred)

  if (!Object.keys(result.errors).length) {
    return preferred
  }

  return newScenario(data)
}

// ==========================================
// WEIGHT BRACKET BOUNDARY WARNINGS
//
// Detect cases where increasing shipment
// weight results in a lower freight charge.
// ==========================================

export function boundaryWarnings(
  config,
  strategy
) {
  if (!validConfig(config)) {
    return 0
  }

  let n = 0

  for (const r of [
    ...config.routes,
    ...config.zones
  ]) {
    if (!validRow(config, r)) {
      continue
    }

    for (
      let i = 1;
      i < config.brackets.length;
      i++
    ) {
      const previousWeight = config.basis === 'CBM'
        ? config.brackets[i - 1].max
        : strategy === 'minimum' && i === 1 ? 1 : config.brackets[i - 1].max
      const previousTotal = config.basis === 'CBM' && strategy === 'minimum' && i === 1
        ? Math.round(Number(r.rates[0]) * 100)
        : previousWeight * Math.round(Number(r.rates[i - 1]) * 100)
      const nextTotal = config.brackets[i].min * Math.round(Number(r.rates[i]) * 100)

      if (nextTotal < previousTotal) {
        n++
      }
    }
  }

  return n
}
