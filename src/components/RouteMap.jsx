
import React, {
  useState,
  useRef,
  useEffect
} from 'react'

import { createPortal } from 'react-dom'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

import {
  MapPin,
  Route,
  X,
  ExternalLink,
  LoaderCircle
} from 'lucide-react'

import { getCoordinates } from '../data/coordinates.js'

const routeCache = new Map()

export default function RouteMap({
  origin,
  destination,
  location,
  rowHovered = false,
  enableRowHover = false
}) {
  const [open, setOpen] = useState(false)

  const [position, setPosition] = useState({
    top: 12,
    left: 12
  })

  const [distance, setDistance] = useState(null)
  const [duration, setDuration] = useState(null)
  const [loading, setLoading] = useState(false)
  const [fallback, setFallback] = useState(false)

  const triggerRef = useRef(null)
  const popupRef = useRef(null)
  const mapRef = useRef(null)
  const timerRef = useRef(null)
  const popupHoveredRef = useRef(false)
  const rowHoveredRef = useRef(rowHovered)

  const start = getCoordinates(origin)
  const end = getCoordinates(destination)

  // Position the floating map

  const updatePosition = () => {
    if (!triggerRef.current) return

    const anchor = enableRowHover
      ? triggerRef.current.closest("tr") || triggerRef.current
      : triggerRef.current

    const rect = anchor.getBoundingClientRect()

    const width = Math.min(
      380,
      window.innerWidth - 24
    )

    const height =
      popupRef.current?.offsetHeight || 430

    let left = triggerRef.current.getBoundingClientRect().left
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

  const closePreview = () => {
    clearTimeout(timerRef.current)
    popupHoveredRef.current = false
    setOpen(false)
  }

  const startHover = () => {
    clearTimeout(timerRef.current)

    timerRef.current = setTimeout(
      openPreview,
      400
    )
  }

  const delayClose = () => {
    clearTimeout(timerRef.current)

    timerRef.current = setTimeout(() => {
      if (!popupHoveredRef.current &&
          !(enableRowHover && rowHoveredRef.current)) {
        setOpen(false)
      }
    }, 300)
  }

  // Only the row's primary RouteMap receives rowHovered.
  useEffect(() => {
    rowHoveredRef.current = rowHovered
    if (!enableRowHover) return

    if (rowHovered) {
      startHover()
    } else {
      delayClose()
    }

    return () => clearTimeout(timerRef.current)
  }, [rowHovered, enableRowHover])

  // Initialize map and retrieve route

  useEffect(() => {
    if (!open || !start || !end || !mapRef.current) {
      return
    }

    let active = true

    const controller = new AbortController()

    const timeout = setTimeout(() => {
      controller.abort()
    }, 10000)

    setDistance(null)
    setDuration(null)
    setFallback(false)
    setLoading(true)

    const map = L.map(mapRef.current, {
      zoomControl: true,
      scrollWheelZoom: false,
      dragging: true
    })

    L.tileLayer(
      'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      {
        maxZoom: 19,
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      }
    ).addTo(map)

    // Origin marker

    const originIcon = L.divIcon({
      className: 'route-marker',
      html: `
        <div class="route-marker-pin origin-pin">
          A
        </div>
      `,
      iconSize: [28, 28],
      iconAnchor: [14, 14]
    })

    // Destination marker

    const destinationIcon = L.divIcon({
      className: 'route-marker',
      html: `
        <div class="route-marker-pin destination-pin">
          B
        </div>
      `,
      iconSize: [28, 28],
      iconAnchor: [14, 14]
    })

    L.marker(start, {
      icon: originIcon
    })
      .addTo(map)
      .bindTooltip('Origin: ' + origin)

    L.marker(end, {
      icon: destinationIcon
    })
      .addTo(map)
      .bindTooltip('Destination: ' + destination)

    map.fitBounds(
      L.latLngBounds([start, end]),
      {
        padding: [32, 32],
        maxZoom: 13
      }
    )

    // Draw the blue route line

    function drawRoute(points, approximate = false) {
      if (!active) return

      // White outline for better map visibility

      L.polyline(points, {
        color: '#ffffff',
        weight: 9,
        opacity: 0.85,
        dashArray: approximate ? '8 10' : undefined,
        interactive: false
      }).addTo(map)

      // Blue shipping route

      const line = L.polyline(points, {
        color: '#2563eb',
        weight: 6,
        opacity: 1,
        lineCap: 'round',
        lineJoin: 'round',
        dashArray: approximate ? '8 10' : undefined
      }).addTo(map)

      const bounds = line.getBounds()
      bounds.extend(start)
      bounds.extend(end)

      map.fitBounds(bounds, {
        padding: [30, 30],
        maxZoom: 14
      })
    }

    async function loadRoute() {
      const key = `${start.join(',')}-${end.join(',')}`

      try {
        let route = routeCache.get(key)

        if (!route) {
          const url =
            'https://router.project-osrm.org/route/v1/driving/' +
            `${start[1]},${start[0]};${end[1]},${end[0]}` +
            '?overview=full&geometries=geojson&steps=false'

          const response = await fetch(url, {
            signal: controller.signal
          })

          if (!response.ok) {
            throw new Error('Route unavailable')
          }

          const result = await response.json()

          if (
            result.code !== 'Ok' ||
            !result.routes?.length
          ) {
            throw new Error('No driving route found')
          }

          route = result.routes[0]

          if (routeCache.size >= 100) {
            routeCache.delete(
              routeCache.keys().next().value
            )
          }

          routeCache.set(key, route)
        }

        if (!active) return

        const points =
          route.geometry.coordinates.map(
            ([lng, lat]) => [lat, lng]
          )

        drawRoute(points)

        setDistance(route.distance / 1000)
        setDuration(route.duration / 60)

      } catch (error) {
        if (!active) return

        // Geographic connection only.
        // This is not an actual driving route.

        setFallback(true)

        drawRoute([start, end], true)

        const directDistance =
          L.latLng(start).distanceTo(L.latLng(end))

        setDistance(directDistance / 1000)
        setDuration(null)

      } finally {
        clearTimeout(timeout)

        if (active) {
          setLoading(false)
        }
      }
    }

    loadRoute()

    const frame = requestAnimationFrame(() => {
      map.invalidateSize()
      updatePosition()
    })

    return () => {
      active = false
      controller.abort()
      clearTimeout(timeout)
      cancelAnimationFrame(frame)
      map.remove()
    }

  }, [open, origin, destination])

  // Close preview outside the map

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
    if (open) updatePosition()
  }, [open, loading, fallback, distance])

  useEffect(() => {
    return () => clearTimeout(timerRef.current)
  }, [])

  const formatDuration = minutes => {
    const rounded = Math.round(minutes)
    const hours = Math.floor(rounded / 60)
    const remaining = rounded % 60

    return hours > 0
      ? `${hours} hr ${remaining} min`
      : `${remaining} min`
  }

  const fullMapUrl =
    'https://www.google.com/maps/dir/?api=1' +
    `&origin=${encodeURIComponent(origin + ', Philippines')}` +
    `&destination=${encodeURIComponent(destination + ', Philippines')}` +
    '&travelmode=driving'

  return (
    <>
      {/* Origin or destination table cell */}

      <button
        ref={triggerRef}
        type="button"
        className="location-map-trigger"
        aria-expanded={open}
        aria-label={
          `Preview route from ${origin} to ${destination}`
        }
        onPointerEnter={e => {
          if (!enableRowHover && e.pointerType === 'mouse') {
            startHover()
          }
        }}
        onPointerLeave={e => {
          if (!enableRowHover && e.pointerType === 'mouse') {
            delayClose()
          }
        }}
        onClick={() =>
          open ? closePreview() : openPreview()
        }
      >
        <MapPin size={14} />

        <span>{location || origin}</span>
      </button>

      {/* Floating route preview */}

      {open && createPortal(
        <div
          ref={popupRef}
          className="location-map-popup route-map-popup"
          role="region"
          aria-label="Shipping route preview"
          style={{
            top: position.top,
            left: position.left
          }}
          onPointerEnter={() => {
            popupHoveredRef.current = true
            clearTimeout(timerRef.current)
          }}
          onPointerLeave={e => {
            popupHoveredRef.current = false
            if (e.pointerType === 'mouse') {
              delayClose()
            }
          }}
        >

          {/* Preview header */}

          <div className="location-map-header">

            <div className="location-map-heading">
              <div className="location-map-icon">
                <Route size={19} />
              </div>

              <div>
                <strong>Shipping Route</strong>
                <small>
                  Philippines domestic freight
                </small>
              </div>
            </div>

            <button
              type="button"
              className="location-map-close"
              onClick={closePreview}
              aria-label="Close route preview"
            >
              <X size={17} />
            </button>

          </div>

          {/* Route origin and destination */}

          <div className="route-map-locations">

            <div className="route-location-row">
              <span className="route-dot blue-dot" />

              <div>
                <small>Origin</small>
                <strong>{origin}</strong>
              </div>
            </div>

            <div className="route-connector" />

            <div className="route-location-row">
              <span className="route-dot teal-dot" />

              <div>
                <small>Destination</small>
                <strong>{destination}</strong>
              </div>
            </div>

          </div>

          {/* Leaflet map */}

          {start && end ? (
            <div className="route-map-wrapper">

              <div
                ref={mapRef}
                className="route-leaflet-map"
              />

              {loading && (
                <div className="route-loading">
                  <LoaderCircle
                    size={15}
                    className="animate-spin"
                  />
                  Loading route...
                </div>
              )}

            </div>
          ) : (
            <div className="location-map-empty">
              <MapPin size={28} />

              <p>Route preview unavailable.</p>

              <small>
                Coordinates are missing for one or
                both locations.
              </small>
            </div>
          )}

          {/* Distance and estimated duration */}

          <div className="route-map-details">

            {start && end && distance !== null && (
              <div className="route-map-stats">

                <div>
                  <small>
                    {fallback
                      ? 'Straight-line distance'
                      : 'Route distance'}
                  </small>

                  <strong>
                    {distance.toLocaleString(
                      'en-PH',
                      {
                        maximumFractionDigits: 1
                      }
                    )} km
                  </strong>
                </div>

                <div>
                  <small>
                    Estimated driving time
                  </small>

                  <strong>
                    {duration !== null
                      ? formatDuration(duration)
                      : 'Unavailable'}
                  </strong>
                </div>

              </div>
            )}

            {start && end && fallback && (
              <p className="route-map-warning">
                Driving route unavailable. The dashed
                line represents a geographic connection
                only, not an actual shipping route.
              </p>
            )}

            {start && end && !fallback && duration !== null && (
              <p className="route-map-disclaimer">
                Indicative driving route. Actual cargo
                routes and delivery times may vary.
              </p>
            )}

            <a
              href={fullMapUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="location-map-link"
            >
              <ExternalLink size={14} />
              View full route
            </a>

          </div>

        </div>,
        document.body
      )}
    </>
  )
}
