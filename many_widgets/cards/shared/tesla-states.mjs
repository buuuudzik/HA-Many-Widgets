export function readings(entities,states){
  return Object.fromEntries(Object.entries(entities).map(([key,id])=>{
    const value=states[id]?.state?.trim().toLowerCase()
    if(key==='shift_state') return [key,/^[pdrn]$/.test(value)?value.toUpperCase():null]
    if(['speed','battery_range','charger_power'].includes(key))
      return [key,value && Number.isFinite(+value)?Math.abs(+value):null]
    return [key,['on','open','opening','closing'].includes(value)?true:
      ['off','closed'].includes(value)?false:null]
  }))
}
