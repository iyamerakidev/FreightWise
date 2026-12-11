
import {
  clone,
  diagnosePricing, serviceCodes, chargeCodeError
} from './workspace.js'

import {
  strategies,
  rateError,
  bracketError
} from './pricing.js'

// ==========================================
// MONEY HELPERS
// ==========================================

const roundMoney = value =>
  Math.round(Number(value) * 100) / 100

export function minimumSuggestedRate(
  previousCharge,
  nextWeight
) {
  const amount = Number(previousCharge)
  const weight = Number(nextWeight)

  if (
    !Number.isFinite(amount) ||
    !Number.isFinite(weight) ||
    amount <= 0 ||
    weight <= 0
  ) {
    throw new Error(
      'Invalid values for rate correction.'
    )
  }

  let cents = Math.ceil(
    amount * 100 / weight
  )

  // Avoid floating-point rounding problems.

  while (
    roundMoney(weight * cents / 100) <
    roundMoney(amount)
  ) {
    cents++
  }

  return cents / 100
}

// ==========================================
// CALCULATE WEIGHT BOUNDARY
// ==========================================

function boundaryCharges(
  strategy,
  brackets,
  rates,
  index
) {
  const previous = brackets[index]
  const next = brackets[index + 1]

  const before =
    strategy === 'minimum' && index === 0
      ? Number(rates[index])
      : Number(previous.max) *
        Number(rates[index])

  const after =
    Number(next.min) *
    Number(rates[index + 1])

  return {
    before: roundMoney(before),
    after: roundMoney(after),
    previousWeight: Number(previous.max),
    nextWeight: Number(next.min)
  }
}

// ==========================================
// VALIDATE ROW
// ==========================================

function isValidRow(row, brackets) {
  return Boolean(
    row &&
    row.origin &&
    row.destination &&
    Array.isArray(row.rates) &&
    row.rates.length === brackets.length &&
    !row.rates.some(rateError)
  )
}

// ==========================================
// STRUCTURED DIAGNOSTICS
// ==========================================

export function filterDiagnosticIssues({ table, issues }, query, severity, acknowledgments, version = 'latest') {
  return issues.filter(issue => {
    const reviewed = Boolean(acknowledgments[issue.id])
    const searchable = [
      table.name, table.code, table.chargeCode, version === 'latest' && table.draftClassification?.chargeCode,
      issue.message, issue.strategyLabel, issue.origin, issue.destination
    ].filter(Boolean).join(' ').toLowerCase()

    const matchesSeverity = severity === 'all' ||
      (severity === 'warning' && issue.level === 'warning' && !reviewed) ||
      (severity === 'error' && issue.level === 'error') ||
      (severity === 'acknowledged' && issue.level === 'warning' && reviewed)

    return matchesSeverity && searchable.includes(query.trim().toLowerCase())
  })
}

export function inspectRateTable(
  table,
  version = 'latest',
  allTables = []
) {
  if (version !== 'live' && table.draftClassification) table = { ...table, ...table.draftClassification }
  const pricing =
    version === 'live'
      ? table.pricing
      : table.draftPricing || table.pricing

  if (!pricing) {
    return []
  }

  const issues = []

  const codeError = table.chargeCode && chargeCodeError({ rateTables: allTables }, table.chargeCode, table.id)
  if (codeError) {
    issues.push({ id: JSON.stringify([table.id, 'invalid-charge-code', table.chargeCode]), level: 'error', message: codeError, tableId: table.id, category: 'Charge Code Issues', fixable: false })
  }
  if (table.chargeBasis && !['KG', 'CBM'].includes(table.chargeBasis)) {
    issues.push({ id: JSON.stringify([table.id, 'invalid-charge-basis']), level: 'error', message: `${table.name}: invalid charge basis ${table.chargeBasis}.`, tableId: table.id, category: 'Charge Code Issues', fixable: false })
  }
  if (table.chargeCode && table.freightMode && table.serviceMode) {
    const serviceCode = serviceCodes[table.serviceMode]
    const parts = table.chargeCode.split('_')
    if (parts[0] !== table.freightMode || parts[1] !== serviceCode) issues.push({ id: JSON.stringify([table.id, 'charge-code-mismatch']), level: 'error', message: `${table.name}: charge code classification does not match configured freight or service mode.`, tableId: table.id, category: 'Charge Code Issues', fixable: false })
  }
  if (table.chargeBasis && Object.values(pricing).some(config => (config.basis || 'KG') !== table.chargeBasis)) {
    issues.push({ id: JSON.stringify([table.id, 'basis-mismatch']), level: 'error', message: `${table.name}: charge basis does not match the saved quantity brackets.`, tableId: table.id, category: 'Charge Code Issues', fixable: false })
  }

  if (!table.chargeCode || !table.freightMode || !table.serviceMode || !table.chargeBasis || !table.pricingOption) {
    issues.push({
      id: JSON.stringify([table.id, 'legacy-classification']),
      level: 'warning',
      message: `${table.name}: missing freight classifications or charge code. This legacy rate remains accessible; classify it in a working draft before publishing changes.`,
      tableId: table.id,
      category: 'Missing Configuration',
      fixable: false
    })
  }

  // Preserve the original blocking errors.

  const originalIssues =
    diagnosePricing(pricing)

  originalIssues
    .filter(issue =>
      issue.level === 'error' ||
      (
        issue.level === 'warning' &&
        !issue.message.includes('price drop')
      )
    )
    .forEach((issue, index) => {
      issues.push({
        ...issue,

        id: JSON.stringify([
          table.id,
          issue.level,
          issue.message,
          index
        ]),

        tableId: table.id,
        category: 'Configuration Issues',
        fixable: false
      })
    })

  // Generate detailed price-boundary warnings.

  for (const strategy of Object.keys(strategies)) {
    const config = pricing[strategy]

    if (
      !config ||
      !Array.isArray(config.brackets) ||
      bracketError(config.brackets, config.basis || 'KG')
    ) {
      continue
    }

    for (const mode of ['routes', 'zones']) {
      const rows = config[mode]

      if (!Array.isArray(rows)) continue

      rows.forEach((row, rowIndex) => {
        if (!isValidRow(row, config.brackets)) {
          return
        }

        for (
          let index = 0;
          index < config.brackets.length - 1;
          index++
        ) {
          const boundary = boundaryCharges(
            strategy,
            config.brackets,
            row.rates,
            index
          )

          if (boundary.after >= boundary.before) {
            continue
          }

          const currentRate =
            Number(row.rates[index + 1])

          const suggestedRate = Math.max(
            currentRate,

            minimumSuggestedRate(
              boundary.before,
              boundary.nextWeight
            )
          )

          // Fingerprint changes whenever relevant
          // pricing values change.

          const issueId = JSON.stringify([
            table.id,
            strategy,
            mode,
            row.id ?? rowIndex,
            row.origin,
            row.destination,
            boundary.previousWeight,
            boundary.nextWeight,
            Number(row.rates[index]),
            currentRate
          ])

          issues.push({
            id: issueId,

            tableId: table.id,
            tableName: table.name,

            level: 'warning',
            category: config.basis === 'CBM' ? 'CBM Boundary Price Drops' : 'KG Boundary Price Drops',

            strategy,
            strategyLabel: strategies[strategy],

            mode,
            rowId: row.id ?? null,
            rowIndex,

            origin: row.origin,
            destination: row.destination,

            bracketIndex: index + 1,

            previousWeight:
              boundary.previousWeight,

            nextWeight:
              boundary.nextWeight,

            previousCharge:
              boundary.before,

            nextCharge:
              boundary.after,

            difference: roundMoney(
              boundary.before - boundary.after
            ),

            unit: config.basis === 'CBM' ? 'CBM' : 'kg',
            currentRate,
            suggestedRate,

            fixable: true,

            message:
              `${row.origin} → ${row.destination}: ` +
              `freight charge decreases between ` +
              `${boundary.previousWeight} ${config.basis === 'CBM' ? 'CBM' : 'kg'} and ` +
              `${boundary.nextWeight} ${config.basis === 'CBM' ? 'CBM' : 'kg'}.`
          })
        }
      })
    }
  }

  return issues
}

// ==========================================
// APPLY SINGLE CORRECTION TO DRAFT
// ==========================================

export function applySuggestedFix(
  table,
  selectedIssue
) {
  const currentIssues = inspectRateTable(
    table,
    'latest'
  )

  const issue = currentIssues.find(
    item =>
      item.id === selectedIssue.id &&
      item.fixable
  )

  if (!issue) {
    throw new Error(
      'This warning has changed. Run diagnostics again.'
    )
  }

  const pricing = clone(
    table.draftPricing || table.pricing
  )

  const config = pricing[issue.strategy]
  const rows = config[issue.mode]

  const row = issue.rowId != null
    ? rows.find(item =>
        item.id === issue.rowId &&
        item.origin === issue.origin &&
        item.destination === issue.destination
      )
    : rows[issue.rowIndex]

  if (
    !row ||
    row.origin !== issue.origin ||
    row.destination !== issue.destination
  ) {
    throw new Error(
      'The affected route could not be found.'
    )
  }

  if (rateError(issue.suggestedRate)) {
    throw new Error(
      'Suggested rate is invalid.'
    )
  }

  row.rates[issue.bracketIndex] =
    issue.suggestedRate

  return {
    ...table,

    // Never overwrite the published pricing.

    draftPricing: pricing,

    updatedAt:
      new Date().toISOString()
  }
}

// ==========================================
// PREVIEW ALL CORRECTIONS
// ==========================================

export function previewAllFixes(
  table,
  acknowledgments = {}
) {
  if (!table.draftPricing && !table.pricing) {
    throw new Error(
      'No pricing configuration is available.'
    )
  }

  let working = {
    ...table,

    draftPricing: clone(
      table.draftPricing || table.pricing
    )
  }

  const changes = []

  // Recalculate after each correction.
  // A correction can affect the next boundary.

  const limit = 10000

  for (let attempt = 0; attempt < limit; attempt++) {
    const issue = inspectRateTable(
      working,
      'latest'
    ).find(item =>
      item.fixable &&
      !acknowledgments[item.id]
    )

    if (!issue) {
      return {
        tableId: table.id,

        sourceFingerprint: JSON.stringify(
          table.draftPricing || table.pricing
        ),

        pricing: working.draftPricing,

        changes
      }
    }

    working = applySuggestedFix(
      working,
      issue
    )

    changes.push({
      strategy: issue.strategyLabel,
      mode: issue.mode,
      unit: issue.unit,

      route:
        `${issue.origin} → ${issue.destination}`,

      boundary:
        `${issue.previousWeight} → ${issue.nextWeight} ${issue.unit || 'kg'}`,

      previousRate:
        issue.currentRate,

      proposedRate:
        issue.suggestedRate
    })
  }

  throw new Error(
    'Correction limit reached. Review the table manually.'
  )
}
