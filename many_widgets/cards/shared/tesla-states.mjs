export function readings(entities,states){
  return Object.fromEntries(Object.entries(entities).map(([key,id])=>{
    const value=states[id]?.state?.trim().toLowerCase()
    if(temperatures.includes(key))return [key,degrees(states[id])]
    if(key==='battery_level'||key==='charge_limit')
      return [key,value && +value>=0 && +value<=100 ? +value : null]
    if(key==='odometer'){
      const unit=states[id]?.attributes?.unit_of_measurement ?? 'km'
      const factor=unit==='km'?1:unit==='mi'?1.609344:unit==='m'?0.001:null
      return [key,value && Number.isFinite(+value) && +value>=0 && factor ? +value*factor : null]
    }
    if(key==='shift_state') return [key,/^[pdrn]$/.test(value)?value.toUpperCase():null]
    if(['speed','battery_range','charger_power'].includes(key))
      return [key,value && Number.isFinite(+value)?Math.abs(+value):null]
    return [key,['on','open','opening','closing'].includes(value)?true:
      ['off','closed'].includes(value)?false:null]
  }))
}

export const temperatures=['outside_temperature','inside_temperature','battery_min','battery_max']

export function degrees(state,unit='°C'){
  const raw=state?.state?.trim()
  if(!raw || !Number.isFinite(+raw))return null
  const source=state.attributes?.unit_of_measurement??unit
  if(source===unit)return +raw
  if(source==='°F' && unit==='°C')return (+raw-32)*5/9
  if(source==='°C' && unit==='°F')return +raw*9/5+32
  return null
}

export function temperatureTimes(start,end,timeZone,yesterday){
  const day=new Intl.DateTimeFormat('en-CA',{timeZone})
  const clock=new Intl.DateTimeFormat('en-GB',{timeZone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
  return [start,(start+end)/2].map(time=>
    (day.format(time)===day.format(end)?'':yesterday+' ')+clock.format(time))
}
