import React, { useEffect, useState } from 'react'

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
  Moon
} from 'lucide-react'

import { load, save } from './lib/storage.js'
import Rates from './components/Rates.jsx'
import CalculatorPage from './components/CalculatorPage.jsx'
import { Button } from './components/ui.jsx'

// ==========================================
// INITIAL THEME
// ==========================================

function getInitialTheme() {
  try {
    const savedTheme = localStorage.getItem(
      'freightwise-theme'
    )

    if (
      savedTheme === 'dark' ||
      savedTheme === 'light'
    ) {
      return savedTheme
    }
  } catch {
    // Use system preference if storage is unavailable.
  }

  return window.matchMedia(
    '(prefers-color-scheme: dark)'
  ).matches
    ? 'dark'
    : 'light'
}

// ==========================================
// MAIN APPLICATION
// ==========================================

export default function App() {

  const [data, D] = useState(load)
  const [page, P] = useState('rates')
  const [collapsed, C] = useState(false)
  const [mobile, M] = useState(false)
  const [toast, T] = useState(null)
  const [stored, ST] = useState(true)
  const [theme, setTheme] = useState(getInitialTheme)

  // ==========================================
  // RESPONSIVE SCREEN DETECTION
  // ==========================================

  const [isMobile, setIsMobile] = useState(
    () => window.innerWidth < 1024
  )

  useEffect(() => {
    const mediaQuery = window.matchMedia(
      '(max-width: 1023px)'
    )

    const handleScreenChange = event => {
      setIsMobile(event.matches)

      // Close mobile navigation when switching
      // back to desktop.

      if (!event.matches) {
        M(false)
      }
    }

    setIsMobile(mediaQuery.matches)

    mediaQuery.addEventListener(
      'change',
      handleScreenChange
    )

    return () => {
      mediaQuery.removeEventListener(
        'change',
        handleScreenChange
      )
    }
  }, [])

  // ==========================================
  // DARK / LIGHT MODE
  // ==========================================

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
    } catch {
      // Theme still works without localStorage.
    }
  }, [theme])

  const toggleTheme = () => {
    setTheme(current =>
      current === 'dark'
        ? 'light'
        : 'dark'
    )
  }

  // ==========================================
  // SAVE PRICING CONFIGURATION
  // ==========================================

  useEffect(() => {
    ST(save(data))
  }, [data])

  // ==========================================
  // NOTIFICATIONS
  // ==========================================

  useEffect(() => {
    if (!toast) return

    const timer = setTimeout(
      () => T(null),
      3600
    )

    return () => clearTimeout(timer)

  }, [toast])

  const notify = (
    message,
    error = false
  ) => {
    T({ message, error })
  }

  // ==========================================
  // NAVIGATION
  // ==========================================

  const navigate = p => {
    P(p)
    M(false)
  }

  const nav = [
    [
      'rates',
      'Rate Management',
      Table2
    ],
    [
      'calculator',
      'Shipping Calculator',
      Calculator
    ]
  ]

  // Close mobile navigation using Escape.

  useEffect(() => {
    if (!mobile) return

    const handleEscape = event => {
      if (event.key === 'Escape') {
        M(false)
      }
    }

    window.addEventListener(
      'keydown',
      handleEscape
    )

    return () => {
      window.removeEventListener(
        'keydown',
        handleEscape
      )
    }
  }, [mobile])

  return (
    <div className="app-shell">

      {/* ======================================
          MOBILE NAVIGATION OVERLAY
          ====================================== */}

      {isMobile && mobile && (

        <button
          type="button"
          aria-label="Close navigation"
          onClick={() => M(false)}
          className="mobile-nav-overlay"
        />

      )}


      {/* ======================================
          SIDEBAR
          ====================================== */}

      <aside
        id="main-sidebar"
        className={`sidebar
          ${collapsed && !isMobile ? 'collapsed' : ''}
          ${mobile && isMobile ? 'mobile-open' : ''}
        `}
      >

        {/* Brand */}

        <div className="brand">

          <div className="brand-mark">
            <PackageCheck size={23} />
          </div>

          <div className="brand-text">

            <strong>
              Freight<span>Wise</span>
            </strong>

            <small>
              Pricing workspace
            </small>

          </div>


          {/* Mobile sidebar close button */}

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


        {/* Navigation label */}

        <div className="nav-label">
          WORKSPACE
        </div>


        {/* Navigation items */}

        <nav>

          {nav.map(([p, label, Icon]) => (

            <button
              type="button"
              key={p}
              onClick={() => navigate(p)}
              title={label}
              aria-current={
                page === p
                  ? 'page'
                  : undefined
              }
              className={`nav-item ${
                page === p ? 'active' : ''
              }`}
            >

              <Icon size={19} />

              <span>{label}</span>

            </button>

          ))}

        </nav>


        {/* Sidebar footer */}

        <div className="sidebar-footer">

          <Globe size={18} />

          <div>

            <strong>
              Philippines · PHP
            </strong>

            <small>
              Frontend demo v1.0
            </small>

          </div>

        </div>

      </aside>


      {/* ======================================
          MAIN PANEL
          ====================================== */}

      <main className="main-panel">


        {/* ====================================
            TOP NAVIGATION BAR
            ==================================== */}

        <header className="topbar">


          {/* Desktop sidebar toggle */}

          {!isMobile && (

            <Button
              type="button"
              variant="ghost"
              className="desktop-sidebar-toggle px-2"
              onClick={() =>
                C(current => !current)
              }
              aria-label={
                collapsed
                  ? 'Expand sidebar'
                  : 'Collapse sidebar'
              }
              aria-expanded={!collapsed}
              aria-controls="main-sidebar"
              title={
                collapsed
                  ? 'Expand sidebar'
                  : 'Collapse sidebar'
              }
            >

              <PanelLeft size={19} />

            </Button>

          )}


          {/* Mobile hamburger menu */}

          {isMobile && (

            <Button
              type="button"
              variant="ghost"
              className="mobile-menu-btn px-2"
              onClick={() => M(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobile}
              aria-controls="main-sidebar"
              title="Open menu"
            >

              <Menu size={20} />

            </Button>

          )}


          {/* Header separator */}

          <span className="topbar-divider" />


          {/* Breadcrumb navigation */}

          <span className="hidden sm:inline text-slate-500">

            Workspace

          </span>

          <ChevronRight
            className="hidden sm:block text-slate-400"
            size={14}
          />

          <span className="font-medium">

            {page === 'rates'
              ? 'Rate Management'
              : 'Shipping Calculator'}

          </span>


          {/* ==================================
              HEADER RIGHT ACTIONS
              ================================== */}

          <div className="ml-auto flex items-center gap-3">

            <span className="text-xs text-slate-500 hidden md:block">

              Domestic freight

            </span>


            {/* Dark / Light Mode Toggle */}

            <button
              type="button"
              className="theme-toggle"
              onClick={toggleTheme}
              aria-label={
                theme === 'dark'
                  ? 'Switch to light mode'
                  : 'Switch to dark mode'
              }
              title={
                theme === 'dark'
                  ? 'Switch to light mode'
                  : 'Switch to dark mode'
              }
            >

              {theme === 'dark'
                ? <Sun size={18} />
                : <Moon size={18} />}

            </button>

          </div>

        </header>


        {/* ====================================
            PAGE CONTENT
            ==================================== */}

        <div className="content">


          {/* Browser storage warning */}

          {!stored && (

            <div
              role="alert"
              className="notice"
            >

              <AlertTriangle size={18} />

              Browser storage is unavailable.
              Changes may be lost on reload.

            </div>

          )}


          {/* Active page */}

          {page === 'rates' ? (

            <Rates
              data={data}
              setData={D}
              notify={notify}
            />

          ) : (

            <CalculatorPage
              data={data}
              notify={notify}
            />

          )}


          {/* Footer */}

          <footer>

            FreightWise · Smarter freight pricing ·
            Sample rates for demonstration only

          </footer>

        </div>

      </main>


      {/* ======================================
          TOAST NOTIFICATIONS
          ====================================== */}

      {toast && (

        <div
          role="status"
          className="toast"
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

          <span>
            {toast.message}
          </span>

          <button
            type="button"
            onClick={() => T(null)}
            aria-label="Dismiss notification"
          >

            <X size={16} />

          </button>

        </div>

      )}

    </div>
  )
}