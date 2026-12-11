import React, { useReducer, useId, useState } from 'react'
import { Boxes, Copy, Package, Plus, RotateCcw, Trash2, WandSparkles } from 'lucide-react'
import { Button, Card, Field, Input, Select } from './ui.jsx'
import { money, strategies } from '../lib/pricing.js'
import { uid } from '../lib/workspace.js'
import {
  cargoDimensions, cargoGroupErrors, cargoInput, cargoReducer, cargoUnits,
  containerUtilization, summarizeCargo
} from '../lib/cargo.js'
import './advanced-cargo.css'

const capacities = {
  standard20: { label: '20-ft Standard', volume: 33 },
  standard40: { label: '40-ft Standard', volume: 67 },
  highCube40: { label: '40-ft High Cube', volume: 76 }
}
const formatVolume = value => value === null ? '—' : `${value.toFixed(3)} CBM`
const emptyGroups = () => cargoReducer([], { type: 'add', id: uid() })

function CapacityEstimator({ volume }) {
  const [type, setType] = useState('standard20')
  const [custom, setCustom] = useState('')
  const capacity = type === 'custom' ? Number(custom) : capacities[type].volume
  const capacityValid = Number.isFinite(capacity) && capacity > 0
  const utilization = containerUtilization(volume, capacity)
  const filled = Math.min(utilization?.percentage ?? 0, 100)
  const over = utilization?.excess > 0
  const percentage = utilization ? `${utilization.percentage.toFixed(2)}%` : '—'
  const status = !capacityValid ? 'Enter capacity' : !utilization ? 'Awaiting cargo' : over ? 'Volume limit exceeded' : 'Within volume limit'
  const containerRibs = [28, 48, 68, 88, 108, 308, 328, 348, 368]

  return <section className="cargo-section">
    <h3>Container Capacity Estimator</h3>
    <div className="cargo-grid">
      <Field label="Container type">
        <Select value={type} onChange={event => setType(event.target.value)}>
          {Object.entries(capacities).map(([key, item]) => <option value={key} key={key}>
            {item.label} — illustrative {item.volume} CBM
          </option>)}
          <option value="custom">Custom Capacity</option>
        </Select>
      </Field>
      {type === 'custom' && <Field label="Custom capacity (CBM)" required
        error={!capacityValid ? 'Enter a capacity greater than zero.' : undefined}>
        <Input type="number" step="any" min="0" required value={custom} error={!capacityValid}
          onChange={event => setCustom(event.target.value)}/>
      </Field>}
    </div>
    <div className={`cargo-capacity${over ? ' cargo-over' : ''}`}>
      <svg viewBox="0 0 400 104" role="img" aria-label={`Container volume utilization ${percentage}`}>
        <rect className="cargo-wall" x="5" y="8" width="390" height="86" rx="4"/>
        <rect className="cargo-fill" x="9" y="12" width={382 * filled / 100} height="78"/>
        {containerRibs.map(x => <path className="cargo-rib" key={x} d={`M${x} 18v66 m4 -66v66`}/>)}
        <path className="cargo-rib" d="M385 12v76m-8-41h12M10 22h12m-12 58h12M378 22h12m-12 58h12"/>
        <text x="200" y="49" textAnchor="middle" className="cargo-svg-percent">{percentage}</text>
        <text x="200" y="68" textAnchor="middle" className="cargo-svg-label">VOLUME UTILIZATION</text>
      </svg>
      <div className="cargo-progress" role="progressbar" aria-label="Container volume utilization"
        aria-valuenow={utilization ? filled : undefined}
        aria-valuetext={utilization ? `${percentage} used. ${status}.` : status}>
        <span className="cargo-fill" style={{ width: `${filled}%` }}/>
      </div>
      <dl className="cargo-grid cargo-metrics">
        <div><dt>Total Container Capacity</dt><dd>{formatVolume(capacityValid ? capacity : null)}</dd></div>
        <div><dt>Occupied Volume</dt><dd>{formatVolume(volume)}</dd></div>
        <div><dt>Remaining Capacity</dt><dd>{formatVolume(utilization?.remaining ?? null)}</dd></div>
        <div><dt>Capacity Status</dt><dd className="cargo-status">{status}</dd></div>
        {over && <div><dt>Excess Volume</dt><dd>{formatVolume(utilization.excess)}</dd></div>}
      </dl>
    </div>
    <p className="cargo-muted">Estimated volume utilization only. Actual loading feasibility depends on cargo dimensions, stacking restrictions, payload limits, and carrier requirements.</p>
  </section>
}

export default function AdvancedCargoCalculator({ clientName, chargeCode, onUse, estimate }) {
  const [groups, dispatch] = useReducer(cargoReducer, null, emptyGroups)
  const [unit, setUnit] = useState('cm')
  const [touched, setTouched] = useState({})
  const [capacityVersion, setCapacityVersion] = useState(0)
  const unitGroup = useId()
  const { count, volume, volumes } = summarizeCargo(groups)
  const quote = volume === null ? null : estimate(volume)
  const validQuote = quote && !Object.keys(quote.errors).length
  const resetGroups = next => {
    dispatch({ type: 'replace', groups: next })
    setUnit('cm')
    setTouched({})
    setCapacityVersion(version => version + 1)
  }
  const fillDemo = () => resetGroups([
    { id: uid(), length: 100, width: 60, height: 50, quantity: '4' },
    { id: uid(), length: 80, width: 50, height: 40, quantity: '2' }
  ])

  return <Card className="advanced-cargo" aria-label="Advanced Cargo Calculator">
    <header className="cargo-heading">
      <div className="cargo-heading-copy">
        <span className="cargo-icon"><Boxes size={21} aria-hidden="true"/></span>
        <div><h2>Advanced Cargo Calculator</h2><p className="cargo-muted">Cargo volume estimation</p></div>
      </div>
      <div className="cargo-actions">
        <Button variant="outline" onClick={fillDemo}><WandSparkles size={16}/> Auto-Fill Demo</Button>
        <Button variant="outline" onClick={() => resetGroups(emptyGroups())}><RotateCcw size={16}/> Reset</Button>
      </div>
    </header>
    <fieldset className="cargo-units">
      <legend>Measurement unit</legend>
      <div className="tabs">
        {Object.entries(cargoUnits).map(([key, label]) => <label key={key} className="tab" data-state={unit === key ? 'active' : undefined}>
          <input type="radio" className="sr-only" name={unitGroup} value={key} checked={unit === key}
            onChange={() => setUnit(key)}/>
          {label}
        </label>)}
      </div>
    </fieldset>
    {groups.map((group, index) => {
      const number = index + 1
      const errors = cargoGroupErrors(group)
      return <section className="cargo-package" key={group.id} aria-label={`Package ${number}`}>
        <header className="cargo-heading">
          <h3><Package size={17} aria-hidden="true"/> Package {number}</h3>
          <div className="cargo-actions">
            <Button variant="ghost" className="icon-btn" aria-label={`Duplicate package ${number}`} title="Duplicate package"
              onClick={() => dispatch({ type: 'duplicate', source: group.id, id: uid() })}><Copy size={16}/></Button>
            <Button variant="ghost" className="icon-btn" aria-label={`Delete package ${number}`} title="Delete package"
              disabled={groups.length === 1} onClick={() => dispatch({ type: 'remove', id: group.id })}><Trash2 size={16}/></Button>
          </div>
        </header>
        <div className="cargo-grid">
          {[...cargoDimensions, 'quantity'].map(field => {
            const quantity = field === 'quantity'
            const label = field[0].toUpperCase() + field.slice(1) + (quantity ? '' : ` (${unit})`)
            const fieldKey = `${group.id}-${field}`
            const value = cargoInput(group, field, unit)
            const error = (value !== '' || touched[fieldKey]) ? errors[field] : undefined
            return <Field key={field} label={label} required error={error}>
              <Input type="number" required step={quantity ? '1' : 'any'} min={quantity ? '1' : '0'}
                value={value} error={error} onBlur={() => setTouched(old => ({ ...old, [fieldKey]: true }))}
                onChange={event => dispatch({ type: 'edit', id: group.id, field, unit, value: event.target.value })}/>
            </Field>
          })}
        </div>
        <p className="cargo-package-volume">Package Group Volume <strong>{formatVolume(volumes[index])}</strong></p>
      </section>
    })}
    <Button className="w-full" variant="outline" onClick={() => dispatch({ type: 'add', id: uid() })}>
      <Plus size={16}/> Add another package
    </Button>
    <dl className="cargo-grid cargo-summary" aria-live="polite">
      <div><dt>Total Packages</dt><dd>{count ?? '—'}</dd></div>
      <div><dt>Total Cargo Volume</dt><dd>{formatVolume(volume)}</dd></div>
    </dl>
    {volume === null && <p className="cargo-muted">Enter valid dimensions and a whole-number quantity for every package group to calculate the total.</p>}
    <CapacityEstimator key={capacityVersion} volume={volume}/>
    <section className="cargo-section">
      <h3>Freight Estimate</h3>
      <dl className="cargo-grid cargo-metrics">
        <div><dt>Selected client</dt><dd>{clientName || '—'}</dd></div>
        <div><dt>Selected charge code</dt><dd>{chargeCode || '—'}</dd></div>
        {validQuote && <>
          <div><dt>Applicable CBM bracket</dt><dd>{quote.bracket.min}–{quote.bracket.max} CBM</dd></div>
          <div><dt>Pricing option</dt><dd>{strategies[quote.strategy]}</dd></div>
          <div><dt>Calculated cargo volume</dt><dd>{formatVolume(volume)}</dd></div>
          <div><dt>{quote.fixed ? 'Fixed rate' : 'Rate per CBM'}</dt><dd>{money(quote.rate)}</dd></div>
          <div className="cargo-freight-total"><dt>Estimated shipping cost</dt><dd>{money(quote.total)}</dd></div>
        </>}
      </dl>
      {!validQuote && <p className="cargo-muted">{volume === null ? 'Complete the package groups to preview freight.' :
        quote ? Object.values(quote.errors).join(' ') : 'Select a valid route and eligible CBM rate to preview freight.'}</p>}
    </section>
    <Button className="w-full" disabled={volume === null} onClick={() => onUse(String(volume))}>Use Calculated CBM</Button>
  </Card>
}
