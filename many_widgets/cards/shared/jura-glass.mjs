import {html,css} from 'lit'

export function levels(p) {
  return p.items?.length ? p.items.map(i=>i.value).sort((a,b)=>a-b) :
    Array.from({length:Math.floor((p.max-p.min)/p.step)+1},(_,i)=>p.min+i*p.step)
}

// Rates are estimates of dispensed volume, including air in the foam.
export function estimate(params,values,capacity,config={}) {
  const rates={water_ml:1,bypass_ml:1,milk_s:config.milk_ml_per_s ?? 6,milk_foam_s:config.foam_ml_per_s ?? 8}
  const parts=params.filter(p=>Object.hasOwn(rates,p.field)).map(p=>({
    field:p.field,rate:rates[p.field],value:values[p.field] ?? p.default,steps:levels(p)
  }))
  if(!parts.length || parts.some(p=>p.value==null || !Number.isFinite(p.rate) || p.rate<=0)) return null
  const volume=recipe=>parts.reduce((sum,p)=>sum+(recipe[p.field] ?? p.value)*p.rate,0)
  const total=Math.ceil(volume({}))
  const target=Math.floor(capacity*.9)
  const result={parts,total,target}
  if(!target || !total) return result

  // Find the largest common multiplier that fits, rounding to legal pump steps.
  const scale=factor=>Object.fromEntries(parts.map(({field,value,steps})=>{
    const candidates=value>0 ? steps.filter(n=>n>0) : [0]
    return [field,candidates.reduce((best,n)=>Math.abs(n-value*factor)<Math.abs(best-value*factor)?n:best)]
  }))
  if(volume(scale(0))>target) return result
  let lo=0,hi=Math.max(1,...parts.map(p=>p.value ? p.steps.at(-1)/p.value : 0))
  for(let i=0;i<32;i++){
    const mid=(lo+hi)/2
    if(volume(scale(mid))<=target) lo=mid
    else hi=mid
  }
  const fit=scale(lo)
  return {...result,fit,fitted:Math.ceil(volume(fit))}
}

export function glass(model,capacity,t,resize,apply) {
  if(!model) return ''
  const {parts,total,target,fit,fitted}=model
  const remaining=capacity-total
  return html`<div class="glass">
    <div class="measure" aria-live="polite">${t('volume')} <strong>≈ ${total} ml</strong></div>
    <div class="layers" aria-hidden="true">
      ${parts.map(p=>html`<span class=${p.field} style=${'width:'+100*p.value*p.rate/Math.max(1,total,capacity)+'%'}></span>`)}
      ${capacity ? html`<i></i>`:''}
    </div>
    <small>${parts.map((p,i)=>html`${i?' · ':''}${t(p.field)} ${Math.round(p.value*p.rate)} ml`)}</small>
    <label class="measure">${t('glass')} <input type="number" inputmode="numeric" min="1" step="1"
      placeholder="250" .value=${capacity?String(capacity):''}
      @input=${e=>resize(e.target.validity.valid ? e.target.valueAsNumber : 0)}> ml</label>
    ${capacity ? html`<div class=${total>target?'warn':''} role="status">
      ${remaining<0?t('overflow'):t('room')} ≈ ${Math.abs(remaining)} ml</div>
      <small>${t('target')} ${target} ml</small>
      ${fit ? html`<button class="fit" type="button" @click=${()=>apply(fit)}>${t('fit')} · ≈ ${fitted} ml</button>` :
        html`<div class="warn">${t('small')}</div>`}` : ''}
    ${parts.some(p=>p.field.endsWith('_s')) ? html`<small>${parts.filter(p=>p.field.endsWith('_s')).map(p=>html`${t(p.field)} ≈ ${p.rate} ml/s `)}</small>`:''}
  </div>`
}
export const glassStyles=css`
  .glass{background:#b8814410;border:1px solid #b8814433;padding:12px;border-radius:14px}
  .measure{display:flex;align-items:center;gap:6px}
  .measure strong,.measure input{margin-left:auto}
  .measure input{background:var(--card-background-color,#fff);color:inherit;border:1px solid #8887;border-radius:8px;font:inherit;width:64px;padding:6px}
  label.measure{margin:10px 0}
  .glass small{display:block;opacity:.85;margin-top:5px}
  .layers{height:12px;border-radius:8px;background:#8882;display:flex;overflow:hidden;position:relative;margin:7px 0}
  .layers i{position:absolute;left:90%;height:100%;border-left:2px solid currentColor}
  .water_ml{background:#96532d}.milk_s{background:#dcad71}.milk_foam_s{background:#f5dfb9}.bypass_ml{background:#78abc8}
  .glass .fit{width:100%;margin-top:8px}
  .warn{color:var(--error-color,#b53526);font-weight:600}
`
