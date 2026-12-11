
import React, { useRef, useState } from 'react'

import {
  Handshake,
  FlaskConical,
  ArrowRight,
  ShieldCheck,
  Save,
  WandSparkles
} from 'lucide-react'

import {
  Button,
  Card,
  Field,
  Input,
  Select
} from './ui.jsx'

import {
  money,
  calculate,
  strategies,
  availableOrigins,
  availableDestinations
} from '../lib/pricing.js'

import {
  adjustPricing,
  createRateTable,
  calculateClient, demoShipment, eligibleTables,
  freightModes, serviceModes, rateBasis, rateStrategy, uid
} from '../lib/workspace.js'

export default function NegotiationSimulator({
  workspace,
  setWorkspace,
  notify
}) {
  const [clientId, C] = useState('')
  const [sourceId, S] = useState('')
  const [discount, D] = useState(10)
  const [volume, V] = useState('100')
  const [name, N] = useState('')
  const [preview, P] = useState(null)
  const [classification, setClassification] = useState({ freightMode: '', serviceMode: '' })
  const saving = useRef(false)

  const [shipment, SH] = useState({
    strategy: 'minimum',
    origin: '',
    destination: '',
    weight: '', cbm: ''
  })

  const sources = eligibleTables(workspace, clientId, 'publish')
  const source = sources.find(rate => rate.id === sourceId)
  const strategy = rateStrategy(source, shipment.strategy)
  const basis = rateBasis(source, strategy)
  const config = source?.pricing[strategy]

  const origins = config
    ? availableOrigins(config)
    : []

  const destinations = config && shipment.origin
    ? availableDestinations(config, shipment.origin)
    : []

  const change = (key, value) => {
    SH(old => ({
      ...old,
      [key]: value,

      ...(key === 'strategy'
        ? { origin: '', destination: '' }
        : {}),

      ...(key === 'origin'
        ? { destination: '' }
        : {})
    }))

    P(null)
  }

  const simulate = () => {
    P(null)
    setClassification({ freightMode: '', serviceMode: '' })
    saving.current = false
    try {
      if (!clientId || !source) {
        throw new Error('Select a client and published rate table.')
      }

      const original = calculateClient(workspace, { ...shipment, clientId, rateType: 'publish', rateTableId: sourceId })

      if (Object.keys(original.errors).length) {
        throw new Error(
          Object.values(original.errors).join(' ')
        )
      }

      if (
        !Number.isFinite(Number(volume)) ||
        Number(volume) < 1
      ) {
        throw new Error('Enter a valid estimated shipment volume.')
      }

      const pricing = adjustPricing(
        source.pricing,
        -Number(discount)
      )

      const adjusted = calculate(pricing, { ...shipment, strategy, chargeBasis: basis })

      if (Object.keys(adjusted.errors).length) {
        throw new Error('Simulated pricing is invalid.')
      }

      P({
        original,
        adjusted,
        pricing,

        savings:
          original.total - adjusted.total
      })

    } catch (err) {
      notify(err.message, true)
    }
  }

  const saveDraft = () => {
    try {
      if (!preview || !source || saving.current) return
      saving.current = true

      const client = workspace.clients.find(
        c => c.id === clientId
      )
      const identifier = `NEGOTIATED_${uid().split('-')[0]}`

      const table = createRateTable(
        workspace,
        {
          name:
            name.trim() ||
            `${client.name} - ${discount}% Discount`,

          type: 'custom',
          clientId,
          pricing: preview.pricing,
          freightMode: source.freightMode || classification.freightMode,
          serviceMode: source.serviceMode || classification.serviceMode,
          chargeBasis: preview.original.chargeBasis,
          pricingOption: strategies[preview.original.strategy],
          identifier
        }
      )

      setWorkspace(old => ({
        ...old,
        rateTables: [...old.rateTables, table]
      }))

      notify(
        'Custom rate draft created. Review it in Custom Rates.'
      )

      P(null)
      N('')

    } catch (err) {
      saving.current = false
      notify(err.message, true)
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            PRICING INTELLIGENCE
          </div>

          <h1>Negotiation Simulator</h1>

          <p>
            Evaluate client discounts before creating
            a negotiated rate agreement.
          </p>
        </div>
      </div>

      <div className="calculator-grid">
        <Card className="fw-panel">
          <div className="fw-inline">
            <Handshake size={23} />
            <h2>Negotiation Details</h2>
          </div>

          <div className="space-y-4 mt-4">
            <Button type="button" variant="outline" onClick={()=>{
              if ((clientId || sourceId || shipment.origin || shipment.destination || shipment.weight || shipment.cbm ||
                  shipment.strategy !== 'minimum' || name || discount !== 10 || volume !== '100' ||
                  Object.values(classification).some(Boolean)) &&
                  !window.confirm('Replace negotiation inputs with fictional demo data?')) return
              const demo = demoShipment(workspace, shipment.strategy, 'publish', clientId)
              if (!demo) { notify('No eligible published rate has a valid demo shipment.', true); return }
              const { clientId: demoClient, rateTableId, ...details } = demo
              C(demoClient); S(rateTableId); D(10); V('100'); N(''); SH(details); P(null)
              setClassification({ freightMode: '', serviceMode: '' })
            }}><WandSparkles size={15}/> Auto-Fill Demo</Button>
            <Field label="Client" required>
              <Select
                value={clientId}
                onChange={e => {
                  C(e.target.value)
                  S('')
                  P(null)
                }}
              >
                <option value="">Select client</option>

                {workspace.clients.filter(
                  c => c.status === 'active'
                ).map(c => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Base Publish Rate" required>
              <Select
                value={sourceId}
                onChange={e => {
                  S(e.target.value)

                  SH(old => ({
                    ...old,
                    origin: '',
                    destination: ''
                  }))

                  P(null)
                }}
              >
                <option value="">Select published rate</option>

                {sources.map(t => (
                  <option key={t.id} value={t.id}>
                    {t.chargeCode || t.code} · {t.name}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Pricing Strategy">
              <Select
                value={strategy}
                disabled={Boolean(source?.pricingOption)}
                onChange={e =>
                  change('strategy', e.target.value)
                }
              >
                {Object.entries(strategies).map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </Select>
            </Field>

            <Field label="Origin" required>
              <Select
                value={shipment.origin}
                onChange={e =>
                  change('origin', e.target.value)
                }
              >
                <option value="">Select origin</option>

                {origins.map(l => (
                  <option key={l.name} value={l.name}>
                    {l.name}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Destination" required>
              <Select
                value={shipment.destination}
                onChange={e =>
                  change('destination', e.target.value)
                }
              >
                <option value="">Select destination</option>

                {destinations.map(l => (
                  <option key={l.name} value={l.name}>
                    {l.name}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label={basis === 'CBM' ? 'Cargo Volume (CBM)' : 'Actual Weight (kg)'} required>
              <Input
                type="number"
                min={basis === 'CBM' ? '0.01' : '1'}
                step={basis === 'CBM' ? 'any' : '1'}
                value={basis === 'CBM' ? shipment.cbm : shipment.weight}
                onChange={e =>
                  change(basis === 'CBM' ? 'cbm' : 'weight', e.target.value)
                }
              />
            </Field>

            <Field label="Estimated Monthly Shipments">
              <Input
                type="number"
                min="1"
                step="1"
                value={volume}
                onChange={e => {
                  V(e.target.value)
                  P(null)
                }}
              />
            </Field>

            <div>
              <div className="fw-inline fw-between">
                <strong>Proposed Discount</strong>

                <strong className="fw-price">
                  {discount}%
                </strong>
              </div>

              <input
                className="fw-slider"
                type="range"
                min="0"
                max="30"
                step="1"
                value={discount}
                onChange={e => {
                  D(Number(e.target.value))
                  P(null)
                }}
              />

              <div className="fw-inline fw-between fw-muted">
                <span>0%</span>
                <span>30%</span>
              </div>
            </div>

            <Button
              className="w-full"
              disabled={!source || !clientId}
              onClick={simulate}
            >
              <FlaskConical size={17} />
              Simulate Negotiation
            </Button>
          </div>
        </Card>

        <Card className="fw-panel">
          <h2>Simulation Result</h2>

          {preview ? (
            <>
              <div className="fw-stack mt-4">
                <div className="fw-summary">
                  <span>Original Freight Charge</span>
                  <strong>{money(preview.original.total)}</strong>
                </div>

                <ArrowRight size={20} />

                <div className="fw-summary">
                  <span>Proposed Freight Charge</span>
                  <strong>{money(preview.adjusted.total)}</strong>
                </div>

                <div className="fw-summary">
                  <span>Savings per Shipment</span>

                  <strong className="fw-success">
                    {money(preview.savings)}
                  </strong>
                </div>

                <div className="fw-summary">
                  <span>Projected Monthly Savings</span>

                  <strong className="fw-success">
                    {money(preview.savings * Number(volume))}
                  </strong>
                </div>
              </div>

              <div className="fw-notice mt-4">
                <ShieldCheck size={18} />

                Simulation only. Published rates
                remain unchanged.
              </div>

              <div className="mt-4">
                {[
                  ['freightMode', 'Freight Mode', freightModes],
                  ['serviceMode', 'Service Mode', serviceModes]
                ].filter(([key]) => !source?.[key]).map(([key, label, options]) => (
                  <Field key={key} label={label} required>
                    <Select value={classification[key]} onChange={event =>
                      setClassification(previous => ({ ...previous, [key]: event.target.value }))
                    }>
                      <option value="">Select {label.toLowerCase()}</option>
                      {options.map(option => <option key={option}>{option}</option>)}
                    </Select>
                  </Field>
                ))}
                <Field label="New Custom Rate Table Name">
                  <Input
                    value={name}
                    placeholder="Optional custom name"
                    onChange={e => N(e.target.value)}
                  />
                </Field>

                <Button
                  className="w-full mt-4"
                  disabled={!(source?.freightMode || classification.freightMode) || !(source?.serviceMode || classification.serviceMode)}
                  onClick={saveDraft}
                >
                  <Save size={17} />
                  Save as Custom Rate Draft
                </Button>
              </div>
            </>
          ) : (
            <div className="empty">
              <FlaskConical size={35} />

              <h3>Awaiting Simulation</h3>

              <p>
                Configure a proposed client discount
                to evaluate its pricing impact.
              </p>
            </div>
          )}
        </Card>
      </div>
    </>
  )
}
