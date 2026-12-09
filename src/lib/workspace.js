import {
  defaults,
  calculate,
  strategies,
  bracketError,
  rateError
} from './pricing.js'

// ==========================================
// GENERAL HELPERS
// ==========================================

export const clone = value =>
  JSON.parse(JSON.stringify(value))

export const uid = () =>
  globalThis.crypto?.randomUUID?.() ||
  `${Date.now()}-${Math.random().toString(36).slice(2)}`

export const today = () => {
  const d = new Date()

  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0')
  ].join('-')
}

export const rateTypes = {
  publish: 'Publish Rates',
  custom: 'Custom Rates'
}

export function nextCode(items, prefix) {
  const highest = items.reduce((max, item) => {
    const number = Number(
      String(item.code || '').split('-').pop()
    )

    return Number.isFinite(number)
      ? Math.max(max, number)
      : max
  }, 0)

  return `${prefix}-${String(highest + 1).padStart(4, '0')}`
}

// ==========================================
// CLIENT DATA MANAGEMENT
// ==========================================

export function createClient(workspace, input) {
  const name = String(input.name || '').trim()

  if (!name) {
    throw new Error('Company name is required.')
  }

  if (
    workspace.clients.some(
      c => c.name.toLowerCase() === name.toLowerCase()
    )
  ) {
    throw new Error('This client already exists.')
  }

  return {
    id: uid(),
    code: nextCode(workspace.clients, 'CLI'),
    name,
    contactPerson: input.contactPerson || '',
    email: input.email || '',
    phone: input.phone || '',
    address: input.address || '',
    status: 'active',
    createdAt: new Date().toISOString()
  }
}

// ==========================================
// RATE TABLE MANAGEMENT
// ==========================================

export function createRateTable(workspace, input) {
  const name = String(input.name || '').trim()
  const type = input.type

  if (!name) {
    throw new Error('Rate table name is required.')
  }

  if (!['publish', 'custom'].includes(type)) {
    throw new Error('Invalid rate type.')
  }

  if (
    type === 'custom' &&
    !workspace.clients.some(
      c => c.id === input.clientId &&
           c.status === 'active'
    )
  ) {
    throw new Error('Select an active client.')
  }

  const clientId =
    type === 'custom' ? input.clientId : null

  if (
    workspace.rateTables.some(
      t =>
        t.type === type &&
        t.clientId === clientId &&
        t.name.toLowerCase() === name.toLowerCase()
    )
  ) {
    throw new Error('A rate table with this name already exists.')
  }

  if (
    input.effectiveDate &&
    input.expiryDate &&
    input.expiryDate < input.effectiveDate
  ) {
    throw new Error(
      'Expiration date cannot precede the effective date.'
    )
  }

  return {
    id: uid(),

    code: nextCode(
      workspace.rateTables.filter(t => t.type === type),
      type === 'publish' ? 'PUB' : 'CUS'
    ),

    name,
    type,
    clientId,
    status: 'draft',

    effectiveDate: input.effectiveDate || today(),
    expiryDate: input.expiryDate || '',

    version: 0,

    // Published pricing is independent from draft pricing.
    pricing: null,

    draftPricing: clone(
      input.pricing || defaults()
    ),

    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }
}

// ==========================================
// RATE TABLE ELIGIBILITY
// ==========================================

export function tableStatus(table, date = today()) {
  if (table.status === 'inactive') {
    return 'inactive'
  }

  if (!table.pricing) {
    return 'draft'
  }

  if (
    table.effectiveDate &&
    date < table.effectiveDate
  ) {
    return 'scheduled'
  }

  if (
    table.expiryDate &&
    date > table.expiryDate
  ) {
    return 'expired'
  }

  return 'active'
}

export function eligibleTables(
  workspace,
  clientId,
  type = 'all',
  date = today()
) {
  const client = workspace.clients.find(
    c => c.id === clientId &&
         c.status === 'active'
  )

  if (!client) return []

  return workspace.rateTables.filter(table => {
    if (tableStatus(table, date) !== 'active') {
      return false
    }

    if (type !== 'all' && table.type !== type) {
      return false
    }

    return (
      table.type === 'publish' ||
      (
        table.type === 'custom' &&
        table.clientId === clientId
      )
    )
  })
}

// ==========================================
// CLIENT-BASED SHIPPING CALCULATION
// ==========================================

export function calculateClient(
  workspace,
  form
) {
  const errors = {}

  if (!form.clientId) {
    errors.clientId = 'Select a client.'
  }

  if (!['publish', 'custom'].includes(form.rateType)) {
    errors.rateType = 'Select a valid rate type.'
  }

  if (!form.rateTableId) {
    errors.rateTableId = 'Select a rate table.'
  }

  if (Object.keys(errors).length) {
    return { errors }
  }

  const table = eligibleTables(
    workspace,
    form.clientId,
    form.rateType
  ).find(t => t.id === form.rateTableId)

  if (!table) {
    return {
      errors: {
        rateTableId:
          'This rate table is not available for the selected client.'
      }
    }
  }

  const result = calculate(
    table.pricing,
    form
  )

  if (Object.keys(result.errors).length) {
    return result
  }

  const client = workspace.clients.find(
    c => c.id === form.clientId
  )

  return {
    ...result,

    clientId: client.id,
    clientName: client.name,

    rateType: table.type,
    rateTableId: table.id,
    rateTableName: table.name,
    rateCode: table.code,
    rateVersion: table.version
  }
}

// ==========================================
// SMART RATE RECOMMENDATIONS
// ==========================================

export function recommendRates(
  workspace,
  shipment
) {
  const tables = eligibleTables(
    workspace,
    shipment.clientId
  )

  return tables
    .map(table => {
      const result = calculateClient(
        workspace,
        {
          ...shipment,
          rateType: table.type,
          rateTableId: table.id
        }
      )

      if (Object.keys(result.errors).length) {
        return null
      }

      return result
    })
    .filter(Boolean)
    .sort((a, b) => a.total - b.total)
}

// ==========================================
// BATCH SHIPPING CALCULATOR
// ==========================================

export function calculateBatch(
  workspace,
  settings,
  shipments
) {
  const results = shipments.map(shipment => {
    const result = calculateClient(
      workspace,
      {
        ...shipment,
        ...settings
      }
    )

    return {
      id: shipment.id,
      origin: shipment.origin,
      destination: shipment.destination,
      weight: shipment.weight,
      ...result
    }
  })

  const successful = results.filter(
    r => !Object.keys(r.errors).length
  )

  const failed = results.filter(
    r => Object.keys(r.errors).length
  )

  return {
    results,
    successful: successful.length,
    failed: failed.length,

    total: failed.length
      ? null
      : Math.round(
          successful.reduce(
            (sum, r) => sum + r.total,
            0
          ) * 100
        ) / 100
  }
}

// ==========================================
// NEGOTIATION SIMULATOR
// ==========================================

export function adjustPricing(
  pricing,
  percentage
) {
  const percent = Number(percentage)

  if (
    !Number.isFinite(percent) ||
    percent <= -100
  ) {
    throw new Error('Invalid percentage adjustment.')
  }

  const adjusted = clone(pricing)

  const factor = 1 + percent / 100

  for (const strategy of Object.keys(strategies)) {
    for (const mode of ['routes', 'zones']) {
      adjusted[strategy][mode] =
        adjusted[strategy][mode].map(row => ({
          ...row,

          rates: row.rates.map(rate => {
            const next = Math.round(
              Number(rate) * factor * 100
            ) / 100

            if (rateError(next)) {
              throw new Error(
                'Adjustment produces an invalid rate.'
              )
            }

            return next
          })
        }))
    }
  }

  return adjusted
}

// ==========================================
// RATE DIAGNOSTIC CENTER
// ==========================================

export function diagnosePricing(pricing) {
  const issues = []

  if (!pricing) {
    return [{
      level: 'error',
      message: 'Pricing configuration is missing.'
    }]
  }

  for (const strategy of Object.keys(strategies)) {
    const config = pricing[strategy]
    const label = strategies[strategy]

    if (!config) {
      issues.push({
        level: 'error',
        message: `${label}: configuration missing.`
      })

      continue
    }

    if (
      !Array.isArray(config.brackets) ||
      bracketError(config.brackets)
    ) {
      issues.push({
        level: 'error',
        message: `${label}: invalid weight brackets.`
      })

      continue
    }

    let validRows = 0

    for (const mode of ['routes', 'zones']) {
      if (!Array.isArray(config[mode])) {
        issues.push({
          level: 'error',
          message: `${label}: missing ${mode} collection.`
        })

        continue
      }

      const seen = new Set()

      for (const row of config[mode]) {
        const route =
          `${row.origin} → ${row.destination}`

        const key = JSON.stringify([
          row.origin,
          row.destination
        ])

        if (!row.origin || !row.destination) {
          issues.push({
            level: 'error',
            message: `${label}: incomplete route.`
          })
        }

        if (seen.has(key)) {
          issues.push({
            level: 'error',
            message: `${label}: duplicate ${route}.`
          })
        }

        seen.add(key)

        if (
          !Array.isArray(row.rates) ||
          row.rates.length !== config.brackets.length ||
          row.rates.some(rateError)
        ) {
          issues.push({
            level: 'error',
            message: `${label}: invalid rates for ${route}.`
          })

          continue
        }

        if (row.origin && row.destination) {
          validRows++
        }

        // Detect price drops between weight brackets.

        for (
          let i = 0;
          i < config.brackets.length - 1;
          i++
        ) {
          const current = config.brackets[i]
          const next = config.brackets[i + 1]

          const before =
            strategy === 'minimum' && i === 0
              ? Number(row.rates[i])
              : current.max * Number(row.rates[i])

          const after =
            next.min * Number(row.rates[i + 1])

          if (after < before) {
            issues.push({
              level: 'warning',

              message:
                `${label}: ${route} has a price drop ` +
                `between ${current.max} kg and ${next.min} kg.`
            })
          }
        }
      }
    }

    if (!validRows) {
      issues.push({
        level: 'error',
        message: `${label}: no configured shipping rates.`
      })
    }
  }

  return issues
}

// ==========================================
// PUBLISH DRAFT / RATE SANDBOX
// ==========================================

export function publishDraft(table, workspace) {
  if (!table.draftPricing) {
    throw new Error('No draft is available.')
  }

  if (
    table.type === 'custom' &&
    !workspace.clients.some(
      c =>
        c.id === table.clientId &&
        c.status === 'active'
    )
  ) {
    throw new Error('The assigned client must be active.')
  }

  const issues = diagnosePricing(
    table.draftPricing
  )

  if (issues.some(i => i.level === 'error')) {
    throw new Error(
      'Resolve all diagnostic errors before publishing.'
    )
  }

  return {
    ...table,
    status: 'active',
    pricing: clone(table.draftPricing),
    draftPricing: null,
    version: table.version + 1,
    updatedAt: new Date().toISOString()
  }
}

// ==========================================
// INITIAL WORKSPACE / MIGRATION
// ==========================================

export function initialWorkspace(oldPricing) {
  const clients = [
    {
      id: 'demo-client-1',
      code: 'CLI-0001',
      name: 'ABC Trading Corporation',
      status: 'active'
    },
    {
      id: 'demo-client-2',
      code: 'CLI-0002',
      name: 'XYZ Retail Solutions',
      status: 'active'
    },
    {
      id: 'demo-client-3',
      code: 'CLI-0003',
      name: 'Prime Distribution Inc.',
      status: 'active'
    }
  ]

  const standard = clone(
    oldPricing || defaults()
  )

  const makeTable = (
    id,
    code,
    name,
    type,
    clientId,
    pricing
  ) => ({
    id,
    code,
    name,
    type,
    clientId,
    status: 'active',
    pricing,
    draftPricing: null,
    version: 1,
    effectiveDate: today(),
    expiryDate: '',
    createdAt: new Date().toISOString()
  })

  return {
    schemaVersion: 2,

    clients,

    rateTables: [
      makeTable(
        'demo-publish-1',
        'PUB-0001',
        'Standard Nationwide Rates',
        'publish',
        null,
        standard
      ),

      makeTable(
        'demo-custom-1',
        'CUS-0001',
        'ABC Corporate Contract',
        'custom',
        clients[0].id,
        adjustPricing(standard, -10)
      ),

      makeTable(
        'demo-custom-2',
        'CUS-0002',
        'XYZ Preferred Rates',
        'custom',
        clients[1].id,
        adjustPricing(standard, -5)
      )
    ],

    history: []
  }
}