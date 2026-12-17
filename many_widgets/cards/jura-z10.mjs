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
    const name=hass.localize?.('component.jura.entity.select.brew_product.state.'+product)
      || (product[0].toUpperCase()+product.slice(1)).replaceAll('_',' ')
    result.push({id,name,enabled:ready && !blocked.includes(product) && states[id].state!=='unavailable'})
  }
  return result.sort((a,b)=>a.name.localeCompare(b.name))
}

export class JuraZ10 extends LitElement {
  static properties={hass:{attribute:false},config:{state:true},selected:{state:true},pending:{state:true},notice:{state:true}}
  setConfig(config) {
    if (!/^sensor\.[a-z0-9_]+_status$/.test(config.entity)) throw new Error('Expected sensor.*_status')
    this.selected=''
    this.notice=''
    this.config=config
  }
  getCardSize(){return 6}
  async brew(id,t) {
    if (this.pending || !this.hass?.callService) return
    const current=()=>drinks(this.hass,this.config.entity).find(d=>d.id===id && d.enabled)
    const drink=current()
    if (!drink || !window.confirm(t('confirm')+' '+drink.name+'?') || !current()) return
    clearTimeout(this.noticeTimer)
    this.pending=true
    this.notice=''
    try {
      await this.hass.callService('button','press',{entity_id:id})
      this.notice='sent'
      clearTimeout(this.noticeTimer)
      this.noticeTimer=setTimeout(()=>{if (this.notice==='sent') this.notice=''},3000)
      this.selected=''
    } catch {
      this.notice='failed'
    } finally {
      this.pending=false
    }
  }
  render(){
    if (!this.config) return
    const lang=resolveLanguage(this.hass?.locale?.language || this.hass?.language)
    const t=key=>translate('jura_'+key,lang)
    const data=juraState(this.hass?.states,this.config.entity)
    const choices=drinks(this.hass,this.config.entity)
    const chosen=choices.find(d=>d.id===this.selected)
    return html`<ha-card>
      <header>
        <div><strong>${this.config.title || 'Jura '+(data.model ?? 'Z10')}</strong>
          <div class=${data.mode} role="status">● ${t(data.mode)} ${data.progress}</div>
        </div>
        ${data.total!=null ? html`<aside><strong>${data.total.toLocaleString(lang)}</strong>${t('total')}</aside>` : ''}
      </header>
      ${juraArt(data.mode)}
      ${choices.length ? html`<div class="row">
        <select aria-label=${t('drink')} ?disabled=${this.pending}
          @change=${e=>{this.selected=e.target.value; this.notice=''}}>
          <option value="" .selected=${!chosen}>${t('drink')}</option>
          ${choices.map(d=>html`<option value=${d.id} .selected=${d===chosen} ?disabled=${!d.enabled}>${d.name}</option>`)}
        </select>
        <button ?disabled=${!chosen?.enabled || this.pending || !this.hass?.callService}
          @click=${()=>this.brew(chosen.id,t)}><ha-icon icon="mdi:coffee"></ha-icon> ${t('brew')}</button>
      </div>` : html`<small>${t('missing')}</small>`}
      <div role="status">${this.notice ? t(this.notice) : ''}</div>
      ${data.alerts.length ? html`<section>${data.alerts.map(key=>html`<div>
        <ha-icon icon="mdi:alert-circle-outline"></ha-icon>
        ${t(key)==='jura_'+key ? key.replaceAll('_',' ') : t(key)}
      </div>`)}</section>` : ''}
      ${data.levels?.map(([key,value])=>html`<div class="row">
        ${t(key)}<progress max="100" .value=${value ?? 0} aria-label=${t(key)} ?hidden=${value===null}></progress>
        <b>${value===null?'—':value+'%'}</b></div>`)}
      ${data.cycles?.length ? html`<details><summary>${t('cycles')}</summary>
        ${data.cycles.map(([key,n])=>html`<div class="row">${t(key)}<b>${n.toLocaleString(lang)}</b></div>`)}
      </details>` : ''}
    </ha-card>`
  }
  static styles=[machineStyles,css`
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
    summary{cursor:pointer}
  `]
}
if (!customElements.get('jura-z10')) customElements.define('jura-z10',JuraZ10)
