
import React, { useState } from 'react'

import {
  Calculator,
  Building2,
  Sparkles,
  Info
} from 'lucide-react'

import {
  Button,
  Card,
  Field,
  Input,
  Select
} from './ui.jsx'

import CalculatorPage from './CalculatorPage.jsx'
import SmartRecommendations from './SmartRecommendations.jsx'

import {
  strategies,
  availableOrigins,
  availableDestinations,
  calculate
} from '../lib/pricing.js'

import {
  eligibleTables,
  rateTypes
} from '../lib/workspace.js'

export default function ClientCalculator({
  workspace,
  notify,
  initialClient = ''
}) {
  const [clientId, C] = useState(initialClient)
  const [rateType, T] = useState('')
  const [rateTableId, R] = useState('')
  const [compare, CMP] = useState(false)

  const [shipment, SH] = useState({
    strategy: 'minimum',
    origin: '',
    destination: '',
    weight: ''
  })

  const [showRecommendations, SR] = useState(false)

  const clients = workspace.clients.filter(
    c => c.status === 'active'
  )

  const options = eligibleTables(
    workspace,
    clientId,
    rateType
  )

  const selected = options.find(
    t => t.id === rateTableId
  )

  const config = selected?.pricing[shipment.strategy]

  const origins = config
    ? availableOrigins(config)
    : []

  const destinations = config && shipment.origin
    ? availableDestinations(config, shipment.origin)
    : []

  const resetComparison = () => {
    SR(false)

    SH({
      strategy: 'minimum',
      origin: '',
      destination: '',
      weight: ''
    })
  }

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

    SR(false)
  }

  const compareRates = e => {
    e.preventDefault()

    const result = calculate(
      selected.pricing,
      shipment
    )

    if (Object.keys(result.errors).length) {
      notify(
        Object.values(result.errors).join(' '),
        true
      )

      return
    }

    SR(true)
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            CLIENT-BASED FREIGHT ESTIMATION
          </div>

          <h1>Shipping Calculator</h1>

          <p>
            Select a client and pricing agreement
            before calculating freight charges.
          </p>
        </div>
      </div>

      <Card className="fw-panel">
        <div className="fw-inline">
          <Building2 size={23} />

          <div>
            <h2>Client and Rate Selection</h2>

            <p>
              Choose the applicable client pricing table.
            </p>
          </div>
        </div>

        <div className="fw-form-grid mt-4">
          <Field label="Client" required>
            <Select
              value={clientId}
              onChange={e => {
                C(e.target.value)
                T('')
                R('')
                resetComparison()
              }}
            >
              <option value="">Select client</option>

              {clients.map(client => (
                <option key={client.id} value={client.id}>
                  {client.code} — {client.name}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Rate Type" required>
            <Select
              disabled={!clientId}
              value={rateType}
              onChange={e => {
                T(e.target.value)
                R('')
                resetComparison()
              }}
            >
              <option value="">Select rate type</option>
              <option value="publish">Publish Rates</option>
              <option value="custom">Custom Rates</option>
            </Select>
          </Field>

          <Field label="Rates" required>
            <Select
              disabled={
                !clientId ||
                !rateType ||
                !options.length
              }
              value={rateTableId}
              onChange={e => {
                R(e.target.value)
                resetComparison()
              }}
            >
              <option value="">Select rate table</option>

              {options.map(table => (
                <option key={table.id} value={table.id}>
                  {table.code} — {table.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        {clientId && rateType && !options.length && (
          <div className="fw-notice mt-4">
            <Info size={17} />

            No active {rateTypes[rateType]} are
            available for the selected client.
          </div>
        )}

        {selected && (
          <div className="fw-notice mt-4">
            <strong>{selected.name}</strong>

            · {selected.code}

            · Version {selected.version}
          </div>
        )}
      </Card>

      {!selected ? (
        <Card className="fw-panel">
          <div className="empty">
            <Calculator size={32} />

            <h3>Select a pricing agreement</h3>

            <p>
              Complete the Client, Rate Type and Rates
              fields to unlock shipping calculations.
            </p>
          </div>
        </Card>
      ) : (
        <>
          <CalculatorPage
            key={`${clientId}-${selected.id}-${selected.version}`}
            data={selected.pricing}
            notify={notify}
          />

          <Card className="fw-panel">
            <div className="fw-inline fw-between">
              <div>
                <h2>Smart Rate Comparison</h2>

                <p>
                  Compare other eligible pricing
                  agreements for this client.
                </p>
              </div>

              <Button
                variant="outline"
                onClick={() => CMP(!compare)}
              >
                <Sparkles size={16} />

                {compare
                  ? 'Hide Comparison'
                  : 'Compare Rates'}
              </Button>
            </div>

            {compare && (
              <form
                className="space-y-4 mt-4"
                onSubmit={compareRates}
              >
                <Field label="Pricing Strategy" required>
                  <Select
                    value={shipment.strategy}
                    onChange={e =>
                      change('strategy', e.target.value)
                    }
                  >
                    {Object.entries(strategies).map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </Select>
                </Field>

                <div className="fw-form-grid">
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
                      disabled={!shipment.origin}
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

                  <Field label="Actual Weight (kg)" required>
                    <Input
                      type="number"
                      min="1"
                      step="1"
                      value={shipment.weight}
                      onChange={e =>
                        change('weight', e.target.value)
                      }
                    />
                  </Field>
                </div>

                <Button type="submit">
                  <Sparkles size={16} />
                  Find Eligible Rates
                </Button>
              </form>
            )}
          </Card>

          {compare && showRecommendations && (
            <SmartRecommendations
              workspace={workspace}
              shipment={{ ...shipment, clientId }}
            />
          )}
        </>
      )}
    </>
  )
}
