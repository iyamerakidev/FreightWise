import React, { useState, useMemo } from 'react'

import {
  BookOpen,
  RefreshCw,
  Calculator,
  MapPin,
  Copy,
  Printer,
  ArrowRight,
  Info,
  LockKeyhole,
  CheckCircle2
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
  initialScenario,
  newScenario,
  narrative,
  money,
  strategies,
  lookup,
  availableOrigins,
  availableDestinations
} from '../lib/pricing.js'

import CalculatorRouteMap from './CalculatorRouteMap.jsx'

const empty = {
  strategy: '',
  origin: '',
  destination: '',
  weight: ''
}

export default function CalculatorPage({ data, notify }) {

  // ==========================================
  // STATE
  // ==========================================

  const [form, F] = useState(empty)
  const [attempt, A] = useState(false)
  const [submitted, RS] = useState(false)

  const [scenario, S] = useState(
    () => initialScenario(data)
  )

  const [filter, FL] = useState('all')

  // ==========================================
  // CONFIGURED PRICING RATES
  // ==========================================

  const config = data[form.strategy]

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
    ? calculate(data, scenario)
    : { errors: { route: 'No configured routes' } }

  const checked = calculate(data, form)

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
    Number(result.weight) === Number(scenario.weight) &&
    result.total === guide.total
  )

  // ==========================================
  // GENERATE NEW SCENARIO
  // ==========================================

  const handleNewScenario = () => {
    S(newScenario(data, scenario, filter))
    RS(false)
    A(false)
  }

  const handleScenarioFilter = value => {
    FL(value)
    S(newScenario(data, scenario, value))
    RS(false)
    A(false)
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
  }

  const clear = () => {
    F({ ...empty })
    A(false)
    RS(false)
  }

  const submit = e => {
    e.preventDefault()

    A(true)

    const calculated = calculate(data, form)

    RS(
      !Object.keys(calculated.errors).length
    )
  }

  // ==========================================
  // COPY CALCULATION
  // ==========================================

  const copy = async () => {
    if (!result) return

    try {
      await navigator.clipboard.writeText(
        `${strategies[result.strategy]}\n` +
        `${result.origin} → ${result.destination}\n` +
        `Actual weight: ${result.weight} kg\n` +
        `Bracket: ${result.bracket.min}–${result.bracket.max} kg\n` +
        `Formula: ${result.formula}\n` +
        `Sample: ${result.sample}\n` +
        `Total: ${money(result.total)}`
      )

      notify('Calculation copied.')

    } catch {
      notify(
        'Clipboard is unavailable. You can select and copy the result manually.',
        true
      )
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

              <option value="all">
                All strategies
              </option>

              {Object.entries(strategies).map(
                ([value, label]) => (
                  <option
                    value={value}
                    key={value}
                  >
                    {label}
                  </option>
                )
              )}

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

                  <span>Actual Weight</span>

                  <strong>
                    {guide.weight.toLocaleString()} kg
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

      <div className="calculator-grid">


        {/* SHIPMENT DETAILS */}

        <Card>

          <div className="card-head">

            <h2>Shipment Details</h2>

            <p>
              Manually enter the shipment information.
              The guide does not fill these fields.
            </p>

          </div>


          <form
            className="px-5 pb-5 space-y-4"
            noValidate
            onSubmit={submit}
          >


            {/* Pricing Strategy */}

            <Field
              label="Pricing Strategy"
              required
              error={errors.strategy}
            >

              <Select
                aria-label="Pricing Strategy"
                value={form.strategy}
                onChange={e =>
                  change('strategy', e.target.value)
                }
                error={errors.strategy}
              >

                <option value="">
                  Select pricing strategy
                </option>

                {Object.entries(strategies).map(
                  ([value, label]) => (
                    <option
                      value={value}
                      key={value}
                    >
                      {label}
                    </option>
                  )
                )}

              </Select>

            </Field>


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


            {/* Actual Weight */}

            <Field
              label="Actual Weight (kg)"
              required
              error={errors.weight}
            >

              <Input
                aria-label="Actual weight in kilograms"
                type="number"
                min="1"
                step="1"
                placeholder="Enter actual weight"
                value={form.weight}
                onChange={e =>
                  change('weight', e.target.value)
                }
                error={errors.weight}
              />

            </Field>


            {/* ==================================
                CONFIGURED RATE PREVIEW
                ================================== */}

            {route && (

              <div className="route-preview">

                <div className="flex items-center gap-2 text-xs font-medium">

                  <MapPin size={15} />

                  {form.origin}

                  <ArrowRight size={14} />

                  {form.destination}

                </div>

                <p>{route.source}</p>


                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3">

                  {config.brackets.map((b, i) => (

                    <div
                      className={`mini-rate ${
                        Number(form.weight) >= b.min &&
                        Number(form.weight) <= b.max
                          ? 'selected'
                          : ''
                      }`}
                      key={i}
                    >

                      <small>
                        {b.min}–{b.max} kg
                      </small>

                      <strong>
                        {money(route.rates[i])}
                      </strong>

                      <small>
                        {form.strategy === 'minimum' &&
                        i === 0
                          ? 'Fixed'
                          : '/kg'}
                      </small>

                    </div>

                  ))}

                </div>

              </div>

            )}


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


        {/* ======================================
            CALCULATION RESULT
            ====================================== */}

        <Card className="result-card">

          <div className="card-head">

            <h2>Calculation Result</h2>

            <p>
              Freight computation breakdown.
            </p>

          </div>


          {result ? (

            <div className="px-5 pb-5">


              {/* Calculation Information */}

              <dl className="results">

                {[
                  [
                    'Route',
                    `${result.origin} → ${result.destination}`
                  ],
                  [
                    'Actual weight',
                    `${result.weight} kg`
                  ],
                  [
                    'Applicable bracket',
                    `${result.bracket.min}–${result.bracket.max} kg`
                  ],
                  [
                    'Applicable rate',
                    `${money(result.rate)}${
                      result.fixed
                        ? ' fixed'
                        : ' / kg'
                    }`
                  ],
                  [
                    'Rate source',
                    result.source
                  ],
                  [
                    'Formula',
                    result.formula
                  ],
                  [
                    'Sample',
                    result.sample
                  ]

                ].map(([key, value]) => (

                  <div key={key}>

                    <dt>{key}</dt>

                    <dd>{value}</dd>

                  </div>

                ))}

              </dl>


              {/* Total Freight Charge */}

              <div className="total-box">

                <span>
                  TOTAL FREIGHT CHARGE
                </span>

                <strong>
                  {money(result.total)}
                </strong>

                <small>
                  Exclusive of additional charges
                </small>

              </div>


              {/* Scenario Match Indicator */}

              {scenarioMatched && (

                <div
                  className="calculation-scenario-match"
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

                  Copy result

                </Button>


                <Button
                  type="button"
                  variant="outline"
                  onClick={() => window.print()}
                >

                  <Printer size={16} />

                  Print result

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
                click Calculate Shipping to view the
                formula, sample and total.

              </p>

            </div>

          )}

        </Card>

      </div>


      {/* ======================================
          SHIPPING ROUTE MAP
          ====================================== */}

      <div className="calculator-map-section">

        <CalculatorRouteMap
          key={`${form.origin}-${form.destination}`}
          origin={route ? form.origin : ''}
          destination={route ? form.destination : ''}
        />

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

          The calculator uses actual whole-number
          weight and the selected route's rate matrix.

          No additional fees or taxes are included.

        </p>

      </div>

    </>
  )
}