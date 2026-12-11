import { cargoVolume } from './pricing.js'

export const cargoUnits = { cm: 'Centimeters', m: 'Meters', in: 'Inches' }
const centimeters = { cm: 1, m: 100, in: 2.54 }
export const cargoDimensions = ['length', 'width', 'height']

export function cargoInput(group, field, unit) {
  const value = group[field]
  if (field === 'quantity' || value === '') return value
  if (group.entered?.[field]?.unit === unit) return group.entered[field].value
  return String(value / centimeters[unit])
}

export function cargoReducer(groups, action) {
  switch (action.type) {
    case 'replace':
      return action.groups
    case 'add':
      return [...groups, { id: action.id, length: '', width: '', height: '', quantity: '1' }]
    case 'duplicate': {
      const index = groups.findIndex(group => group.id === action.source)
      return [
        ...groups.slice(0, index + 1),
        { ...groups[index], id: action.id },
        ...groups.slice(index + 1)
      ]
    }
    case 'remove':
      return groups.length > 1 ? groups.filter(group => group.id !== action.id) : groups
    case 'edit': {
      const { field, value } = action
      // Store dimensions in centimeters so switching display units cannot move a bracket boundary.
      const normalized = field === 'quantity' || value === '' ? value : Number(value) * centimeters[action.unit]
      return groups.map(group => group.id === action.id ? {
        ...group,
        [field]: normalized,
        entered: { ...group.entered, [field]: { unit: action.unit, value } }
      } : group)
    }
    default:
      return groups
  }
}

export function cargoGroupErrors(group) {
  const errors = {}
  for (const dimension of cargoDimensions) {
    if (!Number.isFinite(group[dimension]) || group[dimension] <= 0) {
      errors[dimension] = 'Enter a dimension greater than zero.'
    }
  }
  if (!Number.isSafeInteger(Number(group.quantity)) || Number(group.quantity) < 1) {
    errors.quantity = 'Enter a positive whole-number quantity.'
  }
  return errors
}

export function summarizeCargo(groups) {
  const volumes = groups.map(group => cargoVolume({ ...group, unit: 'cm' }))
  const count = groups.reduce((sum, group) => sum + Number(group.quantity), 0)
  const volume = volumes.reduce((sum, value) => sum + value, 0)
  const valid = volumes.every(value => value !== null) &&
    Number.isSafeInteger(count) && Number.isFinite(volume) && volume > 0
  return { volumes, count: valid ? count : null, volume: valid ? volume : null }
}

export function containerUtilization(volume, capacity) {
  if (volume === null || !Number.isFinite(capacity) || capacity <= 0) return null
  return {
    percentage: volume / capacity * 100,
    remaining: Math.max(0, capacity - volume),
    excess: Math.max(0, volume - capacity)
  }
}
