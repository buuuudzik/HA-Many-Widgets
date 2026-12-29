export function readings(entities,states){
  return Object.fromEntries(Object.entries(entities).map(([key,id])=>{
    const value=states[id]?.state?.trim().toLowerCase()
    if(temperatures.includes(key))return [key,degrees(states[id])]
    if(key==='battery_level'||key==='charge_limit')
      return [key,value && +value>=0 && +value<=100 ? +value : null]
    if(key==='charge_energy_added'||key==='energy_remaining'){
      const unit=states[id]?.attributes?.unit_of_measurement
      const factor=unit==='kWh'?1:unit==='Wh'?0.001:null
      return [key,value && Number.isFinite(+value) && +value>=0 && factor ? +value*factor : null]
    }
    if(key==='odometer'){
      const unit=states[id]?.attributes?.unit_of_measurement ?? 'km'
      const factor=unit==='km'?1:unit==='mi'?1.609344:unit==='m'?0.001:null
      return [key,value && Number.isFinite(+value) && +value>=0 && factor ? +value*factor : null]
    }
    if(key==='shift_state') return [key,/^[pdrn]$/.test(value)?value.toUpperCase():null]
    if(key==='charger_power'||key==='external_charger_power'){
      const unit=states[id]?.attributes?.unit_of_measurement ?? 'kW'
      const factor=unit==='kW'?1:unit==='W'?0.001:unit==='MW'?1000:null
      return [key,value && Number.isFinite(+value) && factor ? +value*factor : null]
    }
    if(['speed','battery_range'].includes(key))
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

// Both readings must cover the same period. Instantaneous charger
// powers do not measure energy retained by the traction battery.
export function sessionBalance(input,battery){
  if(!Number.isFinite(input)||!Number.isFinite(battery)||input<=0||battery<0||battery>input)return null
  return {other:input-battery,share:battery/input}
}

// Integrate the last known kW until the next HA state. A drop in the
// session counter starts a new session. Never bridge unavailable samples.
export function chargingTotals({start,end,points}){
  function total(rows,power){
    if(!rows?.length || rows[0].time!==start || rows.at(-1).time!==end ||
      rows.some(p=>!Number.isFinite(p.value)||p.value<0))return null
    let sum=0
    for(let i=1;i<rows.length;i++){
      const a=rows[i-1],b=rows[i]
      if(power)sum+=a.value*(b.time-a.time)/3600000
      else sum+=b.value>=a.value?b.value-a.value:b.value
    }
    return sum
  }
  const result={input:total(points.external_charger_power,true),battery:total(points.charge_energy_added,false)}
  const stored=points.energy_remaining
  if(stored)result.net=stored[0]?.time===start && stored.at(-1)?.time===end &&
    stored.every(p=>Number.isFinite(p.value)) ? stored.at(-1).value-stored[0].value : null
  return result
}

// Integrate wall power over the union of active flags, counting overlap once.
export function preparationEnergy({start,end,points}){
  const flags=[points.battery_heater,points.preconditioning_enabled].filter(Boolean)
  const power=points.external_charger_power
  if(!flags.length||!power?.length||[power,...flags].some(rows=>rows[0]?.time!==start||rows.at(-1)?.time!==end))return null
  const indices=flags.map(()=>0)
  let sum=0
  for(let i=0;i<power.length-1;i++){
    const {value,time}=power[i]
    if(!Number.isFinite(value)||value<0)return null
    let at=time
    while(at<power[i+1].time){
      let stop=power[i+1].time,active=false
      for(const [j,rows] of flags.entries()){
        while(rows[indices[j]+1]?.time<=at)indices[j]++
        const state=rows[indices[j]].value
        if(state==null && value>0)return null
        active ||= state
        stop=Math.min(stop,rows[indices[j]+1].time)
      }
      if(active)sum+=value*(stop-at)/3600000
      at=stop
    }
  }
  return sum
}
