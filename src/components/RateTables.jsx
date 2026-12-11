
import React, { useEffect, useRef, useState } from 'react'

import {
  Plus,
  ArrowLeft,
  Globe,
  Building2,
  Pencil,
  Copy,
  FlaskConical,
  ShieldCheck,
  Upload,
  AlertTriangle,
  Search,
  CalendarDays,
  CheckCircle2,
  FileEdit,
  Layers,
  XCircle,
  Wand2,
  Eye,
  ChevronDown,
  RotateCcw,
  Check,
  WandSparkles
} from 'lucide-react'

import {
  Button,
  Card,
  Field,
  Input,
  Select,
  Dialog
} from './ui.jsx'

import Rates from './Rates.jsx'
import CalculatorPage from './CalculatorPage.jsx'

import {
  clone,
  today,
  createRateTable,
  tableStatus,
  publishDraft,
  freightModes,
  serviceModes,
  chargeBases,
  pricingOptions,
  buildChargeCode,
  chargeCodeError,
  classificationError,
  demoRateFields
} from '../lib/workspace.js'

import {
  money
} from '../lib/pricing.js'
import { defaultsForBasis, pricingForBasis } from '../lib/pricing.js'

import {
  inspectRateTable,
  applySuggestedFix,
  previewAllFixes
} from '../lib/rateResolution.js'

// ==========================================
// INITIAL FORM
// ==========================================

const empty = {
  name: '',
  clientId: '',
  sourceId: '',
  effectiveDate: '',
  expiryDate: '',
  freightMode: 'AIR', serviceMode: 'Door to Door', chargeBasis: 'KG', pricingOption: 'Fixed Bracket Pricing', identifier: 'STANDARD', chargeCode: 'AIR_D2D_STANDARD'
}

// ==========================================
// MAIN COMPONENT
// ==========================================

const classificationFields = [
  ['freightMode', 'Freight Mode', freightModes],
  ['serviceMode', 'Service Mode', serviceModes],
  ['chargeBasis', 'Charge Basis', chargeBases],
  ['pricingOption', 'Pricing Option', pricingOptions]
]

function ClassificationFields({ values, onChange, locked = false, lockedService = false, codeError = '' }) {
  return <div className="grid gap-3 sm:grid-cols-2">
    {classificationFields.map(([field, label, options]) => (
      <Field key={field} label={label} required>
        <Select value={values[field] || ''} disabled={lockedService && ['freightMode', 'serviceMode'].includes(field)}
          onChange={event => onChange(field, event.target.value)}>
          <option value="">Select {label.toLowerCase()}</option>
          {options.map(option => <option key={option} value={option}>{option === 'KG' ? 'Kilo (KG)' : option}</option>)}
        </Select>
      </Field>
    ))}
    <Field label="Charge Code Identifier" required>
      <Input value={values.identifier || ''} readOnly={locked}
        onChange={event => onChange('identifier', event.target.value)} placeholder="STANDARD"/>
    </Field>
    <Field label="Charge Code Preview" required error={codeError}>
      <Input value={values.chargeCode || ''} readOnly error={codeError} aria-label="Generated charge code"/>
    </Field>
  </div>
}

function DraftClassification({ table, workspace, onSave, notify }) {
  const original = table.draftClassification || table
  const [values, setValues] = useState(() => ({
    ...Object.fromEntries(classificationFields.map(([field]) => [field, original[field] || ''])),
    identifier: original.chargeCode?.split('_').slice(2).join('_') || '',
    chargeCode: original.chargeCode || ''
  }))
  const locked = Boolean(table.pricing && table.chargeCode)
  const lockedService = locked && buildChargeCode(values) === table.chargeCode &&
    table.freightMode === values.freightMode && table.serviceMode === values.serviceMode
  const error = classificationError(workspace, values, table.id)
  const basis = table.draftPricing.minimum?.basis || 'KG'
  const change = (field, value) => {
    setValues(previous => {
      const next = { ...previous, [field]: value }
      if (!locked) next.chargeCode = buildChargeCode(next)
      return next
    })
  }

  return <Card className="fw-panel">
    <div className="fw-actions fw-between mb-3">
      <h2>Draft Charge Code Configuration</h2>
      <Button variant="outline" onClick={() => {
        if (Object.values(values).some(Boolean) && !window.confirm('Replace the editable draft classifications with demo values?')) return
        const freightMode = values.freightMode || 'AIR'
        const serviceMode = values.serviceMode || 'Door to Door'
        const demo = demoRateFields(workspace, freightMode, serviceMode, table.type)
        setValues({
          freightMode, serviceMode, chargeBasis: basis,
          pricingOption: values.pricingOption || pricingOptions[0],
          identifier: locked ? values.identifier : demo.identifier,
          chargeCode: locked ? values.chargeCode : demo.chargeCode
        })
      }}><WandSparkles size={16}/> Auto-Fill Demo</Button>
    </div>
    {locked && <p className="fw-muted mb-3">
      {table.type === 'custom' ? 'The saved custom rate’s charge code is locked.' : 'The published charge code is locked.'}{' '}
      Draft freight and service modes must match it.
    </p>}
    <ClassificationFields values={values} onChange={change} locked={locked} lockedService={lockedService} codeError={values.chargeCode ? error : ''}/>
    <Button className="mt-3" disabled={Boolean(error)} onClick={() => {
      if (values.chargeBasis !== basis && !window.confirm('Changing the charge basis will replace both draft pricing schedules with defaults. Continue?')) return
      const { identifier, ...draftClassification } = values
      onSave(old => ({
        ...old,
        draftClassification,
        draftPricing: values.chargeBasis === basis ? old.draftPricing : defaultsForBasis(values.chargeBasis),
        updatedAt: new Date().toISOString()
      }))
      notify('Draft classifications saved.')
    }}>Save Draft Classifications</Button>
  </Card>
}

export default function RateTables({
  type,
  workspace,
  setWorkspace,
  notify,
  initialTableId = '',
  copilotSuggestion,
  consumeSuggestion
}) {
  const saving = useRef(false)
  const confirming = useRef(null)
  const [classificationFilters, setClassificationFilters] = useState({})
  const [draft, F] =
    useState(null)

  const [selectedId, S] =
    useState(initialTableId)

  const [mode, M] =
    useState('editor')

  const [query, Q] =
    useState('')

  const [error, E] =
    useState('')

  const [statusFilter, SF] =
    useState('all')

  const [clientFilter, CF] =
    useState('all')

  const [confirmation, CONF] =
    useState(null)

  const [reason, REASON] =
    useState('')

  const [showIssues, SI] =
    useState(false)

  const [issueLimit, IL] =
    useState(5)

  const isPublish =
    type === 'publish'
  const blockingErrorsMessage = isPublish
    ? 'Resolve all blocking errors before publishing.'
    : 'Resolve all blocking errors before saving the custom rate.'

  useEffect(() => {
    if (copilotSuggestion?.type !== 'rate' || copilotSuggestion.data.rateType !== type) return
    const { questions, valid, rateType, ...classification } = copilotSuggestion.data
    saving.current = false
    F({
      ...empty, ...classification, effectiveDate: today(),
      name: `Copilot ${classification.freightMode} ${classification.serviceMode} ${classification.identifier}`.slice(0, 100)
    })
    S('')
    E('')
    M('editor')
    consumeSuggestion(null)
  }, [consumeSuggestion, copilotSuggestion, type])

  const title = isPublish
    ? 'Publish Rates'
    : 'Custom Rates'

  const acknowledgments =
    workspace.diagnosticAcknowledgments || {}

  // ========================================
  // CLIENTS AND RATE TABLES
  // ========================================

  const activeClients =
    workspace.clients.filter(
      client =>
        client.status === 'active'
    )

  const publishedTables =
    workspace.rateTables.filter(
      table =>
        table.type === 'publish' &&
        tableStatus(table) === 'active'
    )

  const allTables =
    workspace.rateTables.filter(
      table => table.type === type
    )

  const selected =
    allTables.find(
      table => table.id === selectedId
    )

  const workingClassification = selected?.draftClassification || selected
  const getClientName = clientId =>
    workspace.clients.find(
      client => client.id === clientId
    )?.name || 'Unknown client'

  const getStatus = table => {
    const status = tableStatus(table)

    if (
      status === 'active' &&
      table.type === 'custom' &&
      !activeClients.some(
        client => client.id === table.clientId
      )
    ) {
      return 'client inactive'
    }

    return status
  }

  const tables = allTables.filter(table => {
    const searchable = [
      table.code,
      table.chargeCode,
      table.draftClassification?.chargeCode,
      table.name,

      isPublish
        ? 'All clients'
        : getClientName(table.clientId)
    ]
      .join(' ')
      .toLowerCase()

    const matchesQuery =
      searchable.includes(
        query.trim().toLowerCase()
      )

    const matchesStatus =
      statusFilter === 'all' ||
      getStatus(table) === statusFilter

    const matchesClient =
      isPublish ||
      clientFilter === 'all' ||
      table.clientId === clientFilter

    return (
      matchesQuery &&
      matchesStatus &&
      matchesClient &&
      Object.entries(classificationFilters).every(([field, value]) =>
        !value || (table.draftClassification || table)[field] === value
      )
    )
  })

  // ========================================
  // CURRENT DIAGNOSTIC RESULTS
  // ========================================

  const issues = selected
    ? inspectRateTable(
        selected,
        'latest',
        workspace.rateTables
      )
    : []

  const errors = issues.filter(
    issue => issue.level === 'error'
  )

  const warnings = issues.filter(
    issue =>
      issue.level === 'warning' &&
      !acknowledgments[issue.id]
  )

  const reviewed = issues.filter(
    issue =>
      issue.level === 'warning' &&
      acknowledgments[issue.id]
  )

  // ========================================
  // UPDATE TABLE
  // ========================================

  const updateTable = (
    id,
    updater
  ) => {
    setWorkspace(old => ({
      ...old,

      rateTables:
        old.rateTables.map(table =>
          table.id === id
            ? updater(table)
            : table
        )
    }))
  }

  // ========================================
  // MODAL CONTROLS
  // ========================================

  const openCreate = () => {
    saving.current = false
    E('')

    F({
      ...empty,
      effectiveDate: today()
    })
  }

  const closeCreate = () => {
    F(null)
    E('')
  }

  const changeField = (
    key,
    value
  ) => {
    F(old => {
      const next = { ...old, [key]: value }
      if (['freightMode', 'serviceMode', 'identifier'].includes(key)) next.chargeCode = buildChargeCode(next)
      return next
    })

    E('')
  }

  const closeConfirmation = () => {
    CONF(null)
    REASON('')
    E('')
  }

  // ========================================
  // CREATE RATE TABLE
  // ========================================

  const save = event => {
    event.preventDefault()
    if (!draft || saving.current) return
    saving.current = true

    try {

      if (!draft.name.trim()) {
        throw new Error(
          'Rate table name is required.'
        )
      }

      if (
        draft.name.trim().length < 3
      ) {
        throw new Error(
          'Rate table name must contain at least 3 characters.'
        )
      }

      if (
        !isPublish &&
        !activeClients.some(
          client =>
            client.id === draft.clientId
        )
      ) {
        throw new Error(
          'Please select an active client.'
        )
      }

      if (!draft.effectiveDate) {
        throw new Error(
          'Effective date is required.'
        )
      }
      const duplicateError = chargeCodeError(workspace, draft.chargeCode)
      if (duplicateError) throw new Error(duplicateError)

      if (
        draft.expiryDate &&
        draft.expiryDate <
          draft.effectiveDate
      ) {
        throw new Error(
          'Expiration date cannot precede the effective date.'
        )
      }

      const source =
        publishedTables.find(
          table =>
            table.id === draft.sourceId
        )

      if (
        draft.sourceId &&
        !source
      ) {
        throw new Error(
          'The selected source table is no longer available.'
        )
      }

      const table = createRateTable(
        workspace,
        {
          ...draft,

          name:
            draft.name.trim(),

          type,

          clientId:
            isPublish
              ? null
              : draft.clientId,

          pricing:
            source
              ? pricingForBasis(source.pricing, draft.chargeBasis)
              : undefined
        }
      )

      setWorkspace(old => ({
        ...old,

        rateTables: [
          ...old.rateTables,
          table
        ]
      }))

      closeCreate()

      S(table.id)
      M('editor')
      SI(false)
      IL(5)

      notify(
        'Draft rate table created successfully.'
      )

    } catch (err) {
      saving.current = false
      E(err.message)

      notify(
        err.message,
        true
      )
    }
  }

  // ========================================
  // OPEN TABLE
  // ========================================

  const openTable = table => {
    S(table.id)
    M('editor')
    SI(false)
    IL(5)
    E('')
  }

  // ========================================
  // CREATE WORKING DRAFT
  // ========================================

  const startDraft = table => {
    if (!table.draftPricing) {
      if (!table.pricing) {
        notify(
          'No pricing configuration is available.',
          true
        )

        return
      }

      updateTable(
        table.id,
        old => ({
          ...old,

          draftPricing:
            clone(old.pricing),

          updatedAt:
            new Date().toISOString()
        })
      )
    }

    S(table.id)
    M('editor')

    notify(
      'Working draft is ready.'
    )
  }

  // ========================================
  // REQUEST PUBLISH
  // ========================================

  const requestPublish = () => {
    if (!selected?.draftPricing) {
      notify(
        'No working draft is available.',
        true
      )

      return
    }

    const invalidClassification = classificationError(workspace, workingClassification, selected.id)
    if (invalidClassification) {
      notify(invalidClassification, true)
      M('editor')
      return
    }

    if (errors.length) {
      notify(
        blockingErrorsMessage,
        true
      )

      M('diagnostics')

      return
    }

    E('')

    CONF({
      kind: 'publish',

      tableId: selected.id,

      title: isPublish ? 'Publish rate changes?' : selected.pricing ? 'Save changes to the custom rate?' : 'Save custom rate?',

      message:
        isPublish
          ? warnings.length
            ? `This draft has ${warnings.length} unresolved warning(s). Confirm that you have reviewed these warnings before publishing.`
            : 'The working draft will become the new published pricing configuration.'
          : [
              'Are you sure you want to save these changes? The Shipping Calculator will use the saved custom rate for the assigned client during the rate’s validity period.',
              warnings.length ? `Review the ${warnings.length} unresolved warning(s) before confirming.` : ''
            ].filter(Boolean).join(' ')
    })
  }

  // ========================================
  // REQUEST DISCARD
  // ========================================

  const requestDiscard = () => {
    if (!selected?.draftPricing) return

    E('')

    CONF({
      kind: 'discard',

      tableId: selected.id,

      title: 'Discard working draft?',

      message:
        selected.pricing
          ? isPublish
            ? 'All unpublished changes will be removed. Your existing published rates will remain unchanged.'
            : 'This removes the working draft and keeps the saved custom rate available under its current eligibility rules.'
          : isPublish ? 'This unpublished rate table will be removed.' : 'This custom rate draft will be removed.'
    })
  }

  // ========================================
  // ACTIVATE / DEACTIVATE
  // ========================================

  const requestStatus = table => {
    const status =
      table.status === 'inactive'
        ? 'active'
        : 'inactive'

    if (
      status === 'active' &&
      table.type === 'custom' &&
      !activeClients.some(
        client =>
          client.id === table.clientId
      )
    ) {
      notify(
        'Activate the assigned client first.',
        true
      )

      return
    }

    E('')

    CONF({
      kind: 'status',

      tableId: table.id,

      status,

      title:
        status === 'active'
          ? 'Activate rate table?'
          : 'Deactivate rate table?',

      message:
        status === 'active'
          ? isPublish
            ? `"${table.name}" will be enabled for eligible clients within its validity period.`
            : `"${table.name}" will be available to the assigned client within its validity period.`
          : `"${table.name}" will no longer be available for new shipping calculations.`
    })
  }

  // ========================================
  // SUGGESTED CORRECTION
  // ========================================

  const requestFix = issue => {
    E('')

    CONF({
      kind: 'fix',

      tableId: selected.id,

      issue,

      title:
        'Apply suggested correction?',

      message:
        isPublish
          ? 'This correction will be applied to the working draft only. Published rates remain unchanged.'
          : 'This correction updates the working draft only. Use Save Changes or Save Custom Rate to apply it to the Shipping Calculator.'
    })
  }

  // ========================================
  // PREVIEW ALL FIXES
  // ========================================

  const requestBulkFix = () => {
    try {
      const preview = previewAllFixes(
        selected,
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

        tableId: selected.id,

        title:
          'Review suggested rate corrections',

        preview,

        message:
          'Review the proposed increases before applying them to your draft.'
      })

    } catch (err) {
      notify(
        err.message,
        true
      )
    }
  }

  // ========================================
  // ACKNOWLEDGE WARNING
  // ========================================

  const requestAcknowledge = issue => {
    REASON('')
    E('')

    CONF({
      kind: 'acknowledge',

      tableId: selected.id,

      issue,

      title:
        'Acknowledge pricing warning',

      message:
        'Confirm that this pricing behavior is intentional. This action will not modify any shipping rates.'
    })
  }

  const reopenWarning = issue => {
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

    notify(
      'Warning reopened for review.'
    )
  }

  // ========================================
  // CONFIRM ACTIONS
  // ========================================

  const confirmAction = () => {
    if (!confirmation || confirming.current === confirmation) return
    confirming.current = confirmation

    try {
      const action = confirmation

      const table =
        workspace.rateTables.find(
          item =>
            item.id === action.tableId
        )

      if (!table) {
        throw new Error(
          'Rate table is no longer available.'
        )
      }

      // PUBLISH

      if (action.kind === 'publish') {
        const published = publishDraft(
          table,
          workspace
        )

        updateTable(
          table.id,
          () => published
        )

        M('editor')

        notify(
          isPublish ? 'Rate table published successfully.' : 'Custom rate changes saved successfully.'
        )
      }

      // DISCARD DRAFT

      else if (
        action.kind === 'discard'
      ) {
        if (!table.pricing) {
          setWorkspace(old => ({
            ...old,

            rateTables:
              old.rateTables.filter(
                item =>
                  item.id !== table.id
              )
          }))

          S('')
          M('editor')

          notify(
            isPublish ? 'Unpublished rate table removed.' : 'Custom rate draft removed.'
          )

        } else {
          updateTable(
            table.id,
            old => ({
              ...old,

              draftPricing: null,
              draftClassification: null,

              updatedAt:
                new Date().toISOString()
            })
          )

          M('editor')

          notify(
            isPublish ? 'Draft discarded. Published rates remain unchanged.' : 'Draft discarded. The saved custom rate was kept.'
          )
        }
      }

      // STATUS CHANGE

      else if (
        action.kind === 'status'
      ) {
        if (
          action.status === 'active' &&
          table.type === 'custom' &&
          !workspace.clients.some(
            client =>
              client.id === table.clientId &&
              client.status === 'active'
          )
        ) {
          throw new Error(
            'The assigned client is inactive.'
          )
        }

        updateTable(
          table.id,
          old => ({
            ...old,

            status: action.status,

            updatedAt:
              new Date().toISOString()
          })
        )

        notify(
          action.status === 'active'
            ? 'Rate table activated.'
            : 'Rate table deactivated.'
        )
      }

      // SINGLE FIX

      else if (
        action.kind === 'fix'
      ) {
        const updated =
          applySuggestedFix(
            table,
            action.issue
          )

        updateTable(
          table.id,
          () => updated
        )

        M('diagnostics')

        notify(
          'Suggested correction applied to draft.'
        )
      }

      // BULK FIXES

      else if (
        action.kind === 'bulk'
      ) {
        const currentFingerprint =
          JSON.stringify(
            table.draftPricing ||
            table.pricing
          )

        if (
          currentFingerprint !==
          action.preview.sourceFingerprint
        ) {
          throw new Error(
            'Pricing has changed. Generate a new correction preview.'
          )
        }

        updateTable(
          table.id,
          old => ({
            ...old,

            draftPricing:
              clone(action.preview.pricing),

            updatedAt:
              new Date().toISOString()
          })
        )

        M('diagnostics')

        notify(
          `${action.preview.changes.length} correction(s) applied to draft.`
        )
      }

      // ACKNOWLEDGE

      else if (
        action.kind === 'acknowledge'
      ) {
        if (!reason.trim()) {
          throw new Error(
            'Reason for acknowledgment is required.'
          )
        }

        const currentIssue =
          inspectRateTable(
            table,
            'latest',
            workspace.rateTables
          ).find(
            issue =>
              issue.id === action.issue.id &&
              issue.level === 'warning'
          )

        if (!currentIssue) {
          throw new Error(
            'This warning is no longer available.'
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

        notify(
          'Warning acknowledged. Rates remain unchanged.'
        )
      }

      closeConfirmation()

    } catch (err) {
      confirming.current = null
      const message = isPublish ? err.message : {
        'The published charge code cannot be changed.': 'The saved custom rate’s charge code cannot be changed.',
        'Resolve all diagnostic errors before publishing.': 'Resolve all diagnostic errors before saving the custom rate.'
      }[err.message] ?? err.message
      E(message)

      notify(
        message,
        true
      )
    }
  }

  // ========================================
  // CLEAR FILTERS
  // ========================================

  const clearFilters = () => {
    Q('')
    SF('all')
    CF('all')
    setClassificationFilters({})
  }

  // ========================================
  // CONFIRMATION MODAL
  // ========================================

  const confirmationDialog = (
    <Dialog
      open={Boolean(confirmation)}

      onOpenChange={value => {
        if (!value) {
          closeConfirmation()
        }
      }}

      title={
        confirmation?.title || ''
      }

      description="Review and confirm your action."
    >
      {confirmation && (
        <div className="space-y-4">
          <div className="fw-notice">
            <AlertTriangle size={18} />

            {confirmation.message}
          </div>

          {/* SINGLE CORRECTION PREVIEW */}

          {confirmation.kind === 'fix' && (
            <>
              <strong>
                {confirmation.issue.origin}
                {' → '}
                {confirmation.issue.destination}
              </strong>

              <p className="fw-muted">
                {confirmation.issue.strategyLabel}
                {' · '}
                {confirmation.issue.previousWeight}
                {'–'}
                {confirmation.issue.nextWeight}
                {` ${confirmation.issue.unit || 'kg'}`}
              </p>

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
                Other quantity brackets may require
                additional review after this correction.
              </p>
            </>
          )}

          {/* BULK CORRECTION PREVIEW */}

          {confirmation.kind === 'bulk' && (
            <>
              <div className="fw-summary">
                <span>Proposed Corrections</span>

                <strong>
                  {confirmation.preview.changes.length}
                </strong>
              </div>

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
                        {change.boundary}
                      </p>

                      <div className="fw-inline mt-2">
                        <span>
                          {money(change.previousRate)}
                        </span>

                        <span>→</span>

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
                {isPublish
                  ? 'Published pricing will remain unchanged until the revised draft is published.'
                  : 'The fixes stay in the working draft until you save the custom rate for the Shipping Calculator.'}
              </p>
            </>
          )}

          {/* ACKNOWLEDGMENT REASON */}

          {confirmation.kind === 'acknowledge' && (
            <Field
              label="Reason for Acknowledgment"
              required
            >
              <textarea
                className="diagnostic-textarea"
                rows={4}
                maxLength={500}

                placeholder="Explain why this pricing behavior is intentional."

                value={reason}

                onChange={event => {
                  REASON(event.target.value)
                  E('')
                }}
              />
            </Field>
          )}

          {/* VALIDATION ERROR */}

          {error && (
            <div
              className="fw-notice fw-danger"
              role="alert"
            >
              <XCircle size={17} />

              {error}
            </div>
          )}

          {/* CONFIRM BUTTONS */}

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
              {confirmation.kind === 'publish'
                ? (isPublish ? 'Confirm Publish' : 'Confirm Changes')

                : confirmation.kind === 'discard'
                  ? 'Discard Draft'

                  : confirmation.kind === 'status'
                    ? (
                        confirmation.status === 'active'
                          ? 'Activate'
                          : 'Deactivate'
                      )

                    : confirmation.kind === 'bulk'
                      ? 'Apply All to Draft'

                      : confirmation.kind === 'fix'
                        ? 'Apply Fix to Draft'

                        : 'Confirm Acknowledgment'}
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  )

  // ========================================
  // RATE SANDBOX / DETAILS PAGE
  // ========================================

  if (selected) {
    const status =
      getStatus(selected)

    const visibleIssues = [
      ...errors,
      ...warnings,
      ...reviewed
    ]

    return (
      <>
        {/* HEADER */}

        <div className="page-heading">
          <div>
            <Button
              type="button"
              variant="ghost"

              onClick={() => {
                S('')
                M('editor')
                SI(false)
                IL(5)
              }}
            >
              <ArrowLeft size={16} />

              Back to {title}
            </Button>

            <div className="eyebrow mt-3">
              {selected.code} · RATE SANDBOX
            </div>

            <h1>{selected.name}</h1>

            <p>
              {isPublish
                ? 'Configure, validate and test pricing before publishing.'
                : 'Configure and test your working draft, then save the custom rate for the assigned client.'}
            </p>
          </div>

          <span
            className={`fw-status ${
              status === 'client inactive'
                ? 'inactive'
                : status
            }`}
          >
            {status}
          </span>
        </div>

        {/* RATE TABLE INFORMATION */}

        <Card className="fw-panel">
          <div className="fw-form-grid">
            <div>
              <span className="fw-muted">
                Rate Type
              </span>

              <div className="font-medium mt-1">
                {title}
              </div>
            </div>

            <div>
              <span className="fw-muted">
                Applicable Client
              </span>

              <div className="font-medium mt-1">
                {isPublish
                  ? 'All clients'
                  : getClientName(
                      selected.clientId
                    )}
              </div>
            </div>

            <div>
              <span className="fw-muted">
                Effective Date
              </span>

              <div className="font-medium mt-1">
                {selected.effectiveDate || '—'}
              </div>
            </div>

            <div>
              <span className="fw-muted">
                Expiration Date
              </span>

              <div className="font-medium mt-1">
                {selected.expiryDate ||
                  'No expiration'}
              </div>
            </div>
          </div>
        </Card>

        {/* STATISTICS */}

        <div className="fw-stats">
          <Card className="fw-stat">
            <Globe size={22} />

            <span>Live Version</span>

            <strong>
              {selected.pricing
                ? `v${selected.version}`
                : isPublish ? 'Not published' : 'Draft only'}
            </strong>
          </Card>

          <Card className="fw-stat">
            <FlaskConical size={22} />

            <span>Working Version</span>

            <strong>
              {selected.draftPricing
                ? `v${selected.version + 1} Draft`
                : 'No draft'}
            </strong>
          </Card>

          <Card className="fw-stat">
            <XCircle
              size={22}
              className={
                errors.length
                  ? 'fw-danger'
                  : 'fw-success'
              }
            />

            <span>Blocking Errors</span>

            <strong>{errors.length}</strong>
          </Card>

          <Card className="fw-stat">
            <AlertTriangle
              size={22}
              className="fw-warning"
            />

            <span>Unresolved Warnings</span>

            <strong>{warnings.length}</strong>
          </Card>

          <Card className="fw-stat">
            <CheckCircle2
              size={22}
              className="fw-success"
            />

            <span>Acknowledged Warnings</span>

            <strong>{reviewed.length}</strong>
          </Card>
        </div>

        {/* SANDBOX CONTROL PANEL */}

        <Card className="fw-panel">
          <div className="fw-inline fw-between">
            <div className="fw-inline">
              <FlaskConical size={24} />

              <div>
                <h2>Rate Sandbox</h2>

                <p>
                  Safely configure rates without
                  affecting live calculations.
                </p>
              </div>
            </div>

            <div className="fw-actions">
              {!selected.draftPricing ? (
                <Button
                  type="button"

                  onClick={() =>
                    startDraft(selected)
                  }
                >
                  <Pencil size={16} />

                  Create Draft
                </Button>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={requestDiscard}
                  >
                    Discard Draft
                  </Button>

                  <Button
                    type="button"

                    disabled={
                      errors.length > 0
                    }

                    onClick={requestPublish}
                    title={isPublish ? undefined : errors.length
                      ? blockingErrorsMessage
                      : 'Save this draft for use in shipping calculations for the assigned client.'}
                  >
                    <Upload size={16} />

                    {isPublish ? 'Publish Changes' : selected.pricing ? 'Save Changes' : 'Save Custom Rate'}
                  </Button>
                </>
              )}
            </div>
          </div>

          <div className="fw-notice mt-4">
            <ShieldCheck size={17} />

            {!isPublish
              ? selected.draftPricing
                ? selected.pricing
                  ? 'The Shipping Calculator uses the saved custom rate until you select Save Changes and confirm.'
                  : 'This is a working draft. Select Save Custom Rate and confirm to make it available to the assigned client.'
                : 'Create a working draft to test changes while the Shipping Calculator continues to use the saved custom rate.'
              : selected.draftPricing
              ? (
                  selected.pricing
                    ? 'You are editing an independent draft. Published rates remain unchanged.'
                    : 'This draft will not appear in the Shipping Calculator until published.'
                )
              : 'Create a draft to safely modify your existing published rates.'}
          </div>

          {/* SANDBOX TABS */}

          <div className="fw-actions mt-4">
            {selected.draftPricing && (
              <>
                <Button
                  type="button"

                  variant={
                    mode === 'editor'
                      ? 'default'
                      : 'outline'
                  }

                  onClick={() =>
                    M('editor')
                  }
                >
                  <Pencil size={16} />

                  Rate Editor
                </Button>

                <Button
                  type="button"

                  variant={
                    mode === 'test'
                      ? 'default'
                      : 'outline'
                  }

                  onClick={() =>
                    M('test')
                  }
                >
                  <FlaskConical size={16} />

                  Test Draft
                </Button>
              </>
            )}

            <Button
              type="button"

              variant={
                mode === 'diagnostics'
                  ? 'default'
                  : 'outline'
              }

              onClick={() => {
                M('diagnostics')
                SI(false)
                IL(5)
              }}
            >
              <ShieldCheck size={16} />

              Diagnostics
            </Button>
          </div>
        </Card>

        {/* DRAFT EDITOR */}

        {selected.draftPricing &&
         mode === 'editor' && (
          <>
          <DraftClassification key={selected.id} table={selected} workspace={workspace} notify={notify}
            onSave={updater => updateTable(selected.id, updater)}/>
          <Rates
            customRateDraft={!isPublish}
            key={`${selected.id}-editor-${workingClassification.chargeBasis || 'legacy'}`}

            data={selected.draftPricing}

            setData={updater =>
              updateTable(
                selected.id,

                old => ({
                  ...old,

                  draftPricing:
                    typeof updater === 'function'
                      ? updater(old.draftPricing)
                      : updater,

                  updatedAt:
                    new Date().toISOString()
                })
              )
            }

            notify={notify}
            basis={selected.draftPricing.minimum?.basis || 'KG'}
          />
          </>
        )}

        {/* TEST DRAFT CALCULATOR */}

        {selected.draftPricing &&
         mode === 'test' && (
          <>
            <div className="fw-notice mb-4">
              <FlaskConical size={18} />

              {isPublish
                ? 'Sandbox calculations are for testing purposes only. Published pricing remains unchanged.'
                : 'The sandbox uses the working draft. The Shipping Calculator uses saved custom rates.'}
            </div>

            <CalculatorPage
              key={`${selected.id}-test`}

              data={selected.draftPricing}

              notify={notify}
              pricingOption={workingClassification.pricingOption}
              freightMode={workingClassification.freightMode}
            />
          </>
        )}

        {/* ==================================
            SMART RATE DIAGNOSTICS
            ================================== */}

        {mode === 'diagnostics' && (
          <Card className="fw-panel">
            <div className="fw-inline fw-between">
              <div className="fw-inline">
                <ShieldCheck size={24} />

                <div>
                  <h2>Rate Diagnostic Report</h2>

                  <p>
                    Review and resolve pricing
                    configuration issues.
                  </p>
                </div>
              </div>

              <Button
                type="button"
                variant="outline"

                disabled={
                  !warnings.some(
                    issue => issue.fixable
                  )
                }

                onClick={requestBulkFix}
              >
                <Wand2 size={16} />

                Preview All Fixes
              </Button>
            </div>

            {/* SUMMARY */}

            <div className="fw-notice mt-4">
              <AlertTriangle size={17} />

              Warnings may represent intentional
              pricing behavior. Suggested corrections
              increase affected rates and are applied
              to a draft only.
            </div>

            <div className="fw-stats mt-4">
              <div className="fw-summary">
                <span>Blocking Errors</span>

                <strong
                  className={
                    errors.length
                      ? 'fw-danger'
                      : 'fw-success'
                  }
                >
                  {errors.length}
                </strong>
              </div>

              <div className="fw-summary">
                <span>Unresolved Warnings</span>

                <strong
                  className={
                    warnings.length
                      ? 'fw-warning'
                      : 'fw-success'
                  }
                >
                  {warnings.length}
                </strong>
              </div>

              <div className="fw-summary">
                <span>Acknowledged</span>

                <strong className="fw-success">
                  {reviewed.length}
                </strong>
              </div>
            </div>

            {/* NO ISSUES */}

            {!issues.length ? (
              <div className="fw-notice fw-success">
                <CheckCircle2 size={19} />

                No pricing issues detected.
              </div>
            ) : (
              <div className="diagnostic-group">
                <button
                  type="button"
                  className="diagnostic-group-header"

                  aria-expanded={showIssues}

                  onClick={() =>
                    SI(old => !old)
                  }
                >
                  <Layers size={19} />

                  <div>
                    <strong>
                      Pricing Issues
                    </strong>

                    <small>
                      {issues.length} detected issue(s)
                    </small>
                  </div>

                  <ChevronDown
                    size={18}

                    className={
                      showIssues
                        ? 'diagnostic-chevron open'
                        : 'diagnostic-chevron'
                    }
                  />
                </button>

                {showIssues && (
                  <div className="diagnostic-group-body">
                    {visibleIssues
                      .slice(0, issueLimit)
                      .map(issue => {
                        const acknowledgment =
                          acknowledgments[issue.id]

                        return (
                          <div
                            key={issue.id}

                            className={`diagnostic-issue ${
                              acknowledgment
                                ? 'acknowledged'
                                : ''
                            }`}
                          >
                            <div className="diagnostic-issue-header">
                              <div className="fw-inline">
                                {issue.level === 'error'
                                  ? (
                                      <XCircle
                                        size={19}
                                        className="fw-danger"
                                      />
                                    )

                                  : acknowledgment
                                    ? (
                                        <CheckCircle2
                                          size={19}
                                          className="fw-success"
                                        />
                                      )

                                    : (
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
                                  acknowledgment
                                    ? 'active'
                                    : issue.level === 'error'
                                      ? 'inactive'
                                      : 'draft'
                                }`}
                              >
                                {acknowledgment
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
                                    ? 'Zone Default'
                                    : 'Specific Route'}
                                </p>

                                <p className="diagnostic-description">
                                  The freight charge decreases
                                  when the shipment quantity
                                  increases to the next bracket.
                                </p>

                                <div className="diagnostic-comparison">
                                  <div className="diagnostic-value">
                                    <span>
                                      {issue.previousWeight}
                                      {` ${issue.unit || 'kg'} charge`}
                                    </span>

                                    <strong>
                                      {money(
                                        issue.previousCharge
                                      )}
                                    </strong>
                                  </div>

                                  <div className="diagnostic-value">
                                    <span>
                                      {issue.nextWeight}
                                      {` ${issue.unit || 'kg'} charge`}
                                    </span>

                                    <strong>
                                      {money(
                                        issue.nextCharge
                                      )}
                                    </strong>
                                  </div>

                                  <div className="diagnostic-value">
                                    <span>Price Drop</span>

                                    <strong className="fw-warning">
                                      {money(issue.difference)}
                                    </strong>
                                  </div>
                                </div>

                                {!acknowledgment && (
                                  <div className="diagnostic-suggestion">
                                    <div>
                                      <span>
                                        Current Rate
                                      </span>

                                      <strong>
                                        {money(
                                          issue.currentRate
                                        )}/{issue.unit || 'kg'}
                                      </strong>
                                    </div>

                                    <span>→</span>

                                    <div>
                                      <span>
                                        Suggested Rate
                                      </span>

                                      <strong className="fw-success">
                                        {money(
                                          issue.suggestedRate
                                        )}/{issue.unit || 'kg'}
                                      </strong>
                                    </div>
                                  </div>
                                )}
                              </>
                            ) : (
                              <p className="diagnostic-description">
                                {isPublish ? issue.message : issue.message.replace(
                                  'before publishing changes.',
                                  'before saving changes to the custom rate.'
                                )}
                              </p>
                            )}

                            {acknowledgment && (
                              <div className="fw-notice mt-3">
                                <CheckCircle2
                                  size={16}
                                  className="fw-success"
                                />

                                <div>
                                  <strong>
                                    Reviewed as intentional
                                  </strong>

                                  <p>
                                    {acknowledgment.reason}
                                  </p>
                                </div>
                              </div>
                            )}

                            <div className="fw-actions mt-4">
                              {issue.fixable &&
                               !acknowledgment && (
                                <Button
                                  type="button"

                                  onClick={() =>
                                    requestFix(issue)
                                  }
                                >
                                  <Wand2 size={15} />

                                  Apply Suggested Fix
                                </Button>
                              )}

                              {issue.level === 'warning' &&
                               !acknowledgment && (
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

                              {acknowledgment && (
                                <Button
                                  type="button"
                                  variant="outline"

                                  onClick={() =>
                                    reopenWarning(issue)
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
                                  startDraft(selected)
                                }
                              >
                                <Pencil size={15} />

                                Edit Rates
                              </Button>
                            </div>
                          </div>
                        )
                      })}

                    {issueLimit < issues.length && (
                      <Button
                        type="button"
                        variant="outline"

                        onClick={() =>
                          IL(old => old + 5)
                        }
                      >
                        Show More Issues

                        <ChevronDown size={16} />
                      </Button>
                    )}

                    <p className="fw-muted text-center">
                      Showing
                      {' '}
                      {Math.min(
                        issueLimit,
                        issues.length
                      )}
                      {' '}of {issues.length} issues
                    </p>
                  </div>
                )}
              </div>
            )}

            {errors.length > 0 && (
              <div className="fw-notice fw-danger mt-4">
                <XCircle size={18} />

                {blockingErrorsMessage}
              </div>
            )}
          </Card>
        )}

        {/* PUBLISHED CONFIGURATION */}

        {!selected.draftPricing &&
         mode !== 'diagnostics' && (
          <Card className="fw-panel">
            <div className="fw-inline">
              <CheckCircle2
                size={24}
                className="fw-success"
              />

              <div>
                <h2>{isPublish ? 'Published Rate Configuration' : 'Saved Custom Rate Configuration'}</h2>

                <p>
                  {status === 'active'
                    ? (isPublish
                        ? 'This pricing version is available for eligible clients.'
                        : 'This pricing version is available to the assigned client in the Shipping Calculator.')
                    : 'This pricing version is currently unavailable for normal calculations.'}
                </p>
              </div>
            </div>

            <div className="fw-stats mt-4">
              <div className="fw-summary">
                <span>Minimum Fixed Routes</span>

                <strong>
                  {(
                    selected.pricing?.minimum?.routes ||
                    selected.pricing?.minimum?.rows ||
                    []
                  ).length}
                </strong>
              </div>

              <div className="fw-summary">
                <span>Fixed Bracket Routes</span>

                <strong>
                  {(
                    selected.pricing?.fixed?.routes ||
                    selected.pricing?.fixed?.rows ||
                    []
                  ).length}
                </strong>
              </div>

              <div className="fw-summary">
                <span>Minimum Fixed Brackets</span>

                <strong>
                  {selected.pricing?.minimum?.brackets?.length || 0}
                </strong>
              </div>

              <div className="fw-summary">
                <span>Fixed Quantity Brackets</span>

                <strong>
                  {selected.pricing?.fixed?.brackets?.length || 0}
                </strong>
              </div>
            </div>

            <div className="fw-actions">
              <Button
                type="button"

                onClick={() =>
                  startDraft(selected)
                }
              >
                <Pencil size={16} />

                Edit Rates in Sandbox
              </Button>

              <Button
                type="button"
                variant="outline"

                onClick={() =>
                  M('diagnostics')
                }
              >
                <ShieldCheck size={16} />

                Review Diagnostics
              </Button>
            </div>
          </Card>
        )}

        {confirmationDialog}
      </>
    )
  }

  // ========================================
  // RATE TABLE DIRECTORY
  // ========================================

  return (
    <>
      {/* HEADER */}

      <div className="page-heading">
        <div>
          <div className="eyebrow">
            RATE MANAGEMENT
          </div>

          <h1>{title}</h1>

          <p>
            {isPublish
              ? 'Manage standard rate tables applicable to all clients.'
              : 'Manage negotiated client-specific pricing agreements.'}
          </p>
        </div>

        <Button
          type="button"
          onClick={openCreate}
        >
          <Plus size={17} />

          Create Rate Table
        </Button>
      </div>

      {/* STATISTICS */}

      <div className="fw-stats">
        <Card className="fw-stat">
          <Layers size={22} />

          <span>Total Rate Tables</span>

          <strong>
            {allTables.length}
          </strong>
        </Card>

        <Card className="fw-stat">
          <CheckCircle2 size={22} />

          <span>Active Rate Tables</span>

          <strong>
            {allTables.filter(
              table =>
                getStatus(table) === 'active'
            ).length}
          </strong>
        </Card>

        <Card className="fw-stat">
          <FileEdit size={22} />

          <span>Working Drafts</span>

          <strong>
            {allTables.filter(
              table =>
                Boolean(table.draftPricing)
            ).length}
          </strong>
        </Card>

        <Card className="fw-stat">
          <CalendarDays size={22} />

          <span>Expired Rate Tables</span>

          <strong>
            {allTables.filter(
              table =>
                tableStatus(table) === 'expired'
            ).length}
          </strong>
        </Card>
      </div>

      {/* RATE DIRECTORY */}

      <Card>
        <div className="fw-card-header">
          <div>
            <h2>Rate Tables</h2>

            <p>
              {tables.length}
              {' of '}
              {allTables.length}
              {' rate tables'}
            </p>
          </div>

          <div className="fw-search">
            <Search size={17} />

            <Input
              placeholder="Search rate tables..."

              value={query}

              onChange={event =>
                Q(event.target.value)
              }
            />
          </div>
        </div>

        {/* FILTERS */}

        <div className="px-5 pb-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4 mb-3">
            {classificationFields.map(([field, label, options]) => (
              <Field key={field} label={label}>
                <Select value={classificationFilters[field] || ''} onChange={event =>
                  setClassificationFilters(previous => ({ ...previous, [field]: event.target.value }))
                }>
                  <option value="">All {label.toLowerCase()}s</option>
                  {options.map(option => <option key={option}>{option}</option>)}
                </Select>
              </Field>
            ))}
          </div>
          <div className="fw-actions">
            <Select
              value={statusFilter}

              onChange={event =>
                SF(event.target.value)
              }
            >
              <option value="all">
                All Statuses
              </option>

              <option value="active">
                Active
              </option>

              <option value="draft">
                Draft
              </option>

              <option value="inactive">
                Inactive
              </option>

              <option value="scheduled">
                Scheduled
              </option>

              <option value="expired">
                Expired
              </option>

              {!isPublish && (
                <option value="client inactive">
                  Client Inactive
                </option>
              )}
            </Select>

            {!isPublish && (
              <Select
                value={clientFilter}

                onChange={event =>
                  CF(event.target.value)
                }
              >
                <option value="all">
                  All Clients
                </option>

                {workspace.clients.map(
                  client => (
                    <option
                      key={client.id}
                      value={client.id}
                    >
                      {client.name}
                    </option>
                  )
                )}
              </Select>
            )}

            <Button
              type="button"
              variant="outline"

              disabled={
                !query &&
                statusFilter === 'all' &&
                clientFilter === 'all' &&
                !Object.values(classificationFilters).some(Boolean)
              }

              onClick={clearFilters}
            >
              <RotateCcw size={14} />

              Clear Filters
            </Button>
          </div>
        </div>

        {/* TABLE */}

        <div className="fw-table-scroll">
          <table className="fw-table">
            <thead>
              <tr>
                <th>Rate Code / Charge Code</th>
                <th>Rate Table Name</th>
                <th>Applicable Client</th>
                <th>Version</th>
                <th>Validity Period</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {tables.map(table => {
                const status =
                  getStatus(table)

                return (
                  <tr key={table.id}>
                    <td>
                      <strong>{table.code}</strong>
                      <div className="fw-muted mt-1">{table.chargeCode || 'Legacy · unclassified'}</div>
                    </td>

                    <td>
                      <div className="fw-inline">
                        {isPublish
                          ? <Globe size={18} />
                          : <Building2 size={18} />}

                        <div>
                          <strong>
                            {table.name}
                          </strong>

                          {table.pricing &&
                           table.draftPricing && (
                            <div className="fw-muted mt-1">
                              {isPublish ? 'Unpublished changes' : 'Working draft available'}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>

                    <td>
                      {isPublish
                        ? 'All clients'
                        : getClientName(
                            table.clientId
                          )}
                    </td>

                    <td>
                      {table.pricing
                        ? `v${table.version}`
                        : 'Draft'}
                    </td>

                    <td>
                      <div>
                        {table.effectiveDate || '—'}
                      </div>

                      <div className="fw-muted">
                        {table.expiryDate
                          ? `to ${table.expiryDate}`
                          : 'No expiration'}
                      </div>
                    </td>

                    <td>
                      <span
                        className={`fw-status ${
                          status === 'client inactive'
                            ? 'inactive'
                            : status
                        }`}
                      >
                        {status}
                      </span>
                    </td>

                    <td>
                      <div className="fw-actions">
                        <Button
                          type="button"
                          variant="outline"

                          onClick={() =>
                            openTable(table)
                          }
                        >
                          <Pencil size={15} />

                          Manage
                        </Button>

                        {table.pricing && (
                          <Button
                            type="button"
                            variant="outline"

                            onClick={() =>
                              requestStatus(table)
                            }
                          >
                            {table.status === 'inactive'
                              ? 'Activate'
                              : 'Deactivate'}
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}

              {!tables.length && (
                <tr>
                  <td colSpan={7}>
                    <div className="py-10 text-center">
                      <Layers
                        size={32}
                        className="mx-auto mb-3 text-slate-400"
                      />

                      <h3 className="font-medium">
                        No rate tables found
                      </h3>

                      <p className="fw-muted mt-1">
                        Create a new rate table
                        or adjust your filters.
                      </p>

                      <Button
                        type="button"
                        className="mt-4"
                        onClick={openCreate}
                      >
                        <Plus size={16} />

                        Create Rate Table
                      </Button>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* ====================================
          CREATE RATE TABLE MODAL
          ==================================== */}

      <Dialog
        open={Boolean(draft)}

        onOpenChange={value => {
          if (!value) {
            closeCreate()
          }
        }}

        title={
          isPublish
            ? 'Create Publish Rate Table'
            : 'Create Custom Rate Table'
        }

        description={
          isPublish
            ? 'Create a standard pricing table applicable to all clients.'
            : 'Create a pricing agreement exclusive to a selected client.'
        }
      >
        {draft && (
          <form
            onSubmit={save}
            className="space-y-4"
            noValidate
          >
            <Button type="button" variant="outline" onClick={() => {
              const changed = Object.entries({ ...empty, effectiveDate: today() }).some(([key, value]) => draft[key] !== value)
              if (changed && !window.confirm('Replace the current form values with fictional demo data?')) return
              const client = activeClients.find(item => item.id === draft.clientId) || activeClients[0]
              if (!isPublish && !client) { E('Create or activate a client before using the custom rate demo.'); return }
              const settings = isPublish
                ? { freightMode: 'AIR', serviceMode: 'Door to Door', chargeBasis: 'KG', pricingOption: pricingOptions[1] }
                : { freightMode: 'SEA', serviceMode: 'Port to Port', chargeBasis: 'CBM', pricingOption: pricingOptions[0] }
              F({
                ...empty, ...settings, ...demoRateFields(workspace, settings.freightMode, settings.serviceMode, type),
                clientId: isPublish ? '' : client.id, effectiveDate: today()
              })
              E('')
            }}><WandSparkles size={16}/> Auto-Fill Demo</Button>
            {/* TABLE NAME */}

            <ClassificationFields values={draft} onChange={changeField}
              codeError={draft.identifier || error ? chargeCodeError(workspace, draft.chargeCode) : ''}/>
            {draft.chargeBasis === 'CBM' && <p className="fw-notice" role="status">CBM bracket ranges use shared boundaries (0–1, 1–5, 5–10, 10–25 CBM). Each boundary belongs to the lower bracket; higher brackets apply immediately above it. Rates are fictional and use no added conversion policy.</p>}

            <Field
              label="Rate Table Name"
              required

              error={
                error && !draft.name.trim()
                  ? 'Required.'
                  : ''
              }
            >
              <Input
                autoFocus
                maxLength={100}

                placeholder={
                  isPublish
                    ? 'e.g. Standard Express Rates'
                    : 'e.g. Corporate Contract Rates'
                }

                value={draft.name}

                onChange={event =>
                  changeField(
                    'name',
                    event.target.value
                  )
                }
              />
            </Field>

            {/* CLIENT ASSIGNMENT */}

            {!isPublish && (
              <Field
                label="Assigned Client"
                required

                error={
                  error && !draft.clientId
                    ? 'Required.'
                    : ''
                }
              >
                <Select
                  value={draft.clientId}

                  onChange={event =>
                    changeField(
                      'clientId',
                      event.target.value
                    )
                  }
                >
                  <option value="">
                    Select client
                  </option>

                  {activeClients.map(
                    client => (
                      <option
                        key={client.id}
                        value={client.id}
                      >
                        {client.code}
                        {' — '}
                        {client.name}
                      </option>
                    )
                  )}
                </Select>

                {!activeClients.length && (
                  <p className="fw-danger mt-2 text-xs">
                    No active clients available.
                    Create or activate a client first.
                  </p>
                )}
              </Field>
            )}

            {/* STARTING CONFIGURATION */}

            <Field label="Starting Configuration">
              <Select
                value={draft.sourceId}

                onChange={event =>
                  changeField(
                    'sourceId',
                    event.target.value
                  )
                }
              >
                <option value="">
                  Default demonstration rates
                </option>

                {publishedTables.map(
                  table => (
                    <option
                      key={table.id}
                      value={table.id}
                    >
                      Copy {table.name}
                    </option>
                  )
                )}
              </Select>
            </Field>

            {/* VALIDITY DATES */}

            <div className="grid gap-3 sm:grid-cols-2">
              <Field
                label="Effective Date"
                required
              >
                <Input
                  type="date"

                  value={draft.effectiveDate}

                  onChange={event =>
                    changeField(
                      'effectiveDate',
                      event.target.value
                    )
                  }
                />
              </Field>

              <Field label="Expiration Date">
                <Input
                  type="date"

                  min={draft.effectiveDate}

                  value={draft.expiryDate}

                  onChange={event =>
                    changeField(
                      'expiryDate',
                      event.target.value
                    )
                  }
                />
              </Field>
            </div>

            <p className="fw-muted">
              Leave the expiration date empty
              if the agreement has no expiry.
            </p>

            <div className="fw-notice">
              <Copy size={17} />

              Copied rate tables are independent.
              Changes will not affect the original source.
            </div>

            <div className="fw-notice">
              <FlaskConical size={17} />

              {isPublish
                ? 'New rate tables are created as drafts. Review and publish them before using them in the Shipping Calculator.'
                : 'Create a working draft first. Review it, then select Save Custom Rate and confirm to make it available to the assigned client.'}
            </div>

            {/* FORM ERRORS */}

            {error && (
              <div
                className="fw-notice fw-danger"
                role="alert"
              >
                <AlertTriangle size={17} />

                {error}
              </div>
            )}

            {/* ACTIONS */}

            <div className="dialog-actions">
              <Button
                type="button"
                variant="outline"
                onClick={closeCreate}
              >
                Cancel
              </Button>

              <Button
                type="submit"

                disabled={
                  !isPublish &&
                  activeClients.length === 0
                }
              >
                <Plus size={16} />

                {isPublish ? 'Create Draft Rate Table' : 'Create Custom Rate Draft'}
              </Button>
            </div>
          </form>
        )}
      </Dialog>

      {confirmationDialog}
    </>
  )
}
