import React, { useMemo, useRef, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { Bot, X, WandSparkles, Send, Check } from 'lucide-react'
import { Button, Field, Input } from './ui.jsx'
import { demoShipment, eligibleTables } from '../lib/workspace.js'
import { inspectRateTable } from '../lib/rateResolution.js'
import { money, strategies } from '../lib/pricing.js'
import {
  copilotErrors, diagnosticReferences, matchCopilotShipment, prepareChargeCode,
  prioritizeFindings, validateCopilotResponse
} from '../lib/copilot.js'

const features = [['charge-code', 'Charge code'], ['shipping', 'Shipping'], ['diagnostics', 'Diagnostics']]

function samplePrompt(feature, workspace) {
  if (feature === 'charge-code') return 'Create a publish rate for SEA, Door to Port, CBM, Fixed Bracket Pricing, identifier BULK.'
  if (feature === 'diagnostics') return 'Explain the findings and suggest what I should review first.'
  const shipment = demoShipment(workspace)
  if (!shipment) return 'May shipment from Manila to Pampanga, 45 kg. Help me choose a published rate.'
  const client = workspace.clients.find(item => item.id === shipment.clientId)
  const table = eligibleTables(workspace, client.id, shipment.rateType).find(rate => rate.id === shipment.rateTableId)
  const quantity = shipment.cbm ? `${shipment.cbm} CBM` : `${shipment.weight} kg`
  return `May shipment si ${client.code} from ${shipment.origin} to ${shipment.destination}, ${quantity}. Use ${table.chargeCode || table.code} and ${strategies[shipment.strategy]}.`
}

function DiagnosticAnswer({ result, issues, references }) {
  const explanations = new Map(result?.priorities.map(item => [item.findingId, item]))
  return <>
    <p>{result?.summary || (issues.length
      ? `${issues.length} findings match the current scope. Review blocking errors first.`
      : 'No findings match the current scope.')}</p>
    {references.length > 0 && <ol className="list-decimal pl-5 space-y-3 mt-3">
      {references.map(reference => {
        const issue = issues[reference.id - 1]
        const explanation = explanations.get(reference.id)
        return <li key={reference.id}>
          <strong>{reference.severity === 'error' ? 'Blocking error' : 'Warning'} · {reference.category}</strong>
          <p>{issue.message}</p>
          {Number.isFinite(issue.suggestedRate) && <p>Suggested draft rate {money(issue.suggestedRate)} per {issue.unit || 'kg'}.</p>}
          {explanation && <p>{explanation.explanation}</p>}
          <p>{explanation?.correction || reference.correction}</p>
        </li>
      })}
    </ol>}
  </>
}

export default function FreightWiseCopilot({ workspace, onApply, diagnosticFindings }) {
  const [open, setOpen] = useState(false)
  const [feature, setFeature] = useState('charge-code')
  const [prompt, setPrompt] = useState('')
  const [answer, setAnswer] = useState(null)
  const [busy, setBusy] = useState(false)
  const [accessToken, setAccessToken] = useState('')
  const [externalProcessing, setExternalProcessing] = useState(false)
  const pending = useRef(false)
  const findings = useMemo(() => open && feature === 'diagnostics' ? prioritizeFindings(diagnosticFindings ??
    workspace.rateTables.flatMap(table => inspectRateTable(table, 'latest', workspace.rateTables))) : [],
    [diagnosticFindings, feature, open, workspace.rateTables])

  const run = async () => {
    const input = prompt.trim()
    if (input.length < 2 || pending.current) return
    const references = feature === 'diagnostics' ? diagnosticReferences(findings) : []
    const review = { findings, references }
    const fallback = reason => setAnswer({ source: 'Rule-based fallback', reason, ...review })
    const token = accessToken.trim()

    if (!externalProcessing) return fallback()
    if (!token) return fallback('Enter your Copilot access token to use Gemini.')
    if (feature === 'diagnostics' && !references.length) return fallback()

    pending.current = true
    setBusy(true)
    setAnswer(null)
    const controller = new AbortController()
    const { signal } = controller
    const timeout = setTimeout(() => controller.abort(), 40_000)
    try {
      const context = feature === 'diagnostics' ? { findings: references } : {}
      const response = await fetch('/api/copilot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ feature, text: input, context }),
        signal,
        redirect: 'error'
      })
      const data = await response.json().catch(error => {
        if (signal.aborted) throw error
        return null
      })
      if (!response.ok) {
        if (typeof data?.code === 'string' && Object.hasOwn(copilotErrors, data.code)) {
          return fallback(copilotErrors[data.code])
        }
        if (response.status === 404 || response.status === 405) {
          return fallback('The Copilot API is missing from this server. For local testing, open the URL printed by Vercel Dev.')
        }
        return fallback('The Copilot API returned an unexpected error. Check the server and try again.')
      }
      if (data?.fallback !== false || !validateCopilotResponse(feature, data.result, references)) {
        return fallback('The Copilot API returned an invalid response. Try again.')
      }
      setAnswer({ source: 'Gemini', result: data.result, ...review })
    } catch {
      fallback(signal.aborted
        ? 'The Copilot API took too long to respond. Try again.'
        : 'Could not connect to the Copilot API. Check the server connection and try again.')
    } finally {
      clearTimeout(timeout)
      pending.current = false
      setBusy(false)
    }
  }

  const charge = feature === 'charge-code' && answer?.result ? prepareChargeCode(workspace, answer.result) : null
  const shipping = feature === 'shipping' && answer?.result ? matchCopilotShipment(workspace, answer.result) : null

  const apply = (type, data) => {
    const target = type === 'rate' ? 'rate form' : 'Shipping Calculator'
    if (!window.confirm(`Apply the reviewed suggestion to the ${target}? This replaces any current form inputs.`)) return
    onApply(type, data)
    setOpen(false)
  }

  return <Dialog.Root open={open} onOpenChange={setOpen}>
    <Dialog.Trigger asChild>
      <Button className="copilot-trigger"><Bot size={18}/> FreightWise Copilot</Button>
    </Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="copilot-backdrop">
        <Dialog.Content className="copilot-panel">
          <header>
            <div>
              <Dialog.Title><strong><Bot size={18}/> FreightWise Copilot</strong></Dialog.Title>
              <Dialog.Description>Review suggestions before applying them.</Dialog.Description>
            </div>
            <Dialog.Close aria-label="Close Copilot"><X size={19}/></Dialog.Close>
          </header>
          <nav aria-label="Copilot features">{features.map(([value, label]) => (
            <button type="button" className={feature === value ? 'active' : ''} key={value}
              aria-pressed={feature === value} disabled={busy}
              onClick={() => { setFeature(value); setAnswer(null) }}>{label}</button>
          ))}</nav>
          <Field label="Copilot access token">
            <Input type="password" autoComplete="off" value={accessToken} onChange={event => setAccessToken(event.target.value)}/>
          </Field>
          <label className="copilot-consent">
            <input type="checkbox" checked={externalProcessing} onChange={event => setExternalProcessing(event.target.checked)}/>
            Send this prompt to Gemini. Use fictional or authorized data. Diagnostics send only issue categories and correction guidance.
          </label>
          <Button variant="outline" disabled={busy} onClick={() => {
            if (prompt.trim() && !window.confirm('Replace the current prompt with a sample?')) return
            setPrompt(samplePrompt(feature, workspace))
            setAnswer(null)
          }}><WandSparkles size={16}/> Auto-Fill Sample Prompt</Button>
          <label className="copilot-prompt-label" htmlFor="copilot-prompt">Describe what you need</label>
          <textarea id="copilot-prompt" value={prompt} maxLength={3000} disabled={busy}
            onChange={event => { setPrompt(event.target.value); setAnswer(null) }} placeholder="English or Taglish"/>
          <Button disabled={busy || prompt.trim().length < 2} onClick={run} aria-busy={busy}>
            {busy ? 'Thinking…' : <><Send size={15}/> Ask Copilot</>}
          </Button>
          {answer && <article className="copilot-answer" aria-live="polite">
            <strong>{answer.source}</strong>
            {answer.reason && <p>{answer.reason}</p>}
            {feature === 'diagnostics' && <DiagnosticAnswer result={answer.result}
              issues={answer.findings} references={answer.references}/>}
            {feature === 'charge-code' && (charge ? <>
              <dl className="fw-stack mt-2">
                {[
                  ['Charge Code', charge.chargeCode], ['Freight Mode', charge.freightMode],
                  ['Service Mode', charge.serviceMode], ['Charge Basis', charge.chargeBasis],
                  ['Pricing Option', charge.pricingOption], ['Rate Type', charge.rateType === 'custom' ? 'Custom' : 'Publish']
                ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || 'Needs clarification'}</dd></div>)}
              </dl>
              {charge.questions.length > 0 && <p>Please clarify. {charge.questions.join(' ')}</p>}
              {charge.valid && <Button onClick={() => apply('rate', charge)}><Check size={15}/> Apply to Rate Form</Button>}
            </> : <p>In Create New Rate, select the freight mode, service mode, charge basis, and pricing option. The form generates and validates the charge code.</p>)}
            {feature === 'shipping' && (shipping ? <>
              <p>Matched rate {shipping.match?.table.chargeCode || shipping.match?.table.code || 'needs clarification'}.</p>
              {shipping.match && <p>{shipping.match.form.origin} → {shipping.match.form.destination} · {strategies[shipping.match.form.strategy]}</p>}
              {shipping.questions.length > 0 && <p>{shipping.questions.join(' ')}</p>}
              {shipping.valid && <Button onClick={() => apply('shipping', shipping.match.form)}><Check size={15}/> Apply to Calculator</Button>}
            </> : <p>Select an active client and an eligible rate in the Shipping Calculator. Enter the configured route and the shipment’s weight or volume.</p>)}
          </article>}
        </Dialog.Content>
      </Dialog.Overlay>
    </Dialog.Portal>
  </Dialog.Root>
}
