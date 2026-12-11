
import React, { lazy, Suspense, useEffect, useState } from 'react'

import {
  Calculator,
  Table2,
  PanelLeft,
  PackageCheck,
  Globe,
  ChevronRight,
  Menu,
  X,
  CheckCircle2,
  AlertTriangle,
  Sun,
  Moon,
  Users,
  Layers,
  Handshake,
  ShieldCheck,
  LayoutDashboard
} from 'lucide-react'

import {
  loadWorkspace,
  saveWorkspace
} from './lib/workspaceStorage.js'

import {
  tableStatus
} from './lib/workspace.js'

import {
  Button,
  Card
} from './components/ui.jsx'

import Clients from './components/Clients.jsx'
import ClientCalculator from './components/ClientCalculator.jsx'
import BatchCalculator from './components/BatchCalculator.jsx'
import NegotiationSimulator from './components/NegotiationSimulator.jsx'
import FreightWiseCopilot from './components/FreightWiseCopilot.jsx'

const RateTables = lazy(() => import('./components/RateTables.jsx'))
const RateDiagnostics = lazy(() => import('./components/RateDiagnostics.jsx'))

// ==========================================
// THEME
// ==========================================

function getInitialTheme() {
  try {
    const saved = localStorage.getItem(
      'freightwise-theme'
    )

    if (saved === 'dark' || saved === 'light') {
      return saved
    }
  } catch {}

  return window.matchMedia(
    '(prefers-color-scheme: dark)'
  ).matches ? 'dark' : 'light'
}

// ==========================================
// SIDEBAR NAVIGATION
// ==========================================

const navigation = [
  {
    label: 'OVERVIEW',
    items: [
      ['dashboard', 'Dashboard', LayoutDashboard]
    ]
  },
  {
    label: 'DATA MANAGEMENT',
    items: [
      ['clients', 'Clients', Users]
    ]
  },
  {
    label: 'RATE MANAGEMENT',
    items: [
      ['publish', 'Publish Rates', Globe],
      ['custom', 'Custom Rates', Table2]
    ]
  },
  {
    label: 'PRICING TOOLS',
    items: [
      ['calculator', 'Shipping Calculator', Calculator],
      ['batch', 'Batch Calculator', Layers],
      ['negotiation', 'Negotiation Simulator', Handshake]
    ]
  },
  {
    label: 'PRICING INTELLIGENCE',
    items: [
      ['diagnostics', 'Rate Diagnostics', ShieldCheck]
    ]
  }
]

// ==========================================
// DASHBOARD
// ==========================================

function Dashboard({
  workspace,
  navigate,
  onReviewRate
}) {
  const activeTables = workspace.rateTables.filter(
    table => {
      if (tableStatus(table) !== 'active') {
        return false
      }

      if (table.type === 'custom') {
        return workspace.clients.some(
          client =>
            client.id === table.clientId &&
            client.status === 'active'
        )
      }

      return true
    }
  )

  const stats = [
    [
      'Active Clients',
      workspace.clients.filter(
        client => client.status === 'active'
      ).length,
      Users
    ],
    [
      'Publish Rate Tables',
      activeTables.filter(
        table => table.type === 'publish'
      ).length,
      Globe
    ],
    [
      'Custom Rate Tables',
      activeTables.filter(
        table => table.type === 'custom'
      ).length,
      Table2
    ],
    [
      'Draft Configurations',
      workspace.rateTables.filter(
        table => Boolean(table.draftPricing)
      ).length,
      Layers
    ],
    ...['AIR', 'LAND', 'SEA'].map(mode => [`${mode} Rates`, activeTables.filter(t => t.freightMode === mode).length, Globe]),
    ['KG Rate Schedules', activeTables.filter(t => (t.chargeBasis || 'KG') === 'KG').length, PackageCheck],
    ['CBM Rate Schedules', activeTables.filter(t => t.chargeBasis === 'CBM').length, PackageCheck],
    ['Classified Charge Codes', new Set(activeTables.map(t=>t.chargeCode).filter(Boolean)).size, ShieldCheck]
  ]

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            FREIGHTWISE OVERVIEW
          </div>

          <h1>Pricing Dashboard</h1>

          <p>
            Manage clients, pricing agreements
            and intelligent freight calculations.
          </p>
        </div>
      </div>

      {/* STATISTICS */}

      <div className="fw-stats">
        {stats.map(([label, value, Icon]) => (
          <Card
            key={label}
            className="fw-stat"
          >
            <Icon size={24} />

            <span>{label}</span>

            <strong>{value}</strong>
          </Card>
        ))}
      </div>

      {/* QUICK ACTIONS */}

      <Card className="fw-panel">
        <h2>Quick Actions</h2>

        <div className="fw-quick-grid mt-4">
          {[
            [
              'clients',
              'Manage Clients',
              Users
            ],
            [
              'publish',
              'Publish Rates',
              Globe
            ],
            [
              'custom',
              'Custom Rates',
              Table2
            ],
            [
              'calculator',
              'Calculate Shipping',
              Calculator
            ],
            [
              'batch',
              'Batch Calculator',
              Layers
            ],
            [
              'negotiation',
              'Simulate Negotiation',
              Handshake
            ],
            [
              'diagnostics',
              'Run Rate Diagnostics',
              ShieldCheck
            ]
          ].map(([page, label, Icon]) => (
            <button
              key={page}
              type="button"
              className="fw-quick-action"
              onClick={() => navigate(page)}
            >
              <Icon size={25} />

              <strong>{label}</strong>

              <ChevronRight size={16} />
            </button>
          ))}
        </div>
      </Card>

      {/* RATE AGREEMENTS */}

      <Card className="fw-panel">
        <div className="fw-inline fw-between">
          <div>
            <h2>Rate Agreements</h2>

            <p>
              Overview of existing pricing configurations.
            </p>
          </div>
        </div>

        <div className="fw-stack mt-4">
          {workspace.rateTables.map(table => {
            const status = tableStatus(table)

            return (
              <div
                className="fw-diagnostic-row"
                key={table.id}
              >
                {table.type === 'publish'
                  ? <Globe size={18} />
                  : <Table2 size={18} />}

                <div className="flex-1">
                  <strong>{table.name}</strong>

                  <p>
                    {table.code}
                    {' · '}

                    {table.pricing
                      ? `v${table.version}`
                      : 'Draft'}
                  </p>

                  {table.pricing &&
                   table.draftPricing && (
                    <small className="fw-warning">
                      Unpublished changes
                    </small>
                  )}
                </div>

                <span
                  className={`fw-status ${status}`}
                >
                  {status}
                </span>

                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    onReviewRate(
                      table.type,
                      table.id
                    )
                  }
                >
                  Manage
                  <ChevronRight size={14} />
                </Button>
              </div>
            )
          })}

          {!workspace.rateTables.length && (
            <div className="empty">
              <Table2 size={30} />

              <h3>No rate agreements</h3>

              <p>
                Create a rate table to get started.
              </p>

              <Button
                type="button"
                className="mt-4"
                onClick={() => navigate('publish')}
              >
                Create Rate Table
              </Button>
            </div>
          )}
        </div>
      </Card>
    </>
  )
}

// ==========================================
// MAIN APPLICATION
// ==========================================

export default function App() {
  const [workspace, W] =
    useState(loadWorkspace)

  const [page, P] =
    useState('dashboard')
  const [copilotSuggestion, setCopilotSuggestion] = useState(null)
  const [diagnosticFindings, setDiagnosticFindings] = useState(null)

  const [client, CL] =
    useState('')

  const [reviewTableId, RT] =
    useState('')

  const [collapsed, C] =
    useState(false)

  const [mobile, M] =
    useState(false)

  const [toast, T] =
    useState(null)

  const [stored, ST] =
    useState(true)

  const [theme, setTheme] =
    useState(getInitialTheme)

  const [isMobile, setIsMobile] =
    useState(
      () => window.innerWidth < 1024
    )

  // ========================================
  // RESPONSIVE NAVIGATION
  // ========================================

  useEffect(() => {
    const media = window.matchMedia(
      '(max-width: 1023px)'
    )

    const change = event => {
      setIsMobile(event.matches)

      if (!event.matches) {
        M(false)
      }
    }

    setIsMobile(media.matches)

    media.addEventListener(
      'change',
      change
    )

    return () =>
      media.removeEventListener(
        'change',
        change
      )
  }, [])

  // ========================================
  // THEME PERSISTENCE
  // ========================================

  useEffect(() => {
    document.documentElement.classList.toggle(
      'dark',
      theme === 'dark'
    )

    try {
      localStorage.setItem(
        'freightwise-theme',
        theme
      )
    } catch {}
  }, [theme])

  // ========================================
  // WORKSPACE PERSISTENCE
  // ========================================

  useEffect(() => {
    ST(saveWorkspace(workspace))
  }, [workspace])

  // ========================================
  // TOAST NOTIFICATIONS
  // ========================================

  useEffect(() => {
    if (!toast) return

    const timer = setTimeout(
      () => T(null),
      3600
    )

    return () => clearTimeout(timer)
  }, [toast])

  // ========================================
  // ESCAPE KEY
  // ========================================

  useEffect(() => {
    if (!mobile) return

    const close = event => {
      if (event.key === 'Escape') {
        M(false)
      }
    }

    window.addEventListener(
      'keydown',
      close
    )

    return () =>
      window.removeEventListener(
        'keydown',
        close
      )
  }, [mobile])

  // ========================================
  // NOTIFICATION HELPER
  // ========================================

  const notify = (
    message,
    error = false
  ) => {
    T({
      message,
      error
    })
  }

  // ========================================
  // STANDARD NAVIGATION
  // ========================================

  const navigate = next => {
    P(next)
    CL('')
    RT('')
    M(false)
  }

  // ========================================
  // CLIENT QUICK CALCULATE
  // ========================================

  const quickCalculate = clientId => {
    const selectedClient =
      workspace.clients.find(
        item =>
          item.id === clientId &&
          item.status === 'active'
      )

    if (!selectedClient) {
      notify(
        'The selected client is unavailable or inactive.',
        true
      )

      return
    }

    CL(clientId)
    RT('')
    P('calculator')
    M(false)
  }

  // ========================================
  // REVIEW RATE NAVIGATION
  // ========================================

  const reviewRate = (
    type,
    tableId
  ) => {
    if (
      !['publish', 'custom'].includes(type)
    ) {
      notify(
        'Invalid rate table type.',
        true
      )

      return
    }

    const table =
      workspace.rateTables.find(
        item =>
          item.id === tableId &&
          item.type === type
      )

    if (!table) {
      notify(
        'Rate table not found.',
        true
      )

      return
    }

    CL('')
    RT(tableId)
    P(type)
    M(false)
  }

  // ========================================
  // PAGE INFORMATION
  // ========================================

  const pageName = navigation
    .flatMap(group => group.items)
    .find(([id]) => id === page)?.[1]

  const common = {
    workspace,
    setWorkspace: W,
    notify
  }

  // ========================================
  // PAGE ROUTING
  // ========================================

  const renderPage = () => {
    switch (page) {
      case 'clients':
        return (
          <Clients
            {...common}
            onCalculate={quickCalculate}
          />
        )

      case 'publish':
        return (
          <RateTables
            key={`publish-${reviewTableId}`}
            type="publish"
            initialTableId={reviewTableId}
            copilotSuggestion={copilotSuggestion}
            consumeSuggestion={setCopilotSuggestion}
            {...common}
          />
        )

      case 'custom':
        return (
          <RateTables
            key={`custom-${reviewTableId}`}
            type="custom"
            initialTableId={reviewTableId}
            copilotSuggestion={copilotSuggestion}
            consumeSuggestion={setCopilotSuggestion}
            {...common}
          />
        )

      case 'calculator':
        return (
          <ClientCalculator
            key={client}
            initialClient={client}
            copilotSuggestion={copilotSuggestion}
            consumeSuggestion={setCopilotSuggestion}
            {...common}
          />
        )

      case 'batch':
        return (
          <BatchCalculator
            {...common}
          />
        )

      case 'negotiation':
        return (
          <NegotiationSimulator
            {...common}
          />
        )

      case 'diagnostics':
        return (
          <RateDiagnostics
            {...common}
            onReviewRate={reviewRate}
            onVisibleFindings={setDiagnosticFindings}
          />
        )

      default:
        return (
          <Dashboard
            workspace={workspace}
            navigate={navigate}
            onReviewRate={reviewRate}
          />
        )
    }
  }

  // ========================================
  // APPLICATION LAYOUT
  // ========================================

  return (
    <div className="app-shell">
      {/* MOBILE OVERLAY */}

      {mobile && isMobile && (
        <button
          type="button"
          className="mobile-nav-overlay"
          aria-label="Close navigation"
          onClick={() => M(false)}
        />
      )}

      {/* SIDEBAR */}

      <aside
        id="main-sidebar"

        className={`sidebar ${
          collapsed && !isMobile
            ? 'collapsed'
            : ''
        } ${
          mobile && isMobile
            ? 'mobile-open'
            : ''
        }`}
      >
        <div className="brand">
          <div className="brand-mark">
            <PackageCheck size={23} />
          </div>

          <div className="brand-text">
            <strong>
              Freight<span>Wise</span>
            </strong>

            <small>
              Intelligent pricing workspace
            </small>
          </div>

          {isMobile && (
            <button
              type="button"
              className="mobile-sidebar-close"
              onClick={() => M(false)}
              aria-label="Close menu"
            >
              <X size={20} />
            </button>
          )}
        </div>

        {/* NAVIGATION GROUPS */}

        <div className="fw-navigation">
          {navigation.map(group => (
            <div key={group.label}>
              <div className="nav-label">
                {group.label}
              </div>

              <nav>
                {group.items.map(
                  ([id, label, Icon]) => (
                    <button
                      key={id}
                      type="button"
                      title={label}

                      onClick={() =>
                        navigate(id)
                      }

                      aria-current={
                        page === id
                          ? 'page'
                          : undefined
                      }

                      className={`nav-item ${
                        page === id
                          ? 'active'
                          : ''
                      }`}
                    >
                      <Icon size={19} />

                      <span>{label}</span>
                    </button>
                  )
                )}
              </nav>
            </div>
          ))}
        </div>

        {/* SIDEBAR FOOTER */}

        <div className="sidebar-footer">
          <Globe size={18} />

          <div>
            <strong>
              Philippines · PHP
            </strong>

            <small>
              FreightWise v2.0
            </small>
          </div>
        </div>
      </aside>

      {/* MAIN PANEL */}

      <main className="main-panel">
        <header className="topbar">
          {!isMobile ? (
            <Button
              type="button"
              variant="ghost"
              className="desktop-sidebar-toggle px-2"

              onClick={() =>
                C(old => !old)
              }

              aria-label="Toggle sidebar"
              aria-controls="main-sidebar"
              aria-expanded={!collapsed}
            >
              <PanelLeft size={19} />
            </Button>
          ) : (
            <Button
              type="button"
              variant="ghost"
              className="mobile-menu-btn px-2"

              onClick={() => M(true)}

              aria-label="Open menu"
              aria-controls="main-sidebar"
              aria-expanded={mobile}
            >
              <Menu size={20} />
            </Button>
          )}

          <span className="topbar-divider" />

          <span className="hidden sm:inline text-slate-500">
            Workspace
          </span>

          <ChevronRight
            size={14}
            className="hidden sm:block text-slate-400"
          />

          <span className="font-medium">
            {pageName}
          </span>

          {/* THEME TOGGLE */}

          <div className="ml-auto flex items-center gap-3">
            <button
              type="button"
              className="theme-toggle"

              aria-label={
                theme === 'dark'
                  ? 'Switch to light mode'
                  : 'Switch to dark mode'
              }

              title={
                theme === 'dark'
                  ? 'Light mode'
                  : 'Dark mode'
              }

              onClick={() =>
                setTheme(current =>
                  current === 'dark'
                    ? 'light'
                    : 'dark'
                )
              }
            >
              {theme === 'dark'
                ? <Sun size={18} />
                : <Moon size={18} />}
            </button>
          </div>
        </header>

        {/* PAGE CONTENT */}

        <div className="content">
          {!stored && (
            <div
              className="notice"
              role="alert"
            >
              <AlertTriangle size={18} />

              Browser storage is unavailable.
              Changes may not persist after refreshing.
            </div>
          )}

          <Suspense fallback={<Card className="fw-panel" role="status">Loading workspace…</Card>}>
            {renderPage()}
          </Suspense>

          <footer>
            FreightWise v2.0 · Smarter Freight Pricing ·
            Demonstration rates only
          </footer>
        </div>
      </main>

      <FreightWiseCopilot workspace={workspace}
        diagnosticFindings={page === 'diagnostics' ? diagnosticFindings : null}
        onApply={(type, data) => {
          setCopilotSuggestion({ type, data })
          navigate(type === 'shipping' ? 'calculator' : data.rateType)
        }}
      />

      {/* TOAST */}

      {toast && (
        <div
          className="toast"

          role={
            toast.error
              ? 'alert'
              : 'status'
          }
        >
          {toast.error ? (
            <AlertTriangle
              size={18}
              className="text-red-600"
            />
          ) : (
            <CheckCircle2
              size={18}
              className="text-teal-700"
            />
          )}

          <span>{toast.message}</span>

          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => T(null)}
          >
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  )
}
