
import React, { useState } from 'react'

import {
  Layers,
  Plus,
  Trash2,
  Calculator
} from 'lucide-react'

import {
  Button,
  Card,
  Field,
  Input,
  Select
} from './ui.jsx'

import {
  strategies,
  money,
  availableOrigins,
  availableDestinations
} from '../lib/pricing.js'

import {
  uid,
  eligibleTables,
  calculateBatch
} from '../lib/workspace.js'

const newRow = () => ({
  id: uid(),
  origin: '',
  destination: '',
  weight: ''
})

export default function BatchCalculator({
  workspace
}) {
  const [settings, S] = useState({
    clientId: '',
    rateType: '',
    rateTableId: '',
    strategy: 'minimum'
  })

  const [rows, R] = useState([newRow()])
  const [result, RES] = useState(null)

  const options = eligibleTables(
    workspace,
    settings.clientId,
    settings.rateType
  )

  const table = options.find(
    t => t.id === settings.rateTableId
  )

  const config = table?.pricing[settings.strategy]

  const origins = config
    ? availableOrigins(config)
    : []

  const changeSetting = (key, value) => {
    S(old => ({
      ...old,
      [key]: value,

      ...(key === 'clientId'
        ? { rateType: '', rateTableId: '' }
        : {}),

      ...(key === 'rateType'
        ? { rateTableId: '' }
        : {})
    }))

    R(old => old.map(r => ({
      ...r,
      origin: '',
      destination: ''
    })))

    RES(null)
  }

  const updateRow = (id, key, value) => {
    R(old => old.map(r =>
      r.id === id
        ? {
            ...r,
            [key]: value,

            ...(key === 'origin'
              ? { destination: '' }
              : {})
          }
        : r
    ))

    RES(null)
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            ADVANCED PRICING TOOLS
          </div>

          <h1>Batch Shipping Calculator</h1>

          <p>
            Calculate multiple shipments using a
            single client pricing agreement.
          </p>
        </div>
      </div>

      <Card className="fw-panel">
        <h2>Pricing Configuration</h2>

        <div className="fw-form-grid mt-4">
          <Field label="Client" required>
            <Select
              value={settings.clientId}
              onChange={e =>
                changeSetting('clientId', e.target.value)
              }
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

          <Field label="Rate Type" required>
            <Select
              disabled={!settings.clientId}
              value={settings.rateType}
              onChange={e =>
                changeSetting('rateType', e.target.value)
              }
            >
              <option value="">Select rate type</option>
              <option value="publish">Publish Rates</option>
              <option value="custom">Custom Rates</option>
            </Select>
          </Field>

          <Field label="Rates" required>
            <Select
              disabled={!settings.rateType}
              value={settings.rateTableId}
              onChange={e =>
                changeSetting('rateTableId', e.target.value)
              }
            >
              <option value="">Select rate table</option>

              {options.map(t => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Pricing Strategy" required>
            <Select
              value={settings.strategy}
              onChange={e =>
                changeSetting('strategy', e.target.value)
              }
            >
              {Object.entries(strategies).map(([v, l]) => (
                <option key={v} value={v}>{l}</option>
              ))}
            </Select>
          </Field>
        </div>
      </Card>

      <Card>
        <div className="fw-card-header">
          <div className="fw-inline">
            <Layers size={22} />

            <div>
              <h2>Shipment Entries</h2>

              <p>{rows.length} shipments</p>
            </div>
          </div>

          <Button
            variant="outline"
            onClick={() => {
              R(old => [...old, newRow()])
              RES(null)
            }}
          >
            <Plus size={16} /> Add Shipment
          </Button>
        </div>

        <div className="fw-table-scroll">
          <table className="fw-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Origin</th>
                <th>Destination</th>
                <th>Weight (kg)</th>
                <th>Freight Charge</th>
                <th>Action</th>
              </tr>
            </thead>

            <tbody>
              {rows.map((row, index) => {
                const destinations =
                  config && row.origin
                    ? availableDestinations(config, row.origin)
                    : []

                const output = result?.results.find(
                  r => r.id === row.id
                )

                const failed =
                  output &&
                  Object.keys(output.errors).length > 0

                return (
                  <tr key={row.id}>
                    <td>{index + 1}</td>

                    <td>
                      <Select
                        disabled={!table}
                        value={row.origin}
                        onChange={e => updateRow(
                          row.id, 'origin', e.target.value
                        )}
                      >
                        <option value="">Select origin</option>

                        {origins.map(l => (
                          <option key={l.name} value={l.name}>
                            {l.name}
                          </option>
                        ))}
                      </Select>
                    </td>

                    <td>
                      <Select
                        disabled={!row.origin}
                        value={row.destination}
                        onChange={e => updateRow(
                          row.id, 'destination', e.target.value
                        )}
                      >
                        <option value="">Select destination</option>

                        {destinations.map(l => (
                          <option key={l.name} value={l.name}>
                            {l.name}
                          </option>
                        ))}
                      </Select>
                    </td>

                    <td>
                      <Input
                        type="number"
                        min="1"
                        step="1"
                        value={row.weight}
                        onChange={e => updateRow(
                          row.id, 'weight', e.target.value
                        )}
                      />
                    </td>

                    <td>
                      {failed ? (
                        <small className="error">
                          {Object.values(output.errors).join(' ')}
                        </small>
                      ) : output ? (
                        <strong>{money(output.total)}</strong>
                      ) : '—'}
                    </td>

                    <td>
                      <Button
                        variant="outline"
                        disabled={rows.length === 1}
                        onClick={() => {
                          R(old => old.filter(
                            r => r.id !== row.id
                          ))

                          RES(null)
                        }}
                      >
                        <Trash2 size={16} />
                      </Button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        <div className="fw-panel">
          <Button
            disabled={!table || !rows.length}
            onClick={() => RES(
              calculateBatch(
                workspace,
                settings,
                rows
              )
            )}
          >
            <Calculator size={17} />
            Calculate All Shipments
          </Button>
        </div>
      </Card>

      {result && (
        <div className="fw-stats">
          <Card className="fw-stat">
            <span>Successful Calculations</span>
            <strong>{result.successful}</strong>
          </Card>

          <Card className="fw-stat">
            <span>Failed Calculations</span>
            <strong>{result.failed}</strong>
          </Card>

          <Card className="fw-stat">
            <span>Combined Freight Charges</span>

            <strong>
              {result.total === null
                ? 'Resolve errors'
                : money(result.total)}
            </strong>
          </Card>
        </div>
      )}
    </>
  )
}
