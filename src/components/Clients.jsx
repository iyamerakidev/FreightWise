
import React, { useState } from 'react'

import {
  Users,
  Plus,
  Search,
  Pencil,
  Calculator,
  Building2,
  CheckCircle2,
  Ban,
  Wand2,
  RotateCcw,
  AlertCircle,
  Save,
  X,
  ShieldCheck
} from 'lucide-react'

import {
  Button,
  Card,
  Field,
  Input,
  Dialog
} from './ui.jsx'

import {
  createClient,
  nextCode
} from '../lib/workspace.js'

// ==========================================
// EMPTY FORM
// ==========================================

const empty = {
  name: '',
  contactPerson: '',
  email: '',
  phone: '',
  address: ''
}

// ==========================================
// SAMPLE CLIENT DATA
// ==========================================

const sampleCompanies = [
  'Sunrise Trading Corporation',
  'Pacific Retail Solutions',
  'Summit Distribution Inc.',
  'Golden Horizon Enterprises',
  'Northstar Logistics Trading',
  'Bluewave Commercial Services',
  'Primefield Distribution',
  'Silverline Trading Corporation'
]

const sampleContacts = [
  'Juan Dela Cruz',
  'Maria Santos',
  'Mark Reyes',
  'Angela Garcia',
  'Daniel Mendoza',
  'Patricia Flores',
  'Michael Ramos',
  'Andrea Cruz'
]

const sampleAddresses = [
  'Makati City, Metro Manila',
  'Pasig City, Metro Manila',
  'Quezon City, Metro Manila',
  'Las Piñas City, Metro Manila',
  'Taguig City, Metro Manila',
  'San Fernando, Pampanga',
  'Naga City, Camarines Sur',
  'Cebu City, Cebu'
]

// ==========================================
// VALIDATION HELPERS
// ==========================================

function normalize(value) {
  return String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
}

function normalizePhone(value) {
  return String(value ?? '')
    .replace(/[\s()-]/g, '')
    .replace(/^\+63/, '0')
}

function validateClient(form, clients) {
  const errors = {}

  const name = String(form.name || '').trim()

  const contact = String(
    form.contactPerson || ''
  ).trim()

  const email = String(form.email || '').trim()

  const phone = String(form.phone || '').trim()

  const address = String(
    form.address || ''
  ).trim()

  const existing = clients.filter(
    client => client.id !== form.id
  )

  // ========================================
  // COMPANY NAME
  // ========================================

  if (!name) {
    errors.name = 'Company name is required.'

  } else if (name.length < 2) {
    errors.name =
      'Company name must contain at least 2 characters.'

  } else if (name.length > 100) {
    errors.name =
      'Company name must not exceed 100 characters.'

  } else if (
    existing.some(
      client =>
        normalize(client.name) === normalize(name)
    )
  ) {
    errors.name =
      'A client with this company name already exists.'
  }

  // ========================================
  // CONTACT PERSON
  // ========================================

  if (!contact) {
    errors.contactPerson =
      'Contact person is required.'

  } else if (contact.length < 2) {
    errors.contactPerson =
      'Enter a valid contact person name.'

  } else if (contact.length > 100) {
    errors.contactPerson =
      'Contact person must not exceed 100 characters.'

  } else if (
    !/^[\p{L}\p{M} .'\-]+$/u.test(contact)
  ) {
    errors.contactPerson =
      'Contact person must contain valid name characters only.'
  }

  // ========================================
  // EMAIL ADDRESS
  // ========================================

  if (!email) {
    errors.email = 'Email address is required.'

  } else if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    errors.email =
      'Enter a valid email address.'

  } else if (email.length > 254) {
    errors.email =
      'Email address is too long.'

  } else if (
    existing.some(
      client =>
        normalize(client.email) === normalize(email)
    )
  ) {
    errors.email =
      'This email address is already registered.'
  }

  // ========================================
  // CONTACT NUMBER
  // ========================================

  if (!phone) {
    errors.phone = 'Contact number is required.'

  } else if (
    !/^(09\d{9}|\+639\d{9})$/.test(phone)
  ) {
    errors.phone =
      'Enter a valid Philippine mobile number.'

  } else if (
    existing.some(
      client =>
        normalizePhone(client.phone) ===
        normalizePhone(phone)
    )
  ) {
    errors.phone =
      'This contact number is already registered.'
  }

  // ========================================
  // BUSINESS ADDRESS
  // ========================================

  if (!address) {
    errors.address =
      'Business address is required.'

  } else if (address.length < 5) {
    errors.address =
      'Enter a complete business address.'

  } else if (address.length > 250) {
    errors.address =
      'Business address must not exceed 250 characters.'
  }

  return errors
}

// ==========================================
// GENERATE UNIQUE SAMPLE CLIENT
// ==========================================

function generateSampleClient(clients) {
  const randomIndex = Math.floor(
    Math.random() * sampleCompanies.length
  )

  const baseName = sampleCompanies[randomIndex]

  let name = baseName
  let suffix = 2

  while (
    clients.some(
      client =>
        normalize(client.name) === normalize(name)
    )
  ) {
    name = `${baseName} - Sample ${suffix}`
    suffix++
  }

  let number = 1

  const emailBase = baseName
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')

  let email = `${emailBase}@example.com`

  while (
    clients.some(
      client =>
        normalize(client.email) === normalize(email)
    )
  ) {
    number++
    email = `${emailBase}${number}@example.com`
  }

  // Placeholder mobile-format values.
  // These are sample data, not verified contacts.

  let phone = ''

  for (let attempt = 0; attempt < 100; attempt++) {
    const candidate =
      '0900' +
      String(
        Math.floor(Math.random() * 10000000)
      ).padStart(7, '0')

    const duplicate = clients.some(
      client =>
        normalizePhone(client.phone) ===
        normalizePhone(candidate)
    )

    if (!duplicate) {
      phone = candidate
      break
    }
  }

  return {
    name,

    contactPerson:
      sampleContacts[randomIndex],

    email,

    phone,

    address:
      sampleAddresses[randomIndex]
  }
}

// ==========================================
// MAIN CLIENT COMPONENT
// ==========================================

export default function Clients({
  workspace,
  setWorkspace,
  notify,
  onCalculate
}) {
  const [query, Q] = useState('')
  const [statusFilter, SF] = useState('all')

  const [draft, F] = useState(null)
  const [original, O] = useState(null)

  const [attempted, A] = useState(false)
  const [touched, T] = useState({})

  const [error, E] = useState('')

  const [confirmation, CONF] = useState(null)

  // ========================================
  // CLIENT LIST
  // ========================================

  const allClients = workspace.clients

  const clients = allClients.filter(client => {
    const searchable = [
      client.code,
      client.name,
      client.contactPerson,
      client.email,
      client.phone,
      client.address
    ]
      .join(' ')
      .toLowerCase()

    const matchesQuery = searchable.includes(
      query.trim().toLowerCase()
    )

    const matchesStatus =
      statusFilter === 'all' ||
      client.status === statusFilter

    return matchesQuery && matchesStatus
  })

  const activeCount = allClients.filter(
    client => client.status === 'active'
  ).length

  const inactiveCount = allClients.filter(
    client => client.status === 'inactive'
  ).length

  const errors = draft
    ? validateClient(draft, allClients)
    : {}

  const fieldError = key =>
    attempted || touched[key]
      ? errors[key] || ''
      : ''

  const hasChanges = Boolean(
    draft &&
    original &&
    Object.keys(empty).some(
      key =>
        String(draft[key] || '') !==
        String(original[key] || '')
    )
  )

  // ========================================
  // OPEN CREATE MODAL
  // ========================================

  const openCreate = () => {
    F({ ...empty })
    O({ ...empty })
    T({})
    A(false)
    E('')
  }

  // ========================================
  // OPEN EDIT MODAL
  // ========================================

  const openEdit = client => {
    const values = {
      ...empty,
      ...client
    }

    F(values)
    O({ ...values })
    T({})
    A(false)
    E('')
  }

  // ========================================
  // CLOSE FORM
  // ========================================

  const closeForm = () => {
    F(null)
    O(null)
    T({})
    A(false)
    E('')
  }

  const requestClose = () => {
    if (hasChanges) {
      CONF({
        kind: 'discard',
        title: 'Discard unsaved changes?',
        message:
          'The information you entered has not been saved. Do you want to discard your changes?'
      })

      return
    }

    closeForm()
  }

  // ========================================
  // FIELD CHANGE
  // ========================================

  const change = (key, value) => {
    let nextValue = value

    if (key === 'phone') {
      nextValue = value
        .replace(/[^0-9+]/g, '')
        .replace(/(?!^)\+/g, '')
        .slice(0, 13)
    }

    F(old => ({
      ...old,
      [key]: nextValue
    }))

    T(old => ({
      ...old,
      [key]: true
    }))

    E('')
  }

  const markTouched = key => {
    T(old => ({
      ...old,
      [key]: true
    }))
  }

  // ========================================
  // AUTO FILL SAMPLE
  // ========================================

  const autoFill = () => {
    if (!draft || draft.id) return

    const sample = generateSampleClient(
      allClients
    )

    F(old => ({
      ...old,
      ...sample
    }))

    T({})
    A(false)
    E('')

    notify(
      'Sample client information generated. Review before saving.'
    )
  }

  const requestAutoFill = () => {
    if (hasChanges) {
      CONF({
        kind: 'autofill',

        title: 'Replace entered information?',

        message:
          'Auto-Fill will replace your current form values with fictional sample client information.'
      })

      return
    }

    autoFill()
  }

  // ========================================
  // RESET FORM
  // ========================================

  const resetForm = () => {
    F({ ...original })
    T({})
    A(false)
    E('')

    notify(
      draft?.id
        ? 'Original client information restored.'
        : 'Client form cleared.'
    )
  }

  const requestReset = () => {
    if (!hasChanges) {
      notify('There are no changes to reset.')
      return
    }

    CONF({
      kind: 'reset',

      title: 'Reset client form?',

      message:
        'Your unsaved changes will be removed.'
    })
  }

  // ========================================
  // VALIDATE AND SUBMIT
  // ========================================

  const save = event => {
    event.preventDefault()

    if (!draft) return

    A(true)
    E('')

    const validation = validateClient(
      draft,
      allClients
    )

    if (Object.keys(validation).length) {
      E(
        'Please correct the highlighted fields before submitting.'
      )

      notify(
        'Please complete all required fields correctly.',
        true
      )

      // Focus the first invalid field.

      const firstField = Object.keys(validation)[0]

      document
        .getElementById(`client-${firstField}`)
        ?.focus()

      return
    }

    if (draft.id && !hasChanges) {
      notify('No changes were made.')
      return
    }

    CONF({
      kind: 'save',

      title: draft.id
        ? 'Save client changes?'
        : 'Create new client?',

      message: draft.id
        ? `Update the client information for "${draft.name}"?`
        : `Register "${draft.name}" as a new active client?`
    })
  }

  // ========================================
  // COMMIT CLIENT INFORMATION
  // ========================================

  const commitClient = () => {
    try {
      if (!draft) return

      const validation = validateClient(
        draft,
        allClients
      )

      if (Object.keys(validation).length) {
        A(true)

        throw new Error(
          'Client information contains invalid fields.'
        )
      }

      const cleaned = {
        ...draft,

        name:
          draft.name.trim(),

        contactPerson:
          draft.contactPerson.trim(),

        email:
          draft.email.trim().toLowerCase(),

        phone:
          normalizePhone(draft.phone),

        address:
          draft.address.trim()
      }

      if (draft.id) {
        setWorkspace(old => ({
          ...old,

          clients: old.clients.map(client =>
            client.id === draft.id
              ? {
                  ...client,
                  ...cleaned,

                  updatedAt:
                    new Date().toISOString()
                }
              : client
          )
        }))

        notify('Client updated successfully.')

      } else {
        const client = createClient(
          workspace,
          cleaned
        )

        setWorkspace(old => ({
          ...old,

          clients: [
            ...old.clients,
            client
          ]
        }))

        notify(
          `${client.name} created successfully.`
        )
      }

      closeForm()

    } catch (err) {
      E(err.message)

      notify(err.message, true)
    }
  }

  // ========================================
  // ACTIVATE / DEACTIVATE
  // ========================================

  const requestToggleStatus = client => {
    const activating =
      client.status === 'inactive'

    const assignedCount =
      workspace.rateTables.filter(
        table =>
          table.type === 'custom' &&
          table.clientId === client.id
      ).length

    CONF({
      kind: 'status',

      client,

      status: activating
        ? 'active'
        : 'inactive',

      title: activating
        ? 'Activate client?'
        : 'Deactivate client?',

      message: activating
        ? `"${client.name}" will become available in the Shipping Calculator again.`
        : `"${client.name}" will no longer be available for new shipping calculations. Its ${assignedCount} assigned custom rate table(s) will be preserved but unavailable to this client while inactive.`
    })
  }

  const commitStatus = (client, status) => {
    setWorkspace(old => ({
      ...old,

      clients: old.clients.map(item =>
        item.id === client.id
          ? {
              ...item,
              status,

              updatedAt:
                new Date().toISOString()
            }
          : item
      )
    }))

    notify(
      status === 'active'
        ? 'Client activated successfully.'
        : 'Client deactivated successfully.'
    )
  }

  // ========================================
  // CONFIRMATION HANDLER
  // ========================================

  const handleConfirm = () => {
    const action = confirmation

    CONF(null)

    if (!action) return

    switch (action.kind) {
      case 'save':
        commitClient()
        break

      case 'discard':
        closeForm()
        notify('Unsaved changes discarded.')
        break

      case 'reset':
        resetForm()
        break

      case 'autofill':
        autoFill()
        break

      case 'status':
        commitStatus(
          action.client,
          action.status
        )
        break

      default:
        break
    }
  }

  // ========================================
  // QUICK CALCULATE
  // ========================================

  const quickCalculate = client => {
    if (client.status !== 'active') {
      notify(
        'Activate this client before calculating shipping.',
        true
      )

      return
    }

    if (typeof onCalculate !== 'function') {
      notify(
        'Shipping Calculator is unavailable.',
        true
      )

      return
    }

    onCalculate(client.id)
  }

  // ========================================
  // CLEAR FILTERS
  // ========================================

  const clearFilters = () => {
    Q('')
    SF('all')
  }

  // ========================================
  // FIELD SUCCESS INDICATOR
  // ========================================

  const validIndicator = key => {
    if (
      !draft?.[key]?.trim() ||
      errors[key]
    ) {
      return null
    }

    return (
      <div className="client-field-valid">
        <CheckCircle2 size={12} />
        Valid information
      </div>
    )
  }

  // ========================================
  // USER INTERFACE
  // ========================================

  return (
    <>
      {/* PAGE HEADER */}

      <div className="page-heading">
        <div>
          <div className="eyebrow">
            CLIENT DATA MANAGEMENT
          </div>

          <h1>Clients</h1>

          <p>
            Manage client profiles and
            pricing agreements.
          </p>
        </div>

        <Button
          type="button"
          onClick={openCreate}
        >
          <Plus size={17} />
          Add Client
        </Button>
      </div>

      {/* STATISTICS */}

      <div className="fw-stats">
        <Card className="fw-stat">
          <Users size={22} />

          <span>Total Clients</span>

          <strong>{allClients.length}</strong>
        </Card>

        <Card className="fw-stat">
          <CheckCircle2 size={22} />

          <span>Active Clients</span>

          <strong>{activeCount}</strong>
        </Card>

        <Card className="fw-stat">
          <Ban size={22} />

          <span>Inactive Clients</span>

          <strong>{inactiveCount}</strong>
        </Card>
      </div>

      {/* CLIENT DIRECTORY */}

      <Card>
        <div className="fw-card-header">
          <div>
            <h2>Client Directory</h2>

            <p>
              {clients.length} of {allClients.length}
              {' '}registered clients
            </p>
          </div>

          <div className="fw-search">
            <Search size={16} />

            <Input
              aria-label="Search clients"
              placeholder="Search clients..."
              value={query}
              onChange={event =>
                Q(event.target.value)
              }
            />
          </div>
        </div>

        {/* FILTERS */}

        <div className="client-filters">
          <select
            className="client-status-filter"
            aria-label="Filter client status"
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

            <option value="inactive">
              Inactive
            </option>
          </select>

          <Button
            type="button"
            variant="outline"
            onClick={clearFilters}
            disabled={
              !query &&
              statusFilter === 'all'
            }
          >
            <RotateCcw size={14} />
            Clear Filters
          </Button>
        </div>

        {/* CLIENT TABLE */}

        <div className="fw-table-scroll">
          <table className="fw-table">
            <thead>
              <tr>
                <th>Client Code</th>
                <th>Company Name</th>
                <th>Contact Person</th>
                <th>Contact Information</th>
                <th>Custom Rates</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {clients.map(client => {
                const assignedRates =
                  workspace.rateTables.filter(
                    table =>
                      table.type === 'custom' &&
                      table.clientId === client.id
                  )
                const assignedCount = assignedRates.length

                return (
                  <tr key={client.id}>
                    <td>
                      <strong>{client.code}</strong>
                    </td>

                    <td>
                      <div className="fw-inline">
                        <Building2 size={17} />

                        <div>
                          <strong>
                            {client.name}
                          </strong>

                          <div className="fw-muted mt-1">
                            {client.address || '—'}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td>
                      {client.contactPerson || '—'}
                    </td>

                    <td>
                      <div>
                        {client.email || '—'}
                      </div>

                      <div className="fw-muted mt-1">
                        {client.phone || '—'}
                      </div>
                    </td>

                    <td>
                      <span className="client-rate-count">
                        {assignedCount}
                      </span>
                      {assignedRates.length > 0 && <div className="fw-muted mt-1">{assignedRates.map(rate=>rate.chargeCode || rate.code).join(', ')}</div>}
                    </td>

                    <td>
                      <span
                        className={`fw-status ${client.status}`}
                      >
                        {client.status}
                      </span>
                    </td>

                    <td>
                      <div className="fw-actions">
                        <Button
                          type="button"
                          variant="outline"
                          title="Edit client"
                          aria-label={`Edit ${client.name}`}
                          onClick={() =>
                            openEdit(client)
                          }
                        >
                          <Pencil size={15} />
                        </Button>

                        <Button
                          type="button"
                          variant="outline"
                          title={
                            client.status === 'active'
                              ? 'Calculate shipping'
                              : 'Activate client first'
                          }
                          aria-label={`Calculate shipping for ${client.name}`}
                          disabled={
                            client.status !== 'active'
                          }
                          onClick={() =>
                            quickCalculate(client)
                          }
                        >
                          <Calculator size={15} />
                        </Button>

                        <Button
                          type="button"
                          variant="outline"
                          onClick={() =>
                            requestToggleStatus(client)
                          }
                        >
                          {client.status === 'active'
                            ? 'Deactivate'
                            : 'Activate'}
                        </Button>
                      </div>
                    </td>
                  </tr>
                )
              })}

              {!clients.length && (
                <tr>
                  <td colSpan={7}>
                    <div className="client-empty">
                      <Users size={34} />

                      <h3>No clients found</h3>

                      <p>
                        Add a new client or adjust
                        your search filters.
                      </p>

                      <Button
                        type="button"
                        onClick={openCreate}
                      >
                        <Plus size={16} />
                        Add Client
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
          CLIENT CREATE / EDIT DIALOG
          ==================================== */}

      <Dialog
        open={Boolean(draft) && !confirmation}

        onOpenChange={value => {
          if (!value) requestClose()
        }}

        title={
          draft?.id
            ? 'Edit Client'
            : 'Create Client'
        }

        description={
          draft?.id
            ? 'Update existing client information.'
            : 'Register a new freight service client.'
        }
      >
        {draft && (
          <form
            onSubmit={save}
            noValidate
            className="space-y-4"
          >
            {/* FORM TOOLS */}

            <div className="client-form-tools">
              {!draft.id && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={requestAutoFill}
                >
                  <Wand2 size={16} />
                  Auto-Fill Demo
                </Button>
              )}

              <Button
                type="button"
                variant="outline"
                onClick={requestReset}
                disabled={!hasChanges}
              >
                <RotateCcw size={15} />
                Reset Form
              </Button>
            </div>

            {!draft.id && (
              <div className="fw-notice">
                <ShieldCheck size={16} />

                Auto-Fill generates fictional sample
                information for testing purposes only.
              </div>
            )}

            {/* CLIENT CODE */}

            <Field label="Client Code">
              <Input
                value={
                  draft.code ||
                  nextCode(allClients, 'CLI')
                }
                readOnly
                className="client-readonly"
              />

              <small className="fw-muted">
                Automatically generated by the system.
              </small>
            </Field>

            {/* COMPANY NAME */}

            <Field
              label="Company Name"
              required
              error={fieldError('name')}
            >
              <Input
                id="client-name"
                placeholder="Enter company name"
                maxLength={100}
                value={draft.name}

                error={fieldError('name')}

                onChange={event =>
                  change('name', event.target.value)
                }

                onBlur={() =>
                  markTouched('name')
                }
              />

              {validIndicator('name')}
            </Field>

            {/* CONTACT PERSON */}

            <Field
              label="Contact Person"
              required
              error={fieldError('contactPerson')}
            >
              <Input
                id="client-contactPerson"
                placeholder="Enter contact person"
                maxLength={100}
                value={draft.contactPerson}

                error={fieldError('contactPerson')}

                onChange={event =>
                  change(
                    'contactPerson',
                    event.target.value
                  )
                }

                onBlur={() =>
                  markTouched('contactPerson')
                }
              />

              {validIndicator('contactPerson')}
            </Field>

            {/* EMAIL ADDRESS */}

            <Field
              label="Email Address"
              required
              error={fieldError('email')}
            >
              <Input
                id="client-email"
                type="email"
                placeholder="name@example.com"
                maxLength={254}
                value={draft.email}

                error={fieldError('email')}

                onChange={event =>
                  change('email', event.target.value)
                }

                onBlur={() =>
                  markTouched('email')
                }
              />

              {validIndicator('email')}
            </Field>

            {/* CONTACT NUMBER */}

            <Field
              label="Contact Number"
              required
              error={fieldError('phone')}
            >
              <Input
                id="client-phone"
                type="tel"
                inputMode="tel"
                placeholder="09XXXXXXXXX"
                maxLength={13}
                value={draft.phone}

                error={fieldError('phone')}

                onChange={event =>
                  change('phone', event.target.value)
                }

                onBlur={() =>
                  markTouched('phone')
                }
              />

              {validIndicator('phone')}

              <small className="fw-muted">
                Accepted: 09XXXXXXXXX or +639XXXXXXXXX
              </small>
            </Field>

            {/* BUSINESS ADDRESS */}

            <Field
              label="Business Address"
              required
              error={fieldError('address')}
            >
              <textarea
                id="client-address"
                className={`client-textarea ${
                  fieldError('address')
                    ? 'invalid'
                    : ''
                }`}

                placeholder="Enter business address"

                rows={3}
                maxLength={250}
                value={draft.address}

                aria-invalid={
                  Boolean(fieldError('address'))
                }

                onChange={event =>
                  change(
                    'address',
                    event.target.value
                  )
                }

                onBlur={() =>
                  markTouched('address')
                }
              />

              {validIndicator('address')}
            </Field>

            {/* VALIDATION MESSAGE */}

            {error && (
              <div
                className="client-validation-alert"
                role="alert"
              >
                <AlertCircle size={17} />

                <span>{error}</span>
              </div>
            )}

            {/* FORM ACTIONS */}

            <div className="dialog-actions">
              <Button
                type="button"
                variant="outline"
                onClick={requestClose}
              >
                <X size={16} />
                Cancel
              </Button>

              <Button
                type="submit"
                disabled={
                  Boolean(draft.id) &&
                  !hasChanges
                }
              >
                <Save size={16} />

                {draft.id
                  ? 'Save Changes'
                  : 'Save Client'}
              </Button>
            </div>
          </form>
        )}
      </Dialog>

      {/* ====================================
          CONFIRMATION DIALOG
          ==================================== */}

      <Dialog
        open={Boolean(confirmation)}

        onOpenChange={value => {
          if (!value) CONF(null)
        }}

        title={confirmation?.title}

        description="Please review and confirm your action."
      >
        {confirmation && (
          <>
            <div className="client-confirmation">
              <div
                className={`client-confirmation-icon ${
                  confirmation.kind === 'discard' ||
                  confirmation.status === 'inactive'
                    ? 'warning'
                    : ''
                }`}
              >
                {confirmation.kind === 'save' ? (
                  <CheckCircle2 size={26} />
                ) : (
                  <AlertCircle size={26} />
                )}
              </div>

              <p>{confirmation.message}</p>
            </div>

            <div className="dialog-actions">
              <Button
                type="button"
                variant="outline"
                onClick={() => CONF(null)}
              >
                Cancel
              </Button>

              <Button
                type="button"
                variant={
                  confirmation.kind === 'discard' ||
                  confirmation.status === 'inactive'
                    ? 'danger'
                    : 'default'
                }

                onClick={handleConfirm}
              >
                {confirmation.kind === 'save'
                  ? 'Confirm Save'

                  : confirmation.kind === 'discard'
                    ? 'Discard Changes'

                  : confirmation.kind === 'reset'
                    ? 'Reset Form'

                  : confirmation.kind === 'autofill'
                    ? 'Auto-Fill Demo'

                  : confirmation.status === 'active'
                    ? 'Activate Client'
                    : 'Deactivate Client'}
              </Button>
            </div>
          </>
        )}
      </Dialog>
    </>
  )
}
