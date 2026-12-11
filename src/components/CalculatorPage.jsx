import React, { lazy, Suspense, useState, useMemo, useEffect } from 'react'

import {
  BookOpen,
  RefreshCw,
  Calculator,
  MapPin,
  Copy,
  Printer,
  Info,
  LockKeyhole,
  CheckCircle2,
  WandSparkles,
  ShieldCheck
} from 'lucide-react'

import {
  Button,
  Card,
  Field,
  Input,
  Select,
  LocationSelect
} from './ui.jsx'

import {
  calculate,
  newScenario,
  narrative,
  money,
  strategies,
  lookup,
  availableOrigins,
  availableDestinations
} from '../lib/pricing.js'

import AdvancedCargoCalculator from './AdvancedCargoCalculator.jsx'

const CalculatorRouteMap = lazy(() => import('./CalculatorRouteMap.jsx'))

const empty = {
  strategy: '',
  origin: '',
  destination: '',
  weight: '',
  cbm: ''
}

export default function CalculatorPage({ data, notify, onCalculated, onReset, initialShipment = null, pricingOption = '', freightMode, serviceMode, enableComparison = false, clientName, chargeCode }) {

  // ==========================================
  // STATE
  // ==========================================

  const defaultStrategy = Object.keys(strategies).find(key => strategies[key] === pricingOption) || ''
  const [form, F] = useState({ ...empty, strategy: defaultStrategy })
  const activeStrategy = defaultStrategy || form.strategy
  useEffect(() => {
    if (!initialShipment) return
    F({ ...empty, ...initialShipment, strategy: defaultStrategy || initialShipment.strategy || '' })
    A(false); RS(false)
  }, [initialShipment, defaultStrategy])
  const chargeBasis = data[activeStrategy]?.basis || 'KG'
  const quantityKey = chargeBasis === 'CBM' ? 'cbm' : 'weight'
  const quantityUnit = chargeBasis === 'CBM' ? 'CBM' : 'kg'
  const [attempt, A] = useState(false)
  const [submitted, RS] = useState(false)

  const [scenario, S] = useState(
    () => newScenario(data, null, defaultStrategy || 'all')
  )

  const [filter, FL] = useState(defaultStrategy || 'all')

  // ==========================================
  // CONFIGURED PRICING RATES
  // ==========================================

  const config = data[activeStrategy]

  const origins = useMemo(
    () => availableOrigins(config),
    [config]
  )

  const destinations = useMemo(
    () => availableDestinations(config, form.origin),
    [config, form.origin]
  )

  // ==========================================
  // CALCULATION
  // ==========================================

  const guide = scenario
    ? calculate(data, { ...scenario, strategy: defaultStrategy || scenario.strategy })
    : { errors: { route: 'No configured routes' } }

  const checked = calculate(data, { ...form, strategy: activeStrategy, chargeBasis })
  const alternateKey = chargeBasis === 'CBM' ? 'weight' : 'cbm'
  const alternateValue = Number(form[alternateKey])
  if (enableComparison && form[alternateKey] !== '' && (!Number.isFinite(alternateValue) || alternateValue <= 0 ||
      (alternateKey === 'weight' && !Number.isSafeInteger(alternateValue)))) {
    checked.errors[alternateKey] = alternateKey === 'weight' ? 'Enter a positive whole-number weight.' : 'Enter a positive CBM value.'
  }

  const errors = attempt
    ? checked.errors
    : {}

  const result =
    submitted && !Object.keys(checked.errors).length
      ? checked
      : null

  const route =
    form.strategy &&
    form.origin &&
    form.destination
      ? lookup(
          config,
          form.origin,
          form.destination
        )
      : null

  // ==========================================
  // SCENARIO ANSWER VALIDATION
  // ==========================================

  const scenarioMatched = Boolean(
    result &&
    scenario &&
    !Object.keys(guide.errors).length &&
    result.strategy === scenario.strategy &&
    result.origin === scenario.origin &&
    result.destination === scenario.destination &&
    Number(result.quantity) === Number(scenario[quantityKey]) &&
    result.total === guide.total
  )

  // ==========================================
  // GENERATE NEW SCENARIO
  // ==========================================

  const handleNewScenario = () => {
    S(newScenario(data, scenario, filter))
    RS(false)
    A(false)
    onReset?.()
  }

  const handleScenarioFilter = value => {
    FL(value)
    S(newScenario(data, scenario, value))
    RS(false)
    A(false)
    onReset?.()
  }

  // ==========================================
  // SHIPMENT FORM
  // ==========================================

  const change = (k, v) => {
    F(old => {
      const next = {
        ...old,
        [k]: v
      }

      // Reset locations when strategy changes.

      if (k === 'strategy') {
        next.origin = ''
        next.destination = ''
      }

      // Reset destination when origin changes.

      if (k === 'origin') {
        next.destination = ''
      }

      return next
    })

    RS(false)
    A(false)
    onReset?.()
  }

  const clear = () => {
    F({ ...empty, strategy: defaultStrategy })
    A(false)
    RS(false)
    onReset?.()
  }

  const submit = e => {
    e.preventDefault()

    A(true)

    const calculated = checked

    const isValid = !Object.keys(calculated.errors).length
    RS(isValid)
    if (isValid) {
      onCalculated?.({
        strategy: calculated.strategy,
        origin: calculated.origin,
        destination: calculated.destination,
        weight: chargeBasis === 'KG' ? calculated.quantity : form.weight,
        cbm: chargeBasis === 'CBM' ? calculated.quantity : form.cbm,
        quantity: calculated.quantity,
        chargeBasis
      })
    } else {
      onReset?.()
    }
  }

  // ==========================================
  // COPY CALCULATION
  // ==========================================

  const copy = async () => {
    if (!result) return

    const summary = [
      'FREIGHTWISE — SHIPPING ESTIMATE',
      `Origin: ${result.origin}`,
      `Destination: ${result.destination}`,
      `${chargeBasis === 'CBM' ? 'Cargo Volume' : 'Shipment Weight'}: ${result.quantity} ${quantityUnit}`,
      `Estimated Freight Charge: ${money(result.total)}`,
      'Exclusive of additional charges.'
    ].join('\n')

    try {
      await navigator.clipboard.writeText(summary)
      notify('Shipping summary copied successfully.')
    } catch {
      notify('Clipboard is unavailable. Please copy the summary manually.', true)
    }
  }

  return (
    <>

      {/* ======================================
          PAGE HEADER
          ====================================== */}

      <div className="page-heading">
        <div>

          <div className="eyebrow">
            FREIGHT ESTIMATION
          </div>

          <h1>Shipping Calculator</h1>

          <p>
            Calculate freight charges using your
            configured pricing rates.
          </p>

        </div>
      </div>


      {/* ======================================
          INTERACTIVE SCENARIO GUIDE
          ====================================== */}

      <Card className="guide">

        {/* Scenario Header */}

        <div className="guide-header">

          <div className="flex items-center gap-3">

            <div className="guide-icon">
              <BookOpen size={21} />
            </div>

            <div>

              <h2>Scenario Guide</h2>

              <p>
                Practice calculating freight charges
                using the given scenario.
              </p>

            </div>

          </div>


          {/* Scenario Controls */}

          <div className="scenario-actions">

            <Select
              aria-label="Scenario pricing strategy"
              value={filter}
              onChange={e =>
                handleScenarioFilter(e.target.value)
              }
            >

              {defaultStrategy ? <option value={defaultStrategy}>{strategies[defaultStrategy]}</option> : <><option value="all">All strategies</option>{Object.entries(strategies).map(([value,label])=><option key={value} value={value}>{label}</option>)}</>}

            </Select>

            <Button
              type="button"
              onClick={handleNewScenario}
            >

              <RefreshCw size={16} />

              New Scenario

            </Button>

          </div>

        </div>


        {/* Scenario Question */}

        {!Object.keys(guide.errors).length ? (

          <>

            <div className="guide-body">

              <div className="pill">
                {strategies[guide.strategy]}
              </div>

              <p className="scenario-question">
                {narrative(guide)}
              </p>


              {/* Shipment Information */}

              <div className="scenario-information">

                <div className="scenario-info-item">

                  <span>Origin</span>

                  <div className="scenario-location">

                    <MapPin size={15} />

                    <strong>
                      {guide.origin}
                    </strong>

                  </div>

                </div>


                <div className="scenario-info-item">

                  <span>Destination</span>

                  <div className="scenario-location">

                    <MapPin size={15} />

                    <strong>
                      {guide.destination}
                    </strong>

                  </div>

                </div>


                <div className="scenario-info-item">

                  <span>{guide.chargeBasis === 'CBM' ? 'Cargo Volume' : 'Actual Weight'}</span>

                  <strong>
                    {guide.quantity} {guide.chargeBasis === 'CBM' ? 'CBM' : 'kg'}
                  </strong>

                </div>

              </div>

            </div>


            {/* ==================================
                CONDITIONAL ANSWER REVEAL
                ================================== */}

            {scenarioMatched ? (

              <div
                className="scenario-answer-success"
                role="status"
              >

                <div className="scenario-success-content">

                  <div className="scenario-success-icon">
                    <CheckCircle2 size={24} />
                  </div>

                  <div>

                    <h3>Correct Calculation!</h3>

                    <p>
                      Your calculation matches the
                      given scenario.
                    </p>

                  </div>

                </div>


                <div className="scenario-correct-total">

                  <span>
                    CORRECT FREIGHT CHARGE
                  </span>

                  <strong>
                    {money(guide.total)}
                  </strong>

                </div>

              </div>

            ) : (

              <div className="scenario-answer-locked">

                <div className="scenario-lock-icon">
                  <LockKeyhole size={21} />
                </div>

                <div className="scenario-lock-content">

                  <h3>Answer Hidden</h3>

                  <p>
                    Complete the given scenario using
                    the Shipping Calculator to reveal
                    the correct freight charge.
                  </p>

                </div>

                <div className="scenario-hidden-total">

                  <span>EXPECTED TOTAL</span>

                  <strong>₱ ••••••</strong>

                </div>

              </div>

            )}

          </>

        ) : (

          <div className="p-5 text-sm">

            No valid scenario is available for the
            current pricing configuration.

            Select New Scenario or update your rates
            in Rate Management.

          </div>

        )}

      </Card>


      {/* ======================================
          SHIPPING CALCULATOR
          ====================================== */}

      <div className={chargeBasis === 'CBM' ? 'calculator-grid calculator-grid-cargo' : 'calculator-grid'}>


        {/* SHIPMENT DETAILS */}

        <Card>

          <div className="card-head">

            <h2>Shipment Details</h2>

            <p>
              Enter shipment information or load a fictional guide scenario.
            </p>

          </div>


          <form
            className="px-5 pb-5 space-y-4"
            noValidate
            onSubmit={submit}
          >


            {/* Pricing Strategy */}

            <Button type="button" variant="outline" disabled={!scenario?.origin} onClick={() => {
              if (Object.entries(form).some(([field, value]) => value && (field !== 'strategy' || value !== defaultStrategy)) && !window.confirm('Replace the current shipment inputs with the guide scenario?')) return
              F({ strategy: defaultStrategy || scenario.strategy, origin: scenario.origin, destination: scenario.destination, weight: scenario.weight || '', cbm: scenario.cbm || '' })
              A(false); RS(false); onReset?.()
            }}><WandSparkles size={16}/> Auto-Fill Demo</Button>

            {defaultStrategy ? <div className="fw-notice"><ShieldCheck size={17}/><span>{strategies[defaultStrategy]} · {chargeBasis}</span></div> : <Field label="Pricing Strategy" required error={errors.strategy}><Select aria-label="Pricing Strategy" value={form.strategy} onChange={e=>change('strategy',e.target.value)} error={errors.strategy}><option value="">Select pricing strategy</option>{Object.entries(strategies).map(([value,label])=><option value={value} key={value}>{label}</option>)}</Select></Field>}


            {/* Origin and Destination */}

            <div className="grid gap-4 sm:grid-cols-2">

              <Field
                label="Origin"
                required
                error={errors.origin}
              >

                <LocationSelect
                  options={origins}
                  disabled={
                    !form.strategy ||
                    !origins.length
                  }
                  label="Origin"
                  value={form.origin}
                  onChange={v =>
                    change('origin', v)
                  }
                  error={errors.origin}
                  placeholder="Select origin"
                />

              </Field>


              <Field
                label="Destination"
                required
                error={errors.destination}
              >

                <LocationSelect
                  options={destinations}
                  disabled={
                    !form.origin ||
                    !destinations.length
                  }
                  label="Destination"
                  value={form.destination}
                  onChange={v =>
                    change('destination', v)
                  }
                  error={errors.destination}
                  placeholder="Select destination"
                />

              </Field>

            </div>


            {/* Shipment Quantity */}

            <Field
              label={chargeBasis === 'CBM' ? 'Cargo Volume (CBM)' : 'Actual Weight (kg)'}
              required
              error={errors[quantityKey]}
            >

              <Input
                aria-label={chargeBasis === 'CBM' ? 'Cargo volume in cubic meters' : 'Actual weight in kilograms'}
                type="number"
                min={chargeBasis === 'CBM' ? '0' : '1'}
                step={chargeBasis === 'CBM' ? 'any' : '1'}
                placeholder={chargeBasis === 'CBM' ? 'Enter total CBM' : 'Enter actual weight'}
                value={form[quantityKey]}
                onChange={e =>
                  change(quantityKey, e.target.value)
                }
                error={errors[quantityKey]}
              />

            </Field>


            {/* ==================================
                ROUTE VALIDATIONS
                ================================== */}

            {form.strategy && !origins.length && (

              <p role="alert" className="error">

                No configured routes for this
                pricing strategy.

              </p>

            )}


            {form.origin && !destinations.length && (

              <p role="alert" className="error">

                No configured destinations for
                this origin.

              </p>

            )}


            {form.origin &&
             form.destination &&
             !route && (

              <p role="alert" className="error">

                No valid configured rate for
                this route.

              </p>

            )}


            {errors.route && route && (

              <p role="alert" className="error">

                {errors.route}

              </p>

            )}


            {enableComparison && <details open={errors[alternateKey] ? true : undefined}>
              <summary className="fw-muted">Add {alternateKey === 'cbm' ? 'cargo volume' : 'shipment weight'} to compare both charge bases</summary>
              <Field label={alternateKey === 'cbm' ? 'Additional Cargo Volume (CBM)' : 'Additional Weight (kg)'} error={errors[alternateKey]}>
                <Input type="number" min={alternateKey === 'cbm' ? '0' : '1'} step={alternateKey === 'cbm' ? 'any' : '1'}
                  value={form[alternateKey]} onChange={event => change(alternateKey, event.target.value)} error={errors[alternateKey]}/>
              </Field>
            </details>}
            {route && enableComparison && <p role="status" className="fw-muted">
              {freightMode && serviceMode ? `${freightMode} · ${serviceMode} is configured for this route.` : 'This legacy rate is configured for the selected route. Its freight service is unclassified.'}
            </p>}

            {/* Calculator Buttons */}

            <div className="flex gap-2 pt-1">

              <Button
                type="button"
                variant="outline"
                onClick={clear}
              >

                <RefreshCw size={15} />

                Clear

              </Button>


              <Button
                type="submit"
                disabled={!route}
                className="flex-1"
              >

                <Calculator size={17} />

                Calculate Shipping

              </Button>

            </div>

          </form>

        </Card>


        {chargeBasis === 'CBM' && <AdvancedCargoCalculator clientName={clientName} chargeCode={chargeCode}
          estimate={cbm => route ? calculate(data, { ...form, cbm, strategy: activeStrategy, chargeBasis }) : null}
          onUse={value => {
            change('cbm', value)
            notify('Calculated CBM transferred to shipment quantity.')
          }}/>}

        {/* ======================================
            CALCULATION RESULT
            ====================================== */}

        <Card className="result-card">

          <div className="card-head">

            <h2>Shipping Estimate</h2>

            <p>
              Review your estimated shipping charge.
            </p>

          </div>


          {result ? (

            <div className="px-5 pb-5">


              <dl className="results">
                <div><dt>Origin</dt><dd>{result.origin}</dd></div>
                <div><dt>Destination</dt><dd>{result.destination}</dd></div>
                <div><dt>{chargeBasis === 'CBM' ? 'Cargo Volume' : 'Shipment Weight'}</dt><dd>{result.quantity} {quantityUnit}</dd></div>
              </dl>

              {/* Total Freight Charge */}

              <div className="total-box">

                <span>
                  ESTIMATED FREIGHT CHARGE
                </span>

                <strong>
                  {money(result.total)}
                </strong>

                <small>
                  Exclusive of additional charges
                </small>

              </div>


              <details
                key={`${result.strategy}-${result.origin}-${result.destination}-${result.weight}-${result.total}`}
                className="calculation-details print:hidden"
              >
                <summary>
                  <Info size={15} />
                  View calculation details
                  <span className="calculation-chevron">▾</span>
                </summary>
                <div className="calculation-details-body">
                  <dl className="results">
                    {[
                      ['Pricing Strategy', strategies[result.strategy]],
                    ['Applicable Bracket', `${result.bracket.min}–${result.bracket.max} ${quantityUnit}`],
                    ['Applicable Rate', `${money(result.rate)}${result.fixed ? ' fixed' : ` / ${quantityUnit}`}`],
                      ['Rate Source', result.source],
                      ['Formula', result.formula],
                      ['Sample Computation', result.sample]
                    ].map(([label, value]) => (
                      <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
                    ))}
                  </dl>
                </div>
              </details>

              {/* Scenario Match Indicator */}

              {scenarioMatched && (

                <div
                  className="calculation-scenario-match print:hidden"
                  role="status"
                >

                  <CheckCircle2 size={18} />

                  <div>

                    <strong>
                      Scenario completed successfully
                    </strong>

                    <p>
                      The correct answer has been
                      revealed in the Scenario Guide.
                    </p>

                  </div>

                </div>

              )}


              {/* Result Actions */}

              <div className="flex flex-wrap gap-2 mt-4 print:hidden">

                <Button
                  type="button"
                  variant="outline"
                  onClick={copy}
                >

                  <Copy size={16} />

                  Copy Summary

                </Button>


                <Button
                  type="button"
                  variant="outline"
                  onClick={() => window.print()}
                >

                  <Printer size={16} />

                  Print Summary

                </Button>

              </div>

            </div>

          ) : (

            <div className="empty">

              <div className="empty-icon">
                <Calculator size={30} />
              </div>

              <h3>Awaiting calculation</h3>

              <p>

                Complete the shipment details and
                click Calculate Shipping to view your
                estimated freight charge.

              </p>

            </div>

          )}

        </Card>

      </div>


      {/* ======================================
          SHIPPING ROUTE MAP
          ====================================== */}

      <div className="calculator-map-section">

        <Suspense fallback={<p role="status" className="fw-notice">Loading route map…</p>}>
        <CalculatorRouteMap
          key={`${form.origin}-${form.destination}`}
          freightMode={freightMode}
          origin={route ? form.origin : ''}
          destination={route ? form.destination : ''}
        />
        </Suspense>

      </div>


      {/* ======================================
          DISCLAIMER
          ====================================== */}

      <div className="notice">

        <Info
          size={18}
          className="shrink-0"
        />

        <p>

          Rates are fictional demonstration values.

          No additional fees or taxes are included.

        </p>

      </div>

    </>
  )
}
