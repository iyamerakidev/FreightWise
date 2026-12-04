
import React, {
  useState,
  useRef,
  useEffect,
  useId
} from 'react'

import { createPortal } from 'react-dom'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

import {
  MapPin,
  ExternalLink,
  Map,
  X
} from 'lucide-react'

import { getCoordinates } from '../data/coordinates.js'
import { locationByName, zones } from '../data/locations.js'

export default function LocationMap({ location }) {
  const [open, setOpen] = useState(false)
  const [position, setPosition] = useState({
    top: 0,
    left: 0
  })

  const triggerRef = useRef(null)
  const popupRef = useRef(null)
  const mapRef = useRef(null)
  const timerRef = useRef(null)
  const leafletRef = useRef(null)
  const popupId = useId()

  const coords = getCoordinates(location)
  const locationData = locationByName(location)

  const isZone = zones.includes(location)

  const zone = isZone
    ? location
    : locationData?.zone || 'Philippines'

  const zoom = isZone
    ? location === 'Metro Manila' ? 11 : 6
    : 10

  // Position the floating card outside the table
  const updatePosition = () => {
    if (!triggerRef.current) return

    const rect =
      triggerRef.current.getBoundingClientRect()

    const width = Math.min(
      340,
      window.innerWidth - 24
    )

    const height =
      popupRef.current?.offsetHeight || 330

    let left = rect.left
    let top = rect.bottom + 8

    if (left + width > window.innerWidth - 12) {
      left = window.innerWidth - width - 12
    }

    if (
      top + height > window.innerHeight - 12 &&
      rect.top > height + 12
    ) {
      top = rect.top - height - 8
    }

    setPosition({
      left: Math.max(12, left),
      top: Math.max(
        12,
        Math.min(
          top,
          window.innerHeight - height - 12
        )
      )
    })
  }

  const openPreview = () => {
    clearTimeout(timerRef.current)

    updatePosition()
    setOpen(true)
  }

  const startHover = () => {
    clearTimeout(timerRef.current)

    timerRef.current = setTimeout(() => {
      openPreview()
    }, 350)
  }

  const closePreview = () => {
    clearTimeout(timerRef.current)
    setOpen(false)
  }

  const delayClose = () => {
    clearTimeout(timerRef.current)

    timerRef.current = setTimeout(() => {
      setOpen(false)
    }, 220)
  }

  // Initialize Leaflet only when the preview is open
  useEffect(() => {
    if (!open || !coords || !mapRef.current) {
      return
    }

    const map = L.map(mapRef.current, {
      zoomControl: true,
      scrollWheelZoom: false,
      dragging: true,
      attributionControl: true
    }).setView(coords, zoom)

    leafletRef.current = map

    L.tileLayer(
      'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      {
        maxZoom: 19,
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      }
    ).addTo(map)

    // Custom marker to avoid missing Leaflet icon assets
    const markerIcon = L.divIcon({
      className: 'freight-map-marker',
      html: '<div class="freight-marker-dot"></div>',
      iconSize: [20, 20],
      iconAnchor: [10, 10]
    })

    L.marker(coords, {
      icon: markerIcon
    }).addTo(map)

    const frame = requestAnimationFrame(() => {
      map.invalidateSize()
      updatePosition()
    })

    return () => {
      cancelAnimationFrame(frame)
      map.remove()
      leafletRef.current = null
    }
  }, [open, location, zoom])

  // Close when clicking outside, pressing Escape,
  // resizing the window, or scrolling the table
  useEffect(() => {
    if (!open) return

    const handleOutside = event => {
      if (
        !triggerRef.current?.contains(event.target) &&
        !popupRef.current?.contains(event.target)
      ) {
        closePreview()
      }
    }

    const handleEscape = event => {
      if (event.key === 'Escape') {
        closePreview()
        triggerRef.current?.focus()
      }
    }

    const handleScroll = event => {
      if (!popupRef.current?.contains(event.target)) {
        closePreview()
      }
    }

    document.addEventListener(
      'pointerdown',
      handleOutside
    )

    document.addEventListener(
      'keydown',
      handleEscape
    )

    window.addEventListener(
      'resize',
      updatePosition
    )

    window.addEventListener(
      'scroll',
      handleScroll,
      true
    )

    return () => {
      document.removeEventListener(
        'pointerdown',
        handleOutside
      )

      document.removeEventListener(
        'keydown',
        handleEscape
      )

      window.removeEventListener(
        'resize',
        updatePosition
      )

      window.removeEventListener(
        'scroll',
        handleScroll,
        true
      )
    }
  }, [open])

  useEffect(() => {
    return () => clearTimeout(timerRef.current)
  }, [])

  const fullMapUrl = coords
    ? `https://www.openstreetmap.org/?mlat=${coords[0]}&mlon=${coords[1]}#map=${zoom}/${coords[0]}/${coords[1]}`
    : `https://www.openstreetmap.org/search?query=${encodeURIComponent(location + ', Philippines')}`

  return (
    <>
      {/* Location name in the table */}

      <button
        ref={triggerRef}
        type="button"
        className="location-map-trigger"
        aria-label={`Preview map of ${location}`}
        aria-expanded={open}
        aria-controls={open ? popupId : undefined}
        onPointerEnter={event => {
          if (event.pointerType === 'mouse') {
            startHover()
          }
        }}
        onPointerLeave={event => {
          if (event.pointerType === 'mouse') {
            delayClose()
          }
        }}
        onClick={() => {
          if (open) {
            closePreview()
          } else {
            openPreview()
          }
        }}
      >
        <MapPin size={14} />

        <span>{location}</span>
      </button>

      {/* Floating map preview */}

      {open && createPortal(
        <div
          id={popupId}
          ref={popupRef}
          className="location-map-popup"
          role="region"
          aria-label={`Map of ${location}`}
          style={{
            top: position.top,
            left: position.left
          }}
          onPointerEnter={() => {
            clearTimeout(timerRef.current)
          }}
          onPointerLeave={event => {
            if (event.pointerType === 'mouse') {
              delayClose()
            }
          }}
        >
          {/* Header */}

          <div className="location-map-header">
            <div className="location-map-heading">
              <div className="location-map-icon">
                <MapPin size={19} />
              </div>

              <div>
                <strong>{location}</strong>
                <small>Philippines</small>
              </div>
            </div>

            <button
              type="button"
              className="location-map-close"
              onClick={closePreview}
              aria-label="Close map preview"
            >
              <X size={17} />
            </button>
          </div>

          {/* Interactive map */}

          {coords ? (
            <div
              ref={mapRef}
              className="location-leaflet-map"
            />
          ) : (
            <div className="location-map-empty">
              <Map size={28} />

              <p>Map preview unavailable.</p>

              <small>
                Open the full map to search this location.
              </small>
            </div>
          )}

          {/* Location information */}

          <div className="location-map-details">

            <div className="location-map-detail-row">
              <span>Shipping zone</span>
              <strong>{zone}</strong>
            </div>

            <div className="location-map-detail-row">
              <span>Country</span>
              <strong>Philippines</strong>
            </div>

            {coords && (
              <div className="location-map-detail-row">
                <span>Approx. coordinates</span>

                <strong>
                  {coords[0].toFixed(4)},
                  {' '}
                  {coords[1].toFixed(4)}
                </strong>
              </div>
            )}

            <a
              href={fullMapUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="location-map-link"
            >
              <ExternalLink size={14} />
              View full map
            </a>

          </div>
        </div>,
        document.body
      )}
    </>
  )
}
