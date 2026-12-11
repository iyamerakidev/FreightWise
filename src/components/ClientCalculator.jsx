import React, { useEffect, useState } from 'react'
import { Users, Calculator, ShieldCheck, Sparkles, Info, WandSparkles } from 'lucide-react'
import { Button, Card, Field, Select } from './ui.jsx'
import CalculatorPage from './CalculatorPage.jsx'
import SmartRecommendations from './SmartRecommendations.jsx'
import { demoShipment, eligibleTables } from '../lib/workspace.js'
import { strategies } from '../lib/pricing.js'

export default function ClientCalculator({ workspace, notify, initialClient = '', copilotSuggestion, consumeSuggestion }) {
  const [clientId, C] = useState(initialClient)
  const [rateType, T] = useState('')
  const [rateTableId, R] = useState('')
  const [shipment, SH] = useState(null)
  const [initialShipment, IS] = useState(null)
  const fillShipment = details => {
    C(details.clientId)
    T(details.rateType)
    R(details.rateTableId)
    SH(null)
    IS({ ...details })
  }
  useEffect(() => {
    if (copilotSuggestion?.type !== 'shipping') return
    fillShipment(copilotSuggestion.data)
    consumeSuggestion(null)
  }, [copilotSuggestion, consumeSuggestion])
  const activeClients = workspace.clients.filter(c => c.status === 'active')
  const selectedClient = activeClients.find(c => c.id === clientId)
  const availableTables = selectedClient && rateType
    ? eligibleTables(workspace, clientId, rateType) : []
  const selected = availableTables.find(t => t.id === rateTableId)
  const calculatorKey = selected ? JSON.stringify([clientId, rateType, selected.id, selected.version]) : ''
  const comparison = selected && shipment?.key === calculatorKey ? shipment.details : null
  const resetComparison = () => SH(null)
  const handleCalculated = details => {
    if (!selected) return
    SH({ key: calculatorKey, details: {
      ...details, clientId, rateType, rateTableId: selected.id,
      freightMode: selected.freightMode, serviceMode: selected.serviceMode
    } })
    notify('Shipping calculated and eligible rates compared.')
  }
  return <>
    <div className="page-heading"><div>
      <div className="eyebrow">CLIENT-BASED FREIGHT ESTIMATION</div>
      <h1>Shipping Calculator</h1>
      <p>Calculate shipping charges using applicable client pricing agreements.</p>
    </div></div>
    <Card className="fw-panel">
      <div className="fw-actions fw-between">
        <div className="fw-inline"><Users size={24}/><div><h2>Pricing Configuration</h2><p>Select a client and applicable rate table.</p></div></div>
        <Button variant="outline" onClick={() => {
          if ((clientId || rateType || rateTableId) && !window.confirm('Replace the pricing selection and shipment details with fictional demo data?')) return
          const demo = demoShipment(workspace, 'minimum', rateType || 'all', clientId) ||
            demoShipment(workspace, 'minimum', 'all', clientId)
          if (!demo) { notify('No eligible rate has a configured demo shipment.', true); return }
          fillShipment(demo)
          notify('Demo shipment loaded. Review it before calculating.')
        }}><WandSparkles size={16}/> Auto-Fill Demo</Button>
      </div>
      <div className="grid gap-4 mt-5 md:grid-cols-3">
        <Field label="Client" required>
          <Select value={clientId} aria-label="Client" onChange={e => { C(e.target.value); T(''); R(''); SH(null); IS(null) }}>
            <option value="">Select client</option>
            {activeClients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          {!activeClients.length && <p className="fw-danger text-xs mt-2">Create or activate a client first.</p>}
        </Field>
        <Field label="Rate Type" required>
          <Select value={rateType} aria-label="Rate Type" disabled={!selectedClient} onChange={e => { T(e.target.value); R(''); SH(null); IS(null) }}>
            <option value="">Select rate type</option><option value="publish">Publish Rates</option><option value="custom">Custom Rates</option>
          </Select>
        </Field>
        <Field label="Rates" required>
          <Select value={rateTableId} aria-label="Rates" disabled={!selectedClient || !rateType || !availableTables.length} onChange={e => { R(e.target.value); SH(null); IS(null) }}>
            <option value="">Select rate table</option>
            {availableTables.map(t => <option key={t.id} value={t.id}>{t.chargeCode || t.code} · {t.name}</option>)}
          </Select>
          {selectedClient && rateType && !availableTables.length && <p className="fw-danger text-xs mt-2">No eligible rate tables available.</p>}
        </Field>
      </div>
      {selected && <div className="fw-notice mt-4"><ShieldCheck size={18}/><div><strong>{selected.chargeCode || selected.code} · {selected.name}</strong><p>{selected.freightMode || 'Unclassified'} · {selected.serviceMode || 'Unclassified'} · {selected.chargeBasis || 'KG (legacy)'} · {selected.pricingOption || 'Unclassified'} · Version {selected.version}</p></div></div>}
    </Card>
    {selected ? <>
      <CalculatorPage key={calculatorKey} clientName={selectedClient.name} chargeCode={selected.chargeCode || selected.code} data={selected.pricing} initialShipment={initialShipment} pricingOption={selected.pricingOption} freightMode={selected.freightMode} serviceMode={selected.serviceMode} enableComparison notify={notify} onCalculated={handleCalculated} onReset={resetComparison}/>
      <Card className="fw-panel mt-6">
        <div className="fw-inline"><Sparkles size={24} className="fw-success"/><div><h2>Smart Rate Comparison</h2><p>Automatically compare eligible pricing agreements using the same shipment details.</p></div></div>
        {comparison ? <>
          <div className="fw-notice mt-4"><ShieldCheck size={18}/> Shipment details synchronized with the Shipping Calculator.</div>
          <div className="smart-shipment-grid">
            {[
              ['Client', selectedClient.name],
              ['Pricing Strategy', strategies[comparison.strategy]],
              ['Origin', comparison.origin],
              ['Destination', comparison.destination],
              [comparison.chargeBasis === 'CBM' ? 'Cargo Volume' : 'Shipment Weight', `${comparison.quantity ?? comparison.weight} ${comparison.chargeBasis === 'CBM' ? 'CBM' : 'kg'}`]
            ].map(([label,value]) => <div key={label} className="smart-shipment-item"><span>{label}</span><strong>{value}</strong></div>)}
          </div>
          <div className="mt-5"><SmartRecommendations workspace={workspace} shipment={comparison}/></div>
          <div className="fw-notice mt-4"><Info size={17}/> Recommendations are for comparison only. Your shipping estimate remains based on the selected rate table.</div>
        </> : <div className="smart-empty"><div className="smart-empty-icon"><Sparkles size={30}/></div><h3>Awaiting Shipping Calculation</h3><p>Complete shipment details and click Calculate Shipping to compare eligible rates automatically.</p></div>}
      </Card>
    </> : <Card className="fw-panel"><div className="empty"><div className="empty-icon"><Calculator size={32}/></div><h3>Select Pricing Configuration</h3><p>Choose a client, rate type and applicable rate table to begin.</p></div></Card>}
  </>
}
