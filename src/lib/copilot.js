import { locations } from '../data/locations.js'
import { cargoVolume, strategies } from './pricing.js'
import {
  buildChargeCode, calculateClient, chargeBases, classificationError,
  eligibleTables, freightModes, normalizeChargeCode, pricingOptions, rateBasis, rateStrategy, serviceCodes
} from './workspace.js'

const key = value => String(value ?? '').trim().toLowerCase().replace(/[^a-z0-9]/g, '')
const knownLocation = value => {
  const matches = locations.filter(location => key(location.name) === key(value))
  return matches.length === 1 ? matches[0].name : ''
}
const enumMatch = (value, options) => options.find(option => key(option) === key(value)) ?? null

export const copilotErrors = Object.freeze({
  ACCESS_NOT_CONFIGURED: 'The server is missing its Copilot access token configuration.',
  ACCESS_DENIED: 'The Copilot access token was rejected. Check the token and try again.',
  INVALID_REQUEST: 'The Copilot request is invalid. Check the prompt and try again.',
  GEMINI_NOT_CONFIGURED: 'Check the server’s Gemini API key and model configuration.',
  COPILOT_QUOTA: 'Copilot reached its request limit. Try again in a minute.',
  QUOTA_STORE_UNAVAILABLE: 'The server could not use its Copilot quota store.',
  GEMINI_QUOTA: 'Gemini reached its usage limit. Try again later.',
  GEMINI_TIMEOUT: 'Gemini took too long to respond. Try again.',
  GEMINI_NETWORK: 'The server could not connect to Gemini. Try again.',
  GEMINI_RESPONSE: 'Gemini returned an invalid or incomplete response. Try again.',
  GEMINI_SERVICE: 'Gemini could not process the request. Try again later.'
})

export function normalizeServiceMode(value) {
  return Object.entries(serviceCodes).find(([name, code]) =>
    key(value) === key(name) || key(value) === key(code)
  )?.[0] ?? null
}

const string = { type: ['string', 'null'], maxLength: 180 }
const number = { type: ['number', 'null'], exclusiveMinimum: 0 }
const integer = { type: ['integer', 'null'], minimum: 1 }
const questions = { type: 'array', maxItems: 8, items: { type: 'string', maxLength: 300 } }
const note = { type: 'string', maxLength: 500 }
const object = properties => ({ type: 'object', additionalProperties: false, properties })
const nullableChoice = (...values) => ({ type: ['string', 'null'], enum: [...values, null] })
const rateFields = {
  freightMode: string, serviceMode: string, chargeBasis: string, pricingOption: string,
  rateType: nullableChoice('publish', 'custom')
}
export const responseSchemas = Object.freeze({
  'charge-code': object({ ...rateFields, identifier: string, questions }),
  shipping: object({
    ...rateFields, client: string, clientId: string, origin: string, destination: string, chargeCode: string,
    weightKg: number, cbm: number, length: number, width: number, height: number,
    unit: nullableChoice('cm', 'm'), packageQuantity: integer, questions
  }),
  diagnostics: {
    ...object({
      summary: note,
      priorities: {
        type: 'array', maxItems: 10,
        items: {
          ...object({ findingId: { type: 'integer', minimum: 1 }, explanation: note, correction: note }),
          required: ['findingId', 'explanation', 'correction']
        }
      }
    }),
    required: ['summary', 'priorities']
  }
})

export function geminiResponseSchema(feature) {
  const schema = responseSchemas[feature]
  if (feature === 'diagnostics') return schema
  const properties = {
    ...schema.properties,
    freightMode: nullableChoice(...freightModes),
    serviceMode: nullableChoice(...Object.keys(serviceCodes)),
    chargeBasis: nullableChoice(...chargeBases),
    pricingOption: nullableChoice(...pricingOptions)
  }
  if (feature === 'shipping') {
    delete properties.clientId
    properties.client = { ...string, description: 'Copy the explicit client code or name exactly, or use null if absent.' }
    return { ...schema, properties, required: ['client'] }
  }
  return { ...schema, properties }
}

const findingSchema = {
  ...object({
    id: { type: 'integer', minimum: 1 },
    severity: { type: 'string', enum: ['error', 'warning'] },
    category: { type: 'string', maxLength: 100 },
    correction: note
  }),
  required: ['id', 'severity', 'category', 'correction']
}
const requestSchema = {
  ...object({
    feature: { type: 'string', enum: Object.keys(responseSchemas) },
    text: { type: 'string', minLength: 2, maxLength: 3000 },
    context: object({ findings: { type: 'array', maxItems: 15, items: findingSchema } })
  }),
  required: ['feature', 'text', 'context']
}

function matchesSchema(value, schema) {
  const types = Array.isArray(schema.type) ? schema.type : [schema.type]
  if (value === null) return types.includes('null')
  if (schema.enum && !schema.enum.includes(value)) return false
  if (Array.isArray(value)) {
    return types.includes('array') && value.length <= schema.maxItems &&
      value.every(item => matchesSchema(item, schema.items))
  }
  if (typeof value === 'object') {
    return types.includes('object') &&
      (schema.required || []).every(field => Object.hasOwn(value, field)) &&
      Object.entries(value).every(([field, entry]) =>
        Object.hasOwn(schema.properties, field) && matchesSchema(entry, schema.properties[field])
      )
  }
  if (typeof value === 'string') {
    return types.includes('string') && value.trim().length >= (schema.minLength ?? 1) &&
      value.length <= (schema.maxLength ?? Infinity)
  }
  return typeof value === 'number' && Number.isFinite(value) &&
    (types.includes('number') || types.includes('integer') && Number.isSafeInteger(value)) &&
    value >= (schema.minimum ?? -Infinity) && value > (schema.exclusiveMinimum ?? -Infinity)
}

export function validateCopilotRequest(body) {
  return matchesSchema(body, requestSchema) &&
    (body.feature === 'diagnostics' ? Array.isArray(body.context.findings) : !Object.keys(body.context).length)
}

export function validateCopilotResponse(feature, response, findings = []) {
  if (!Object.hasOwn(responseSchemas, feature) || !matchesSchema(response, responseSchemas[feature])) return false

  if (feature === 'diagnostics') {
    const references = response.priorities.map(item => item.findingId)
    return references.length === new Set(references).size &&
      references.every(id => findings.some(finding => finding.id === id))
  }

  return (!response.freightMode || Boolean(enumMatch(response.freightMode, freightModes))) &&
    (!response.serviceMode || Boolean(normalizeServiceMode(response.serviceMode))) &&
    (!response.chargeBasis || Boolean(enumMatch(response.chargeBasis, chargeBases))) &&
    (!response.pricingOption || Boolean(enumMatch(response.pricingOption, pricingOptions)))
}

export function prepareChargeCode(workspace, response) {
  if (!validateCopilotResponse('charge-code', response)) return null

  const fields = {
    freightMode: enumMatch(response.freightMode, freightModes),
    serviceMode: normalizeServiceMode(response.serviceMode),
    chargeBasis: enumMatch(response.chargeBasis, chargeBases),
    pricingOption: enumMatch(response.pricingOption, pricingOptions),
    identifier: response.identifier?.trim(),
    rateType: response.rateType || 'publish'
  }
  const chargeCode = buildChargeCode(fields)
  const error = classificationError(workspace, { ...fields, chargeCode })
  const questions = [...(response.questions || [])]
  if (error) questions.push(error)
  if (!fields.identifier) questions.push('Provide a charge code identifier.')
  return { ...fields, chargeCode, questions, valid: !questions.length }
}

export function matchCopilotShipment(workspace, response) {
  if (!validateCopilotResponse('shipping', response)) return null

  const clients = workspace.clients.filter(client => client.status === 'active' &&
    (response.clientId ? client.id === response.clientId :
      Boolean(response.client) && [client.name, client.code].some(value => key(value) === key(response.client))))
  const client = clients.length === 1 ? clients[0] : null
  const origin = knownLocation(response.origin)
  const destination = knownLocation(response.destination)
  const strategyPreference = rateStrategy({ pricingOption: enumMatch(response.pricingOption, pricingOptions) })
  const mode = enumMatch(response.freightMode, freightModes)
  const service = normalizeServiceMode(response.serviceMode)
  const quantities = {
    weight: response.weightKg ?? '',
    cbm: response.cbm ?? cargoVolume({
      length: response.length, width: response.width, height: response.height,
      quantity: response.packageQuantity, unit: response.unit
    }) ?? ''
  }
  const candidates = client ? eligibleTables(workspace, client.id, response.rateType || 'all') : []
  const matches = candidates.flatMap(table => {
    if (response.chargeCode && normalizeChargeCode(table.chargeCode || table.code) !== normalizeChargeCode(response.chargeCode)) return []
    if (mode && mode !== table.freightMode || service && service !== table.serviceMode) return []
    if (strategyPreference && table.pricingOption && rateStrategy(table) !== strategyPreference) return []

    return (table.pricingOption || strategyPreference ? [rateStrategy(table, strategyPreference)] : Object.keys(strategies))
      .flatMap(strategy => {
        if (response.chargeBasis && rateBasis(table, strategy) !== enumMatch(response.chargeBasis, chargeBases)) return []
        const form = {
          ...quantities, origin, destination, strategy,
          clientId: client.id, rateTableId: table.id, rateType: table.type
        }
        const result = calculateClient(workspace, form)
        return Object.keys(result.errors).length ? [] : [{ table, form }]
      })
  })

  const questions = [...(response.questions || [])]
  if (!client) questions.push('Provide one exact active client name or client code.')
  if (!origin || !destination) questions.push('Provide a configured origin and destination.')
  if (!quantities.weight && !quantities.cbm) questions.push('Provide weight in kg, CBM, or dimensions with units and package count.')
  if (client && origin && destination && (quantities.weight || quantities.cbm)) {
    if (!matches.length) questions.push('No eligible rate matches the requested service, route, and quantity.')
    if (matches.length > 1) questions.push('Specify a charge code and, for legacy rates, a pricing strategy.')
  }
  return { match: matches.length === 1 ? matches[0] : null, questions, valid: matches.length === 1 && !questions.length }
}

export function prioritizeFindings(issues) {
  return [...issues].sort((left, right) => Number(right.level === 'error') - Number(left.level === 'error'))
}

export function diagnosticReferences(issues) {
  return prioritizeFindings(issues).slice(0, 15).map((issue, index) => ({
    id: index + 1,
    severity: issue.level,
    category: issue.category || 'Rate configuration',
    correction: issue.fixable
      ? 'Review the suggested working-draft adjustment and recheck its bracket boundary.'
      : issue.category === 'Charge Code Issues' || issue.category === 'Missing Configuration'
        ? 'Review the freight and service classifications, charge basis, pricing option and charge code.'
        : 'Review the affected rate and its configured quantity brackets.'
  }))
}
