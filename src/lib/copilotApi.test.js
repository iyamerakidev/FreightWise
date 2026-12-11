import { test } from 'node:test'
import assert from 'node:assert/strict'
import handler from '../../api/copilot.js'

const validRequest = { feature: 'charge-code', text: 'Create a new SEA rate', context: {} }

const request = async (body = validRequest, headers = {}) => {
  const response = {
    headers: {},
    setHeader(field, value) { this.headers[field] = value },
    status(code) { this.code = code; return this },
    json(data) { this.data = data; return this }
  }
  await handler({
    method: 'POST', body,
    headers: { authorization: 'Bearer sample-test-token', 'content-type': 'application/json', ...headers }
  }, response)
  return response
}

test('Copilot validates access and schemas, distinguishes failures, and applies shared or local quota', async t => {
  const keys = ['COPILOT_ACCESS_TOKEN', 'GEMINI_API_KEY', 'GEMINI_MODEL', 'VERCEL_ENV',
    'UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN']
  const original = Object.fromEntries(keys.map(key => [key, process.env[key]]))
  t.after(() => {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  })

  process.env.COPILOT_ACCESS_TOKEN = 'sample-test-token'
  process.env.GEMINI_API_KEY = 'fake-key-for-test'
  process.env.VERCEL_ENV = 'preview'
  delete process.env.GEMINI_MODEL
  delete process.env.UPSTASH_REDIS_REST_URL
  delete process.env.UPSTASH_REDIS_REST_TOKEN
  const calls = []
  let attempts = 0
  let output = { serviceMode: 'Door to Port', rateType: 'custom', chargeBasis: 'CBM' }
  let upstreamStatus = 200
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push([String(url), options])
    if (String(url).includes('example.test')) return Response.json({ result: ++attempts })
    if (upstreamStatus !== 200) return new Response(null, { status: upstreamStatus })
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(output) }] } }] })
  })

  delete process.env.COPILOT_ACCESS_TOKEN
  assert.equal((await request()).data.code, 'ACCESS_NOT_CONFIGURED')
  process.env.COPILOT_ACCESS_TOKEN = 'sample-test-token'
  const denied = await request(validRequest, { authorization: 'Bearer sample-tést-token' })
  assert.equal(denied.code, 401)
  assert.equal(denied.data.code, 'ACCESS_DENIED')
  assert.equal((await request({ ...validRequest, context: { clientList: [] } })).code, 400)
  delete process.env.GEMINI_API_KEY
  assert.equal((await request()).data.code, 'GEMINI_NOT_CONFIGURED')
  process.env.GEMINI_API_KEY = 'fake-key-for-test'
  assert.equal((await request()).data.code, 'QUOTA_STORE_UNAVAILABLE')
  assert.equal(calls.length, 0)

  process.env.UPSTASH_REDIS_REST_URL = 'https://example.test'
  process.env.UPSTASH_REDIS_REST_TOKEN = 'redis-test-token'
  const accepted = await request()
  assert.equal(accepted.code, 200)
  assert.equal(accepted.data.fallback, false)
  assert.deepEqual(accepted.data.result, output)
  assert.match(calls[1][0], /gemini-3.1-flash-lite:generateContent$/)
  assert.doesNotMatch(calls[1][0], /fake-key-for-test/)
  assert.ok(calls[1][1].signal instanceof AbortSignal)
  const schema = JSON.parse(calls[1][1].body).generationConfig.responseJsonSchema
  assert.deepEqual(schema.properties.rateType.enum, ['publish', 'custom', null])
  assert.deepEqual(schema.properties.chargeBasis.enum, ['KG', 'CBM', null])

  output = { ...output, packageQuantity: 2.5 }
  const invalid = await request()
  assert.equal(invalid.code, 502)
  assert.equal(invalid.data.code, 'GEMINI_RESPONSE')
  attempts = 12
  const limited = await request()
  assert.equal(limited.code, 429)
  assert.equal(limited.data.code, 'COPILOT_QUOTA')
  assert.equal(limited.headers['Retry-After'], '60')
  assert.equal(calls.filter(([url]) => url.includes('googleapis.com')).length, 2)

  process.env.VERCEL_ENV = 'development'
  delete process.env.UPSTASH_REDIS_REST_URL
  delete process.env.UPSTASH_REDIS_REST_TOKEN
  output = { client: 'CLI-0001' }
  const warn = t.mock.method(console, 'warn', () => {})
  assert.equal((await request({ feature: 'shipping', text: 'Calculate for CLI-0001', context: {} })).code, 200)
  const shippingSchema = JSON.parse(calls.at(-1)[1].body).generationConfig.responseJsonSchema
  assert.equal(Object.hasOwn(shippingSchema.properties, 'clientId'), false)
  assert.deepEqual(shippingSchema.required, ['client'])

  upstreamStatus = 429
  const providerLimited = await request()
  assert.equal(providerLimited.code, 429)
  assert.equal(providerLimited.data.code, 'GEMINI_QUOTA')
  upstreamStatus = 500
  assert.equal((await request()).data.code, 'GEMINI_SERVICE')
  assert.match(JSON.stringify(warn.mock.calls[0].arguments), /"upstreamStatus":429/)
  assert.doesNotMatch(JSON.stringify(warn.mock.calls[0].arguments), /sample-test-token|fake-key-for-test/)
  assert.equal(attempts, 13)
})
