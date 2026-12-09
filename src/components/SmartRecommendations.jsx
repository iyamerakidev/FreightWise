
import React from 'react'

import {
  Sparkles,
  CheckCircle2,
  ArrowRight
} from 'lucide-react'

import { Card } from './ui.jsx'

import { money } from '../lib/pricing.js'

import {
  recommendRates,
  rateTypes
} from '../lib/workspace.js'

export default function SmartRecommendations({
  workspace,
  shipment
}) {
  const recommendations = recommendRates(
    workspace,
    shipment
  )

  if (!recommendations.length) {
    return (
      <Card className="fw-panel">
        <h2>Smart Rate Recommendations</h2>
        <p>No eligible rates support this shipment.</p>
      </Card>
    )
  }

  const best = recommendations[0]

  const published = recommendations.find(
    r => r.rateType === 'publish'
  )

  const savings = published
    ? published.total - best.total
    : null

  return (
    <Card className="fw-panel">
      <div className="fw-inline">
        <Sparkles size={23} />

        <div>
          <h2>Smart Rate Recommendations</h2>

          <p>
            {recommendations.length} eligible
            pricing agreements found.
          </p>
        </div>
      </div>

      <div className="fw-notice mt-4">
        {shipment.origin}

        <ArrowRight size={15} />

        {shipment.destination}

        · {shipment.weight} kg
      </div>

      <div className="fw-stack mt-4">
        {recommendations.map((r, index) => (
          <div
            key={r.rateTableId}
            className={`fw-recommendation ${
              index === 0 ? 'best' : ''
            }`}
          >
            <div>
              <strong>{r.rateTableName}</strong>

              <p>
                {r.rateCode} · {rateTypes[r.rateType]}
              </p>

              {index === 0 && (
                <div className="fw-inline fw-success mt-2">
                  <CheckCircle2 size={15} />
                  Lowest eligible freight charge
                </div>
              )}
            </div>

            <strong className="fw-price">
              {money(r.total)}
            </strong>
          </div>
        ))}
      </div>

      {savings !== null && (
        <div className="fw-stats mt-4">
          <div className="fw-summary">
            <span>Potential Savings</span>

            <strong>{money(savings)}</strong>
          </div>

          <div className="fw-summary">
            <span>Compared with lowest published rate</span>

            <strong>
              {published.total > 0
                ? (savings / published.total * 100).toFixed(2)
                : '0.00'}%
            </strong>
          </div>
        </div>
      )}

      <p className="fw-muted mt-4">
        Recommendations are informational only.
        Your selected rate table remains unchanged.
      </p>
    </Card>
  )
}
