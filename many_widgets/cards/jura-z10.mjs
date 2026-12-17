import {validCup} from './shared/jura-cups.mjs'
import {estimate,glass,glassStyles} from './shared/jura-glass.mjs'
import {recipeParams,recipeData,controls,cup,recipeStyles} from './shared/jura-recipes.mjs'
import {juraArt,machineStyles} from './shared/jura-art.mjs'
import {LitElement, html, css} from 'lit'
import {resolveLanguage, translate} from '../web/locale.mjs'

const levels = {filter_change:'filter', cleaning:'cleaning', descale:'descaling'}
const service = {...levels, cappu_clean:'cappuccino_clean', cappu_rinse:'cappuccino_rinse', coffee_rinse:'coffee_rinse'}
const valid = value => value != null && !['','unknown','unavailable'].includes(value)
const list = value => Array.isArray(value) ? value : typeof value==='string' ? value.split(/,\s*/) : []

export function juraState(states, entity) {
  const {state,attributes:a={}} = states?.[entity] ?? {}
  if (!valid(state) || a.last_poll_success===false) return {mode:'offline',alerts:[]}
  const prefix=entity.slice(0,-6)
  const read=key=>states[prefix+key]?.state
  const number=(key,fallback)=>{
    const value=read(key) ?? fallback
    return valid(value) && Number.isFinite(+value) ? +value : null
  }
  const alerts=new Set([...list(a.blocking_alerts),a.brew_blocker,...list(a.active_alerts)])
  if (state.endsWith('_alert')) alerts.add(state)
  const blocked=a.brew_blocker
  const ready=a.brew_ready ?? (state==='coffee_ready' || alerts.has('coffee_ready'))
  const mode=a.brewing ? 'busy' : ready && !blocked ? 'ready' : 'blocked'
  if (mode==='blocked' && ![...alerts].some(x=>x && x!=='coffee_ready')) alerts.add(state)
  return {
    mode, alerts:[...alerts].filter(x=>typeof x==='string' && x && x!=='coffee_ready' && x!=='brewing'),
    model:valid(read('machine_type')) ? read('machine_type') : 'Z10',
    progress:a.brewing && valid(read('brew_progress')) ? read('brew_progress') : null,
    total:number('brew_total'),
    levels:Object.entries(levels).map(([key,id])=>[key,number(id+'_level',a.percents?.[key])]),
    cycles:Object.entries(service).map(([key,id])=>[key,number(id+'_cycles',a.counters?.[key])]).filter(([,n])=>n!==null)
  }
}

// A never-pressed HA button has state "unknown" and is still usable.
export function drinks(hass,entity) {
  const states=hass?.states ?? {}
  const a=states[entity]?.attributes ?? {}
  const prefix='button.'+entity.slice(7,-6)+'brew_'
  const device=hass?.entities?.[entity]?.device_id
  const blocked=list(a.blocked_products).map(x=>String(x).toLowerCase())
  const ready=juraState(states,entity).mode==='ready' && a.brew_ready===true
  const result=[]
  for (const id of Object.keys(states)) {
    if (!id.startsWith(prefix)) continue
    const entry=hass.entities?.[id]
    if (device && entry?.device_id && device!==entry.device_id) continue
    if (entry?.platform && entry.platform!=='jura') continue
    const product=id.slice(prefix.length)
    if (!product || product==='product') continue
    const key='component.jura.entity.select.brew_product.state.'+product
    const label=hass.localize?.(key)
    const name=label && label!==key ? label :
      product.split('_').map(word=>word.charAt(0).toUpperCase()+word.slice(1)).join(' ')
    result.push({id,name,product,enabled:ready && !blocked.includes(product) && states[id].state!=='unavailable'})
  }
  return result.sort((a,b)=>a.name.localeCompare(b.name))
}

export function brewStats(hass,entity) {
  const prefix=entity.slice(0,-6)+'brew_'
  const device=hass?.entities?.[entity]?.device_id
  const rows=[]
  for(const [id,sensor] of Object.entries(hass?.states ?? {})){
    if(!id.startsWith(prefix)) continue
    const product=id.slice(prefix.length)
    const entry=hass.entities?.[id]
    if(!product || ['total','progress'].includes(product) || (device && entry?.device_id && entry.device_id!==device)) continue
    if(entry?.platform && entry.platform!=='jura') continue
    const a=sensor.attributes ?? {}
    if(a.unit_of_measurement!=='brews' && a.state_class!=='total_increasing') continue
    const count=Number(sensor.state)
    if(!valid(sensor.state) || !Number.isSafeInteger(count) || count<0) continue
    const key='component.jura.entity.select.brew_product.state.'+product
    const label=hass.localize?.(key)
    const name=label && label!==key ? label : product.replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase())
    rows.push({product,name,count})
  }
  return rows.sort((a,b)=>b.count-a.count || a.name.localeCompare(b.name))
}

// EF545 exposes some twin drinks without volume parameters of their own.
const singles=new Map([
  ['2_espresso','espresso'],['2_espressos','espresso'],['2_espressi','espresso'],
  ['2_coffee','coffee'],['2_coffees','coffee'],['2_cafe_barista','cafe_barista'],
  ['2_barista_lungo','barista_lungo']
])
export function defaultVolume(profile,config,product) {
  const params=recipeParams(profile,config.entity,product)
  const own=estimate(params,{},0,config)
  if(own) return own.total
  const base=singles.get(product)
  if(!base) return null
  const single=estimate(recipeParams(profile,config.entity,base),{},0,config)
  return single ? 2*single.total : null
}

export class JuraZ10 extends LitElement {
  static properties={capacity:{state:true},profile:{state:true},values:{state:true},custom:{state:true},hass:{attribute:false},config:{state:true},selected:{state:true},pending:{state:true},notice:{state:true}}
  setConfig(config) {
    if (!/^sensor\.[a-z0-9_]+_status$/.test(config.entity)) throw new Error('Expected sensor.*_status')
    this.selected=''
    this.notice=''
    for(const key of ['cup_ml','milk_ml_per_s','foam_ml_per_s']) {
      if(config[key]!=null && (!Number.isFinite(config[key]) || config[key]<=0)) throw new Error(key)
    }
    if(config.cups!==undefined && (!Array.isArray(config.cups) || !config.cups.every(validCup))) throw Error('Invalid cups')
    this.capacity=config.cup_ml ?? 0
    this.config=config
    this.values={}
    this.custom=false
    this.profile=null
    this.source=null
  }
  updated(){
    if(!this.hass?.callWS || !this.config) return
    const source=this.hass.connection ?? this.hass.callWS
    if(this.source===source) return
    this.source=source
    this.profile=null
    this.custom=false
    this.values={}
    const entity=this.config.entity
    this.hass.callWS({type:'jura/machines'}).then(result=>{
      if(this.source===source && this.config.entity===entity) {
        const machine=result?.machines?.find(m=>m.entities?.status===entity)
        if(machine) this.profile={machines:[machine]}
      }
    }).catch(()=>{ /* Keep the saved-recipe buttons on older integrations. */ })
  }
  getCardSize(){return 10}
  async brew(id,t) {
    if (this.pending || !this.hass?.callService) return
    const current=()=>drinks(this.hass,this.config.entity).find(d=>d.id===id && d.enabled)
    const drink=current()
    if(!drink) return
    const params=recipeParams(this.profile,this.config.entity,drink.product)
    const model=this.custom ? estimate(params,this.values,this.capacity,this.config) : null
    const total=this.custom ? model?.total : defaultVolume(this.profile,this.config,drink.product)
    const warning=this.capacity && total>this.capacity ?
      t('overflow')+' ≈ '+(total-this.capacity)+' ml. ' : ''
    if (!window.confirm(warning+t('confirm')+' '+drink.name+'?') || !current()) return
    clearTimeout(this.noticeTimer)
    this.pending=true
    this.notice=''
    try {
      if(this.custom) {
        if(!params.length) throw Error('Recipe unavailable')
        const payload=recipeData(this.config.entity,{...drink,params},this.values)
        await this.hass.callService('jura','brew',payload)
      } else {
        await this.hass.callService('button','press',{entity_id:id})
      }
      this.notice='sent'
      clearTimeout(this.noticeTimer)
      this.noticeTimer=setTimeout(()=>{if (this.notice==='sent') this.notice=''},3000)
      this.selected=''
      this.values={}
      this.custom=false
    } catch {
      this.notice='failed'
    } finally {
      this.pending=false
    }
  }
  render(){
    if (!this.config) return
    const lang=resolveLanguage(this.hass?.locale?.language || this.hass?.language)
    const t=key=>translate('jura_'+(key==='energy_safe'?'energy_save':key),lang)
    const data=juraState(this.hass?.states,this.config.entity)
    const choices=drinks(this.hass,this.config.entity)
    const stats=brewStats(this.hass,this.config.entity)
    const storageKey='manywidgets.jura.cups.'+(this.hass?.user?.id ?? 'preview')+'.'+this.config.entity
    const chosen=choices.find(d=>d.id===this.selected)
    if(chosen) chosen.params=recipeParams(this.profile,this.config.entity,chosen.product)
    const model=this.custom && chosen ? estimate(chosen.params,this.values,this.capacity,this.config) : null
    const preview=chosen && !this.custom ? defaultVolume(this.profile,this.config,chosen.product) : null
    return html`<ha-card>
      <header>
        <div><strong>${this.config.title || 'Jura '+(data.model ?? 'Z10')}</strong>
          <div class=${data.mode} role="status">● ${t(data.mode)} ${data.progress}</div>
        </div>
        ${data.total!=null ? html`<aside><strong>${data.total.toLocaleString(lang)}</strong>${t('total')}</aside>` : ''}
      </header>
      ${juraArt(data.mode,data.progress)}
      ${choices.length ? html`
        <div class="drinks" role="group" aria-label=${t('drink')}>
          ${choices.map(d=>html`<button aria-pressed=${String(d===chosen)} ?disabled=${this.pending}
            @click=${()=>{
              if(d===chosen) return
              this.selected=d.id
              this.notice=''
              this.custom=false
              this.values={}
            }}>${cup(d.product)}${d.name}</button>`)}
        </div>
        ${chosen && !this.custom ? html`<div class="preview" role="status">
          <div class="row">${chosen.name}<b>${preview==null?'—':'≈ '+preview+' ml'}</b></div>
          <small>${preview==null?t('noVolume'):t('defaults')}</small>
          ${preview!=null && this.capacity ? html`<div class=${preview>this.capacity?'warn':''}>
            ${preview>this.capacity?t('overflow'):t('room')} ≈ ${Math.abs(preview-this.capacity)} ml</div>`:''}
        </div>` : ''}
        ${chosen?.params.length ? html`
          <label class="recipe"><input type="checkbox" .checked=${this.custom} ?disabled=${this.pending}
            @change=${e=>{this.custom=e.target.checked;this.notice=''}}>${t('custom')}</label>
          ${this.custom ? controls(chosen,this.values,t,this.hass,(field,value)=>{
            this.values={...this.values,[field]:value}
          }) : ''}

        ` : ''}
        <details class="cups" .open=${!!model}><summary>${t('cups')}${this.capacity?' · '+this.capacity+' ml':''}</summary>
          <manywidgets-jura-cups .storageKey=${storageKey} .presets=${this.config.cups ?? []}
            .capacity=${this.capacity} .t=${t} @resize-cup=${e=>{this.capacity=e.detail}}></manywidgets-jura-cups>
          ${!model ? html`<small>${t('fitHint')}</small>`:''}
        </details>
        ${glass(model,this.capacity,t,n=>{this.capacity=n || 0},fit=>{this.values={...this.values,...fit}})}
        <div class="row"><span>${chosen?.name ?? t('drink')}
          ${chosen && !chosen.enabled ? ' · '+t('blocked') : ''}</span>
          <button class="start" ?disabled=${!chosen?.enabled || this.pending || !this.hass?.callService}
            @click=${()=>this.brew(chosen.id,t)}><ha-icon icon="mdi:coffee"></ha-icon> ${t('brew')}</button>
        </div>` : html`<small>${t('missing')}</small>`}
      ${choices.length && !choices.some(d=>/cold_?brew/.test(d.product)) ? html`
        <details><summary>❄ Cold Brew</summary><p>${t('coldHint')}</p></details>`:''}
      <div role="status">${this.notice ? t(this.notice) : ''}</div>
      ${data.alerts.length ? html`<section>${data.alerts.map(key=>html`<div>
        <ha-icon icon="mdi:alert-circle-outline"></ha-icon>
        ${t(key)==='jura_'+key ? key.replaceAll('_',' ') : t(key)}
      </div>`)}</section>` : ''}
      ${data.levels?.map(([key,value])=>html`<div class="row">
        ${t(key)}<progress max="100" .value=${value ?? 0} aria-label=${t(key)} ?hidden=${value===null}></progress>
        <b>${value===null?'—':value+'%'}</b></div>`)}
      <details class="stats"><summary>${t('stats')}</summary>
        ${data.total!=null ? html`<div class="row">${t('total')}<b>${data.total.toLocaleString(lang)}</b></div>`:''}
        ${stats.length ? stats.map(({product,name,count})=>html`<div class="stat">
          ${cup(product)}<div><div class="row">${name}<b>${count.toLocaleString(lang)}</b></div>
          <progress aria-label=${name} max=${stats[0].count || 1} .value=${count}></progress></div>
        </div>`) : html`<p>${t('noStats')}</p>`}
      </details>
      ${data.cycles?.length ? html`<details><summary>${t('cycles')}</summary>
        ${data.cycles.map(([key,n])=>html`<div class="row">${t(key)}<b>${n.toLocaleString(lang)}</b></div>`)}
      </details>` : ''}
    </ha-card>`
  }
  static styles=[machineStyles,recipeStyles,glassStyles,css`
    ha-card{display:block;padding:18px;background:var(--ha-card-background,var(--card-background-color,#fff));color:var(--primary-text-color,#302823);border-radius:var(--ha-card-border-radius,16px);font:14px/1.5 system-ui;overflow-wrap:anywhere}
    select,button{padding:10px;border-radius:10px;font:inherit;border:1px solid var(--divider-color,#8886)}
    select{min-width:0;flex:1;background:var(--card-background-color,#fff);color:inherit}
    button{background:#804721;color:white;cursor:pointer;font-weight:600}
    button ha-icon{--mdc-icon-size:18px}
    button:disabled{opacity:.5;cursor:default}
    header,.row{display:flex;align-items:center;gap:12px}
    strong{display:block;font-size:18px}
    aside,b{margin-left:auto;text-align:right;font-variant-numeric:tabular-nums}
    .ready{color:var(--success-color,#16835d)}
    .busy{color:var(--primary-color,#2974ab)}
    section{margin-top:14px;padding:10px 12px;background:#e998171a;border-radius:10px;line-height:1.9}
    section ha-icon{--mdc-icon-size:18px;color:var(--warning-color,#bb7313);margin-right:5px}
    .row{margin-top:10px}
    progress{flex:1;min-width:24px;width:0;height:10px;accent-color:#b67d45}
    b{min-width:42px}
    details{border-top:1px solid var(--divider-color,#8883);margin-top:14px;padding-top:10px}
    .preview{padding:9px 12px;border-radius:10px;background:#b8814414}
    .preview .row{margin:0;font-size:16px}
    .stat{display:flex;align-items:center;gap:8px;margin-top:8px}
    .stat svg{width:38px;flex-shrink:0}
    .stat>div{flex:1}
    .stat .row{margin:0}
    .stat progress{display:block;width:100%}
    .cups{margin-bottom:10px}
    summary{cursor:pointer}
  `]
}
if (!customElements.get('jura-z10')) customElements.define('jura-z10',JuraZ10)
