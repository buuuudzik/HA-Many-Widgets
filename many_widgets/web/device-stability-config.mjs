const DAY = 24 * 60 * 60 * 1000

export const stabilityRanges = {
  '24h': {duration:DAY,label:'stabilityDay'},
  '7d': {duration:7*DAY,label:'serverHistory_week'},
  '30d': {duration:30*DAY,label:'serverHistory_month'},
}
export const defaultStabilityRange = '24h'

export function normalizeStabilityRange(value = defaultStabilityRange) {
  if (value === '1w') return '7d'
  if (value === '1month') return '30d'
  if (typeof value === 'string' && Object.hasOwn(stabilityRanges,value)) return value
}
export const isBooleanEntity = id => typeof id === 'string' && /^(binary_sensor|input_boolean)\.[a-z0-9_]+$/.test(id)
