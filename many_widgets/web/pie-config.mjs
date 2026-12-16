export const powerUnits = {mW:0.001,W:1,kW:1000,MW:1e6}
export const isSwitchedLoad = id => /^(switch|light)\.[a-z0-9_]+$/.test(id)

export function pieUnit(items, unit) {
  const loads = items.filter(item=>isSwitchedLoad(item.entity))
  if (!loads.length) return unit
  if (loads.some(({power_w})=>!Number.isFinite(power_w) || power_w<=0))
    throw new Error('piePowerRequired')
  if (!unit?.trim()) return ' W'
  if (!Object.hasOwn(powerUnits,unit.trim())) throw new Error('piePowerUnit')
  return unit
}
