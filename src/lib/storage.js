import {
  defaults,
  bracketError,
  rateError,
  strategies
} from './pricing.js'

// ==========================================
// FREIGHTWISE — LOCAL STORAGE
// ==========================================

const KEY = 'freightwise-pricing-v1'

// ==========================================
// VALIDATE SAVED PRICING CONFIGURATION
// ==========================================

function validateData(data) {
  if (!data || typeof data !== 'object') {
    return false
  }

  return Object.keys(strategies).every(strategy => {
    const config = data[strategy]

    if (!config) {
      return false
    }

    // Validate weight brackets

    if (
      !Array.isArray(config.brackets) ||
      bracketError(config.brackets, config.basis || 'KG')
    ) {
      return false
    }

    // Validate rate tables

    if (
      !Array.isArray(config.routes) ||
      !Array.isArray(config.zones)
    ) {
      return false
    }

    // Validate custom routes and zone defaults

    const rows = [
      ...config.routes,
      ...config.zones
    ]

    return rows.every(row => {
      if (
        !row ||
        !row.id ||
        !row.origin ||
        !row.destination ||
        !Array.isArray(row.rates)
      ) {
        return false
      }

      // Each row must contain one rate
      // for every configured weight bracket.

      if (
        row.rates.length !==
        config.brackets.length
      ) {
        return false
      }

      return row.rates.every(
        rate => !rateError(rate)
      )
    })
  })
}

// ==========================================
// LOAD SAVED PRICING DATA
// ==========================================

export function load() {
  try {
    const stored = localStorage.getItem(KEY)

    // First-time user

    if (!stored) {
      return defaults()
    }

    const data = JSON.parse(stored)

    // Restore valid saved pricing configuration

    if (validateData(data)) {
      return data
    }

    console.warn(
      '[FreightWise] Invalid saved pricing configuration.'
    )

  } catch (error) {
    console.error(
      '[FreightWise] Failed to load pricing data:',
      error
    )
  }

  // Restore defaults if saved data is unavailable
  // or corrupted.

  return defaults()
}

// ==========================================
// SAVE PRICING DATA
// ==========================================

export function save(data) {
  try {
    // Prevent invalid configurations
    // from being saved.

    if (!validateData(data)) {
      console.warn(
        '[FreightWise] Invalid pricing configuration. Save cancelled.'
      )

      return false
    }

    localStorage.setItem(
      KEY,
      JSON.stringify(data)
    )

    return true

  } catch (error) {
    console.error(
      '[FreightWise] Failed to save pricing data:',
      error
    )

    return false
  }
}

// ==========================================
// RESET PRICING DATA
// ==========================================

export function reset() {
  const data = defaults()

  save(data)

  return data
}

// ==========================================
// CLEAR SAVED PRICING DATA
// ==========================================

export function clearStorage() {
  try {
    localStorage.removeItem(KEY)

    return true

  } catch (error) {
    console.error(
      '[FreightWise] Failed to clear pricing data:',
      error
    )

    return false
  }
}

// ==========================================
// CHECK IF SAVED DATA EXISTS
// ==========================================

export function hasSavedData() {
  try {
    const stored = localStorage.getItem(KEY)

    return stored
      ? validateData(JSON.parse(stored))
      : false

  } catch {
    return false
  }
}
