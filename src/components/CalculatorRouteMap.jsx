import React, { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { MapPin, Route, ExternalLink } from 'lucide-react'
import { getCoordinates } from '../data/coordinates.js'

const cache = new Map()

export default function CalculatorRouteMap({ origin, destination, freightMode }) {
  const mapRef = useRef(null)
  const [info, setInfo] = useState(null)
  const start = getCoordinates(origin)
  const end = getCoordinates(destination)
  const ready = Boolean(origin && destination && start && end)
  const endpointOnly = ['AIR', 'SEA'].includes(freightMode)
  const key = JSON.stringify([origin, destination, endpointOnly])
  const current = info?.key === key ? info : null

  useEffect(() => {
    if (!mapRef.current || !ready) return
    let active = true
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 10000)
    const map = L.map(mapRef.current, { scrollWheelZoom: false })
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(map)
    const marker = (point, label, cls, name) => {
      const icon = L.divIcon({ className: 'route-marker', html: `<div class="route-marker-pin ${cls}">${label}</div>`, iconSize: [28, 28], iconAnchor: [14, 14] })
      const tooltip = document.createElement('span')
      tooltip.textContent = name
      L.marker(point, { icon }).addTo(map).bindTooltip(tooltip)
    }
    marker(start, 'A', 'origin-pin', `Origin: ${origin}`)
    marker(end, 'B', 'destination-pin', `Destination: ${destination}`)
    const fit = bounds => map.fitBounds(bounds, { padding: [30, 30], maxZoom: 13, animate: false })
    fit(L.latLngBounds([start, end]))
    let routeBounds = L.latLngBounds([start, end])
    const resize = () => { map.invalidateSize(); fit(routeBounds) }
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null
    observer?.observe(mapRef.current)
    const frame = requestAnimationFrame(resize)
    const draw = (points, approximate) => {
      const options = { dashArray: approximate ? '8 10' : undefined, interactive: false }
      L.polyline(points, { ...options, color: '#fff', weight: 9 }).addTo(map)
      const line = L.polyline(points, { ...options, color: '#2563eb', weight: 6 }).addTo(map)
      routeBounds = line.getBounds().extend(start).extend(end)
      fit(routeBounds)
    }
    async function load() {
      setInfo({ key, loading: true })
      try {
        if (endpointOnly) {
          draw([start, end], true)
          setInfo({ key, distance: L.latLng(start).distanceTo(L.latLng(end)) / 1000, fallback: true })
          return
        }
        if (start[0] === end[0] && start[1] === end[1]) {
          setInfo({ key, distance: 0, duration: 0, same: true })
          return
        }
        let route = cache.get(key)
        if (!route) {
          const url = `https://router.project-osrm.org/route/v1/driving/${start[1]},${start[0]};${end[1]},${end[0]}?overview=full&geometries=geojson&steps=false`
          const response = await fetch(url, { signal: controller.signal })
          if (!response.ok) throw new Error('Routing unavailable')
          const result = await response.json()
          route = result.routes?.[0]
          if (result.code !== 'Ok' || !route?.geometry?.coordinates?.length) throw new Error('No route')
          if (cache.size >= 100) cache.delete(cache.keys().next().value)
          cache.set(key, route)
        }
        if (!active) return
        draw(route.geometry.coordinates.map(([lng, lat]) => [lat, lng]), false)
        setInfo({ key, distance: route.distance / 1000, duration: route.duration / 60 })
      } catch {
        if (!active) return
        draw([start, end], true)
        setInfo({ key, distance: L.latLng(start).distanceTo(L.latLng(end)) / 1000, fallback: true })
      } finally { clearTimeout(timeout) }
    }
    load()
    return () => { active = false; controller.abort(); clearTimeout(timeout); cancelAnimationFrame(frame); observer?.disconnect(); map.remove() }
  }, [origin, destination, ready, key, endpointOnly])

  const minutes = Math.round(current?.duration ?? 0)
  const time = `${Math.floor(minutes / 60) ? `${Math.floor(minutes / 60)} hr ` : ''}${minutes % 60} min`
  const fullMap = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origin + ', Philippines')}&destination=${encodeURIComponent(destination + ', Philippines')}&travelmode=driving`
  return <section className="calculator-route-map">
    <div className="calculator-route-heading"><Route size={20}/><div><h2>Shipping Route</h2><p>Indicative route based on selected locations.</p></div></div>
    {!origin || !destination ? <div className="location-map-empty"><MapPin size={26}/><p>Select an origin and destination to preview the route.</p></div> : <>
      <div className="calculator-route-endpoints"><span><MapPin size={15}/>{origin}</span><i aria-hidden="true"/><span><MapPin size={15}/>{destination}</span></div>
      {ready ? <div className="route-map-wrapper"><div ref={mapRef} className="route-leaflet-map calculator-leaflet-map"/>{(!current || current.loading) && <div className="route-loading" role="status">Loading route…</div>}</div> : <div className="location-map-empty"><MapPin size={26}/><p>Coordinates unavailable for this route.</p></div>}
      <div className="route-map-details">
        {ready && current && !current.loading && <><div className="route-map-stats"><div><small>{current.fallback ? 'Straight-line distance' : 'Route distance'}</small><strong>{current.distance.toLocaleString('en-PH', { maximumFractionDigits: 1 })} km</strong></div>{!endpointOnly && <div><small>Estimated driving time</small><strong>{current.fallback ? 'Unavailable' : time}</strong></div>}</div>
        <p className={current.fallback ? 'route-map-warning' : 'route-map-disclaimer'}>{endpointOnly ? 'Dashed line shows the geographic connection between the configured endpoints.' : current.same ? 'Both selections use the same approximate reference point.' : current.fallback ? 'Driving route unavailable. Dashed line shows geographic connection only.' : 'Indicative driving route; actual freight routes and delivery times may vary.'}</p></>}
        {!endpointOnly && <a className="location-map-link" href={fullMap} target="_blank" rel="noopener noreferrer"><ExternalLink size={14}/> View full route</a>}
      </div>
    </>}
  </section>
}
