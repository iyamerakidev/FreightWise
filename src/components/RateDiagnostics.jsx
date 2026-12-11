
import React, {
  useEffect,
  useState,
  useMemo
} from 'react'

import {
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Search,
  Wand2,
  Eye,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Check,
  Layers
  ,WandSparkles
} from 'lucide-react'

import {
  Card,
  Button,
  Input,
  Select,
  Dialog,
  Field
} from './ui.jsx'

import {
  money
} from '../lib/pricing.js'

import {
  tableStatus,
  rateTypes
} from '../lib/workspace.js'

import {
  inspectRateTable,
  filterDiagnosticIssues,
  applySuggestedFix,
  previewAllFixes
} from '../lib/rateResolution.js'

const PAGE_SIZE = 5


const emptyAcknowledgments = {}

export default function RateDiagnostics({
  workspace,
  setWorkspace,
  notify,
  onReviewRate,
  onVisibleFindings
}) {
  // ========================================
  // STATE
  // ========================================

  const [filter, F] = useState('all')
  const [version, V] = useState('latest')
  const [severity, SEV] = useState('all')
  const [query, Q] = useState('')
  const [scanned, S] = useState(false)

  const [expanded, EX] = useState({})
  const [pages, PG] = useState({})

  const [confirmation, CONF] =
    useState(null)

  const [reason, REASON] =
    useState('')

  const [error, E] =
    useState('')

  const acknowledgments =
    workspace.diagnosticAcknowledgments || emptyAcknowledgments

  // ========================================
  // REPORTS
  // ========================================

  const filteredTables = useMemo(() => {
    return workspace.rateTables
      .filter(table =>
        filter === 'all' ||
        table.type === filter
      )
      .filter(table =>
        version !== 'live' ||
        Boolean(table.pricing)
      )
      .map(table => ({
        table,

        issues: inspectRateTable(
          table,
          version,
          workspace.rateTables
        )
      }))
  }, [
    workspace.rateTables,
    filter,
    version
  ])
  const reports = scanned ? filteredTables : []

  const allIssues = reports.flatMap(
    report => report.issues
  )

  const blockingErrors = allIssues.filter(
    issue => issue.level === 'error'
  )

  const warnings = allIssues.filter(
    issue =>
      issue.level === 'warning' &&
      !acknowledgments[issue.id]
  )

  const acknowledged = allIssues.filter(
    issue =>
      issue.level === 'warning' &&
      acknowledgments[issue.id]
  )

  const passed = reports.filter(
    report => report.issues.length === 0
  ).length

  const skipped = version === 'live'
    ? workspace.rateTables.filter(
        table =>
          (filter === 'all' ||
           table.type === filter) &&
          !table.pricing
      ).length
    : 0

  // ========================================
  // SEARCH AND FILTER
  // ========================================

  const visibleIssues = report => filterDiagnosticIssues(report, query, severity, acknowledgments, version)
  useEffect(() => {
    onVisibleFindings?.(filteredTables.flatMap(report =>
      filterDiagnosticIssues(report, query, severity, acknowledgments, version)
    ))
  }, [filteredTables, query, severity, acknowledgments, onVisibleFindings, version])

  const visibleReports = reports.filter(
    report =>
      visibleIssues(report).length > 0 ||
      (
        severity === 'all' &&
        !query.trim() &&
        report.issues.length === 0
      )
  )

  // ========================================
  // RUN DIAGNOSTICS
  // ========================================

  const runDiagnostics = () => {
    S(true)
    PG({})
    EX({})

    notify('Diagnostic scan completed.')
  }

  // ========================================
  // EXPAND AND PAGINATE GROUPS
  // ========================================

  const toggleGroup = key => {
    EX(old => ({
      ...old,
      [key]: !old[key]
    }))
  }

  const changePage = (key, value) => {
    PG(old => ({
      ...old,
      [key]: value
    }))
  }

  // ========================================
  // CONFIRMATION DIALOG
  // ========================================

  const closeConfirmation = () => {
    CONF(null)
    REASON('')
    E('')
  }

  // ========================================
  // SINGLE SUGGESTED FIX
  // ========================================

  const requestFix = (table, issue) => {
    if (version === 'live') {
      notify(
        'Select Latest Working Version before applying a correction.',
        true
      )

      return
    }

    E('')

    CONF({
      kind: 'fix',
      tableId: table.id,
      issue,
      title: 'Apply suggested correction?'
    })
  }

  // ========================================
  // ACKNOWLEDGE WARNING
  // ========================================

  const requestAcknowledge = issue => {
    if (issue.level !== 'warning') return

    REASON('')
    E('')

    CONF({
      kind: 'acknowledge',
      issue,
      title: 'Acknowledge pricing warning'
    })
  }

  const removeAcknowledgment = issue => {
    setWorkspace(old => {
      const next = {
        ...old.diagnosticAcknowledgments
      }

      delete next[issue.id]

      return {
        ...old,

        diagnosticAcknowledgments:
          next
      }
    })

    notify('Warning reopened for review.')
  }

  // ========================================
  // BULK CORRECTION PREVIEW
  // ========================================

  const requestBulkFix = table => {
    if (version === 'live') {
      notify(
        'Switch to Latest Working Version to prepare draft corrections.',
        true
      )

      return
    }

    try {
      const preview = previewAllFixes(
        table,
        acknowledgments
      )

      if (!preview.changes.length) {
        notify(
          'No unresolved price-drop warnings require correction.'
        )

        return
      }

      E('')

      CONF({
        kind: 'bulk',

        title:
          'Review proposed rate corrections',

        tableId: table.id,

        tableName: table.name,

        preview
      })

    } catch (err) {
      notify(err.message, true)
    }
  }

  // ========================================
  // CONFIRM ACTION
  // ========================================

  const confirmAction = () => {
    if (!confirmation) return

    try {
      const action = confirmation

      // Acknowledge intentional pricing.

      if (action.kind === 'acknowledge') {
        if (!reason.trim()) {
          throw new Error(
            'Please provide a reason for acknowledging this warning.'
          )
        }

        setWorkspace(old => ({
          ...old,

          diagnosticAcknowledgments: {
            ...old.diagnosticAcknowledgments,

            [action.issue.id]: {
              reason: reason.trim(),

              acknowledgedAt:
                new Date().toISOString()
            }
          }
        }))

        closeConfirmation()

        notify(
          'Warning acknowledged. Pricing remains unchanged.'
        )

        return
      }

      const table = workspace.rateTables.find(
        item => item.id === action.tableId
      )

      if (!table) {
        throw new Error(
          'Rate table is no longer available.'
        )
      }

      // Apply a single suggested correction.

      if (action.kind === 'fix') {
        const updated = applySuggestedFix(
          table,
          action.issue
        )

        setWorkspace(old => ({
          ...old,

          rateTables: old.rateTables.map(item =>
            item.id === table.id
              ? updated
              : item
          )
        }))

        closeConfirmation()

        notify(
          'Suggested correction applied to draft. Published rates remain unchanged.'
        )

        return
      }

      // Apply the previewed bulk corrections.

      if (action.kind === 'bulk') {
        const currentFingerprint =
          JSON.stringify(
            table.draftPricing || table.pricing
          )

        if (
          currentFingerprint !==
          action.preview.sourceFingerprint
        ) {
          throw new Error(
            'Pricing has changed. Generate a new correction preview.'
          )
        }

        setWorkspace(old => ({
          ...old,

          rateTables: old.rateTables.map(item =>
            item.id === table.id
              ? {
                  ...item,

                  draftPricing:
                    action.preview.pricing,

                  updatedAt:
                    new Date().toISOString()
                }
              : item
          )
        }))

        closeConfirmation()

        notify(
          `${action.preview.changes.length} rate correction(s) applied to draft.`
        )
      }

    } catch (err) {
      E(err.message)
      notify(err.message, true)
    }
  }

  // ========================================
  // RESET FILTERS
  // ========================================

  const resetFilters = () => {
    Q('')
    F('all')
    V('latest')
    SEV('all')
    PG({})
    EX({})
    S(false)
  }

  // ========================================
  // REVIEW RATE
  // ========================================

  const reviewRate = table => {
    if (typeof onReviewRate !== 'function') {
      notify(
        `Open ${rateTypes[table.type]} and manage ${table.name}.`
      )

      return
    }

    onReviewRate(table.type, table.id)
  }

  // ========================================
  // WARNING CARD
  // ========================================

  const renderIssue = (table, issue) => {
    const reviewed =
      acknowledgments[issue.id]

    return (
      <div
        key={issue.id}
        className={`diagnostic-issue ${
          reviewed ? 'acknowledged' : ''
        }`}
      >
        <div className="diagnostic-issue-header">
          <div className="fw-inline">
            {issue.level === 'error' ? (
              <XCircle
                size={19}
                className="fw-danger"
              />
            ) : reviewed ? (
              <CheckCircle2
                size={19}
                className="fw-success"
              />
            ) : (
              <AlertTriangle
                size={19}
                className="fw-warning"
              />
            )}

            <strong>
              {issue.fixable
                ? `${issue.origin} → ${issue.destination}`
                : 'Configuration Issue'}
            </strong>
          </div>

          <span
            className={`fw-status ${
              reviewed
                ? 'active'
                : issue.level === 'error'
                  ? 'inactive'
                  : 'draft'
            }`}
          >
            {reviewed
              ? 'Acknowledged'
              : issue.level}
          </span>
        </div>

        {issue.fixable ? (
          <>
            <p className="fw-muted mt-2">
              {issue.strategyLabel}
              {' · '}
              {issue.mode === 'zones'
                ? 'Nationwide Zone Default'
                : 'Specific Route'}
            </p>

            <p className="diagnostic-description">
              A heavier shipment produces a lower
              freight charge at the next quantity
              bracket.
            </p>

            <div className="diagnostic-comparison">
              <div className="diagnostic-value">
                <span>
                  {issue.previousWeight} {issue.unit || 'kg'} charge
                </span>

                <strong>
                  {money(issue.previousCharge)}
                </strong>
              </div>

              <div className="diagnostic-value">
                <span>
                  {issue.nextWeight} {issue.unit || 'kg'} charge
                </span>

                <strong>
                  {money(issue.nextCharge)}
                </strong>
              </div>

              <div className="diagnostic-value">
                <span>Price Drop</span>

                <strong className="fw-warning">
                  {money(issue.difference)}
                </strong>
              </div>
            </div>

            {!reviewed && (
              <div className="diagnostic-suggestion">
                <div>
                  <span>Current Rate</span>

                  <strong>
                    {money(issue.currentRate)}/{issue.unit || 'kg'}
                  </strong>
                </div>

                <ChevronRight size={20} />

                <div>
                  <span>Suggested Rate</span>

                  <strong className="fw-success">
                    {money(issue.suggestedRate)}/{issue.unit || 'kg'}
                  </strong>
                </div>
              </div>
            )}
          </>
        ) : (
          <p className="diagnostic-description">
            {issue.message}
          </p>
        )}

        {reviewed && (
          <div className="fw-notice mt-3">
            <CheckCircle2
              size={17}
              className="fw-success"
            />

            <div>
              <strong>
                Reviewed as intentional pricing
              </strong>

              <p>{reviewed.reason}</p>
            </div>
          </div>
        )}

        <div className="fw-actions mt-4">
          {issue.fixable && !reviewed && (
            <Button
              type="button"

              disabled={version === 'live'}

              title={
                version === 'live'
                  ? 'Switch to Latest Working Version'
                  : 'Apply correction to draft'
              }

              onClick={() =>
                requestFix(table, issue)
              }
            >
              <Wand2 size={15} />

              Apply Suggested Fix
            </Button>
          )}

          {issue.level === 'warning' &&
           !reviewed && (
            <Button
              type="button"
              variant="outline"

              onClick={() =>
                requestAcknowledge(issue)
              }
            >
              <Check size={15} />

              Acknowledge
            </Button>
          )}

          {reviewed && (
            <Button
              type="button"
              variant="outline"

              onClick={() =>
                removeAcknowledgment(issue)
              }
            >
              <RotateCcw size={15} />

              Reopen Warning
            </Button>
          )}

          <Button
            type="button"
            variant="outline"

            onClick={() =>
              reviewRate(table)
            }
          >
            <Eye size={15} />

            Review Rate
          </Button>
        </div>
      </div>
    )
  }

  // ========================================
  // MAIN INTERFACE
  // ========================================

  return (
    <>
      {/* HEADER */}

      <div className="page-heading">
        <div>
          <div className="eyebrow">
            PRICING QUALITY ASSURANCE
          </div>

          <h1>Rate Diagnostic Center</h1>

          <p>
            Detect, review and resolve
            pricing inconsistencies.
          </p>
        </div>

        <Button
          type="button"
          onClick={runDiagnostics}
        >
          <ShieldCheck size={17} />

          Run Diagnostics
        </Button>
      </div>

      {/* FILTERS */}

      <Card className="fw-panel">
        <div className="fw-form-grid">
          <Field label="Rate Table Type">
            <Select
              value={filter}

              onChange={event => {
                F(event.target.value)
                S(false)
                PG({})
              }}
            >
              <option value="all">
                All Rate Tables
              </option>

              <option value="publish">
                Publish Rates
              </option>

              <option value="custom">
                Custom Rates
              </option>
            </Select>
          </Field>

          <Field label="Pricing Version">
            <Select
              value={version}

              onChange={event => {
                V(event.target.value)
                S(false)
                PG({})
              }}
            >
              <option value="latest">
                Latest Working Version
              </option>

              <option value="live">
                Published Version Only
              </option>
            </Select>
          </Field>

          <Field label="Issue Severity">
            <Select
              value={severity}

              onChange={event => {
                SEV(event.target.value)
                PG({})
              }}
            >
              <option value="all">
                All Issues
              </option>

              <option value="warning">
                Unresolved Warnings
              </option>

              <option value="error">
                Blocking Errors
              </option>

              <option value="acknowledged">
                Acknowledged Warnings
              </option>
            </Select>
          </Field>

          <Field label="Search">
            <Input
              placeholder="Search routes, rate tables, or charge codes..."

              value={query}

              onChange={event => {
                Q(event.target.value)
                PG({})
              }}
            />
          </Field>
        </div>

        <div className="fw-actions mt-4">
          <Button type="button" variant="outline" onClick={()=>{if((filter!=='all'||version!=='latest'||severity!=='all'||query)&&!window.confirm('Replace diagnostic filters with a demo selection?'))return;const table=workspace.rateTables.find(t=>tableStatus(t)!=='draft')||workspace.rateTables[0];F(table?.type||'all');V('latest');SEV('all');Q(table?.draftClassification?.chargeCode || table?.chargeCode || table?.code || '');S(false);PG({})}}><WandSparkles size={15}/> Auto-Fill Demo</Button>
          <Button
            type="button"
            variant="outline"
            onClick={resetFilters}
          >
            <RotateCcw size={15} />

            Reset Filters
          </Button>
        </div>
      </Card>

      {!scanned ? (
        <Card className="fw-panel">
          <div className="empty">
            <ShieldCheck size={38} />

            <h3>Ready to Scan</h3>

            <p>
              Run diagnostics to identify pricing
              configurations that require review.
            </p>

            <Button
              type="button"
              className="mt-4"
              onClick={runDiagnostics}
            >
              Run Diagnostics
            </Button>
          </div>
        </Card>
      ) : (
        <>
          {/* STATISTICS */}

          <div className="fw-stats">
            <Card className="fw-stat">
              <CheckCircle2
                size={23}
                className="fw-success"
              />

              <span>Tables Without Issues</span>

              <strong>{passed}</strong>
            </Card>

            <Card className="fw-stat">
              <AlertTriangle
                size={23}
                className="fw-warning"
              />

              <span>Unresolved Warnings</span>

              <strong>{warnings.length}</strong>
            </Card>

            <Card className="fw-stat">
              <XCircle
                size={23}
                className="fw-danger"
              />

              <span>Blocking Errors</span>

              <strong>
                {blockingErrors.length}
              </strong>
            </Card>

            <Card className="fw-stat">
              <CheckCircle2
                size={23}
                className="fw-success"
              />

              <span>Acknowledged Warnings</span>

              <strong>
                {acknowledged.length}
              </strong>
            </Card>
          </div>

          {/* INFORMATION */}

          <Card className="fw-panel">
            <div className="fw-inline">
              <ShieldCheck size={22} />

              <div>
                <h2>Diagnostic Summary</h2>

                <p>
                  {reports.length} rate table(s) scanned.
                  {' '}{allIssues.length} issue(s) detected.
                </p>
              </div>
            </div>

            <div className="fw-notice mt-4">
              <AlertTriangle size={17} />

              Warnings may represent intentional
              pricing agreements. Review suggested
              adjustments before applying them.

              All rate corrections are saved as
              drafts only.
            </div>

            {version === 'live' && (
              <div className="fw-notice mt-3">
                Published pricing is read-only
                in this diagnostic view.

                Switch to Latest Working Version
                to apply draft corrections.

                {skipped > 0 &&
                  ` ${skipped} unpublished table(s) skipped.`}
              </div>
            )}
          </Card>

          {/* GROUPED REPORTS */}

          {visibleReports.map(report => {
            const { table } = report

            const issues =
              visibleIssues(report)

            const pending = report.issues.filter(
              issue =>
                issue.level === 'warning' &&
                !acknowledgments[issue.id]
            ).length

            const errors = report.issues.filter(
              issue => issue.level === 'error'
            ).length

            const fixable = report.issues.some(
              issue =>
                issue.fixable &&
                !acknowledgments[issue.id]
            )

            const groups = Object.entries(
              issues.reduce((result, issue) => {
                const category =
                  issue.category

                if (!result[category]) {
                  result[category] = []
                }

                result[category].push(issue)

                return result
              }, {})
            )

            return (
              <Card
                key={table.id}
                className="fw-panel"
              >
                <div className="fw-inline fw-between">
                  <div>
                    <h2>{table.name}</h2>

                    <p>
                      {table.code}
                      {' · '}
                      {rateTypes[table.type]}
                      {' · '}

                      {version === 'latest' &&
                       table.draftPricing
                        ? `Draft v${table.version + 1}`
                        : `Published v${table.version}`}
                    </p>
                  </div>

                  <span
                    className={`fw-status ${tableStatus(table)}`}
                  >
                    {tableStatus(table)}
                  </span>
                </div>

                <div className="diagnostic-table-summary">
                  <span>
                    {pending} unresolved warnings
                  </span>

                  <span>
                    {errors} blocking errors
                  </span>
                </div>

                <div className="fw-actions mt-4">
                  <Button
                    type="button"
                    variant="outline"

                    disabled={
                      !fixable ||
                      version === 'live'
                    }

                    onClick={() =>
                      requestBulkFix(table)
                    }
                  >
                    <Wand2 size={16} />

                    Preview All Fixes
                  </Button>

                  <Button
                    type="button"
                    variant="outline"

                    onClick={() =>
                      reviewRate(table)
                    }
                  >
                    <Eye size={16} />

                    Review Rate Table
                  </Button>
                </div>

                {!report.issues.length ? (
                  <div className="fw-notice fw-success mt-4">
                    <CheckCircle2 size={18} />

                    No pricing issues detected.
                  </div>
                ) : (
                  <div className="fw-stack mt-4">
                    {groups.map(
                      ([category, items]) => {
                        const key =
                          `${table.id}-${category}`

                        const totalPages = Math.max(
                          1,

                          Math.ceil(
                            items.length / PAGE_SIZE
                          )
                        )

                        const page = Math.min(
                          pages[key] || 0,
                          totalPages - 1
                        )

                        const paginated = items.slice(
                          page * PAGE_SIZE,

                          (page + 1) * PAGE_SIZE
                        )

                        return (
                          <div
                            className="diagnostic-group"
                            key={key}
                          >
                            <button
                              type="button"

                              className="diagnostic-group-header"

                              aria-expanded={
                                Boolean(expanded[key])
                              }

                              onClick={() =>
                                toggleGroup(key)
                              }
                            >
                              <Layers size={18} />

                              <div>
                                <strong>
                                  {category}
                                </strong>

                                <small>
                                  {items.length} issue(s)
                                </small>
                              </div>

                              <ChevronDown
                                size={18}

                                className={
                                  expanded[key]
                                    ? 'diagnostic-chevron open'
                                    : 'diagnostic-chevron'
                                }
                              />
                            </button>

                            {expanded[key] && (
                              <div className="diagnostic-group-body">
                                {paginated.map(issue =>
                                  renderIssue(
                                    table,
                                    issue
                                  )
                                )}

                                <div className="diagnostic-pagination">
                                  <span>
                                    Showing
                                    {' '}
                                    {page * PAGE_SIZE + 1}
                                    –
                                    {Math.min(
                                      (page + 1) * PAGE_SIZE,
                                      items.length
                                    )}
                                    {' '}of {items.length}
                                  </span>

                                  <div className="fw-actions">
                                    <Button
                                      type="button"
                                      variant="outline"
                                      aria-label="Previous page"

                                      disabled={page === 0}

                                      onClick={() =>
                                        changePage(
                                          key,
                                          page - 1
                                        )
                                      }
                                    >
                                      <ChevronLeft size={16} />
                                    </Button>

                                    <small>
                                      {page + 1} / {totalPages}
                                    </small>

                                    <Button
                                      type="button"
                                      variant="outline"
                                      aria-label="Next page"

                                      disabled={
                                        page >= totalPages - 1
                                      }

                                      onClick={() =>
                                        changePage(
                                          key,
                                          page + 1
                                        )
                                      }
                                    >
                                      <ChevronRight size={16} />
                                    </Button>
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        )
                      }
                    )}
                  </div>
                )}
              </Card>
            )
          })}

          {!visibleReports.length && (
            <Card className="fw-panel">
              <div className="empty">
                <Search size={32} />

                <h3>No matching diagnostic results</h3>

                <p>
                  Try changing your search
                  or severity filter.
                </p>
              </div>
            </Card>
          )}
        </>
      )}

      {/* ====================================
          CONFIRMATION DIALOG
          ==================================== */}

      <Dialog
        open={Boolean(confirmation)}

        onOpenChange={value => {
          if (!value) closeConfirmation()
        }}

        title={
          confirmation?.title || ''
        }

        description="Review the proposed action before proceeding."
      >
        {confirmation && (
          <div className="space-y-4">

            {/* SINGLE CORRECTION */}

            {confirmation.kind === 'fix' && (
              <>
                <div className="fw-notice">
                  <AlertTriangle size={18} />

                  This action changes the draft
                  pricing only. Published rates
                  remain unchanged.
                </div>

                <strong>
                  {confirmation.issue.origin}
                  {' → '}
                  {confirmation.issue.destination}
                </strong>

                <div className="diagnostic-comparison">
                  <div className="diagnostic-value">
                    <span>Current Rate</span>

                    <strong>
                      {money(
                        confirmation.issue.currentRate
                      )}/{confirmation.issue.unit || 'kg'}
                    </strong>
                  </div>

                  <div className="diagnostic-value">
                    <span>Suggested Rate</span>

                    <strong className="fw-success">
                      {money(
                        confirmation.issue.suggestedRate
                      )}/{confirmation.issue.unit || 'kg'}
                    </strong>
                  </div>
                </div>

                <p className="fw-muted">
                  Other quantity boundaries may require
                  additional review after applying
                  this correction.
                </p>
              </>
            )}

            {/* ACKNOWLEDGE WARNING */}

            {confirmation.kind === 'acknowledge' && (
              <>
                <p className="diagnostic-description">
                  {confirmation.issue.message}
                </p>

                <div className="fw-notice">
                  Acknowledging this warning does
                  not modify any shipping rates.

                  Only mark it as reviewed after
                  confirming the intended pricing
                  policy.
                </div>

                <Field
                  label="Reason for Acknowledgment"
                  required
                >
                  <textarea
                    className="diagnostic-textarea"

                    rows={4}

                    maxLength={500}

                    placeholder="e.g. Intentional volume-based pricing approved for this agreement."

                    value={reason}

                    onChange={event => {
                      REASON(event.target.value)
                      E('')
                    }}
                  />
                </Field>
              </>
            )}

            {/* BULK PREVIEW */}

            {confirmation.kind === 'bulk' && (
              <>
                <div className="fw-notice">
                  <Wand2 size={18} />

                  {confirmation.preview.changes.length}
                  {' '}proposed rate correction(s).

                  No changes have been saved yet.
                </div>

                <strong>
                  {confirmation.tableName}
                </strong>

                <div className="diagnostic-preview-list">
                  {confirmation.preview.changes.map(
                    (change, index) => (
                      <div
                        key={index}
                        className="diagnostic-preview-item"
                      >
                        <strong>
                          {change.route}
                        </strong>

                        <p className="fw-muted">
                          {change.strategy}
                          {' · '}
                          {change.mode}
                          {' · '}
                          {change.boundary}
                        </p>

                        <div className="fw-inline mt-2">
                          <span>
                            {money(change.previousRate)}
                          </span>

                          <ChevronRight size={16} />

                          <strong className="fw-success">
                            {money(change.proposedRate)}
                          </strong>

                          <small>/{change.unit || 'kg'}</small>
                        </div>
                      </div>
                    )
                  )}
                </div>

                <p className="fw-muted">
                  Acknowledged warnings are excluded
                  unless a correction changes the
                  relevant pricing values.

                  Review all proposed increases
                  before applying them.
                </p>
              </>
            )}

            {/* ERROR MESSAGE */}

            {error && (
              <div
                className="fw-notice fw-danger"
                role="alert"
              >
                <AlertTriangle size={17} />

                {error}
              </div>
            )}

            {/* CONFIRMATION BUTTONS */}

            <div className="dialog-actions">
              <Button
                type="button"
                variant="outline"

                onClick={closeConfirmation}
              >
                Cancel
              </Button>

              <Button
                type="button"

                onClick={confirmAction}
              >
                {confirmation.kind === 'acknowledge'
                  ? 'Confirm Acknowledgment'

                  : confirmation.kind === 'bulk'
                    ? 'Apply All to Draft'

                    : 'Apply Fix to Draft'}
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </>
  )
}
