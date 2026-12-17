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
  const blocked=a.brew_blocker || list(a.blocking_alerts).length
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

class JuraZ10 extends LitElement {
  static properties={hass:{attribute:false},config:{state:true}}
  setConfig(config) {
    if (!/^sensor\.[a-z0-9_]+_status$/.test(config.entity)) throw new Error('Expected sensor.*_status')
    this.config=config
  }
  getCardSize(){return 5}
  render(){
    if (!this.config) return
    const lang=resolveLanguage(this.hass?.language)
    const t=key=>translate('jura_'+key,lang)
    const data=juraState(this.hass?.states,this.config.entity)
    return html`<ha-card>
      <header>
        <ha-icon icon="mdi:coffee-maker"></ha-icon>
        <div><strong>${this.config.title || 'Jura '+(data.model ?? 'Z10')}</strong>
          <div class=${data.mode} role="status">● ${t(data.mode)} ${data.progress}</div>
        </div>
        ${data.total!=null ? html`<aside><strong>${data.total.toLocaleString(lang)}</strong>${t('total')}</aside>` : ''}
      </header>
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
  static styles=css`
    ha-card{display:block;padding:18px;background:var(--ha-card-background,var(--card-background-color,#fff));color:var(--primary-text-color,#302823);border-radius:var(--ha-card-border-radius,16px);font:14px/1.5 system-ui;overflow-wrap:anywhere}
    header,.row{display:flex;align-items:center;gap:12px}
    header>ha-icon{--mdc-icon-size:32px;background:#b67d4520;border-radius:14px;padding:10px;color:#b67d45}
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
  `
}
if (!customElements.get('jura-z10')) customElements.define('jura-z10',JuraZ10)
