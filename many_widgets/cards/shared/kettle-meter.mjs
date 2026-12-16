// Temperatures in °C, timestamps in ms. Never use chart interpolation as a sample.
export function heatingRates(events){
  let active=false, samples=[], last
  function measure(){
    const a=samples[0], b=samples.at(-1)
    if(samples.length<3 || b.time-a.time<15000 || b.value-a.value<5)return
    // Least squares reduces the effect of integer temperature readings.
    let x=0,y=0,xx=0,xy=0
    for(const point of samples){
      const seconds=(point.time-a.time)/1000
      x+=seconds; y+=point.value; xx+=seconds*seconds; xy+=seconds*point.value
    }
    const n=samples.length
    const rate=60*(n*xy-x*y)/(n*xx-x*x)
    if(rate>0 && Number.isFinite(rate))return {rate,time:b.time}
  }
  for(const event of events.slice().sort((a,b)=>a.time-b.time || Number('mode' in b)-Number('mode' in a))){
    if('mode' in event){
      if(active && event.mode!=='heating'){
        if(['cooling','standby','warm'].includes(event.mode))last=measure()??last
        samples=[]
      }
      active=event.mode==='heating'
    }else if(active){
      const prev=samples.at(-1)
      if(event.value===null || (prev && (event.value<prev.value-2 || (event.value<96 && event.time-prev.time>120000))))samples=[]
      // Near boiling the plateau would overstate the volume.
      if(event.value!==null && event.value<96 && event.value!==samples.at(-1)?.value)samples.push(event)
    }
  }
  return {current:active?measure():undefined,last}
}

// 4186 J/(kg K), nominal 85% of input power reaching the water.
export const nominalRate=watts=>watts*60*.85/4186
export const volumeLitres=(reference,rate)=>reference/rate
