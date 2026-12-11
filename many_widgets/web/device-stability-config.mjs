const DAY = 24 * 60 * 60 * 1000

export const stabilityRanges = {
  '24h': {duration:DAY,label:'stabilityDay'},
  '1w': {duration:7*DAY,label:'serverHistory_week'},
  '1month': {duration:30*DAY,label:'serverHistory_month'},
}
export const defaultStabilityRange = '24h'
export const isBooleanEntity = id => typeof id === 'string' && /^(binary_sensor|input_boolean)\.[a-z0-9_]+$/.test(id)
