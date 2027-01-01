import {LitElement, html, css, svg} from 'lit'
import {resolveLanguage, translate} from '../web/locale.mjs'

const valid=v=>v!=null && !['','unknown','unavailable'].includes(v)
const modes=['idle','running','paused','done','acknowledged','stale']

export function cookingData(states,config){
  const prefix=config.entity.slice(7,-'cooking_state'.length)
  function read(key,domain='sensor'){
    const id=config.entities?.[key] || domain+'.'+prefix+key
    const {state,attributes={}}=states[id] || {}
    return {value:valid(state)?state:null,attrs:state==='unavailable'?{}:attributes}
  }
  const state=states[config.entity]?.state
  const cooking=read('cooking','binary_sensor').value
  const mode=modes.includes(state)?state:cooking==='on'?'running':cooking==='off'?'idle':'offline'
  const step=read('current_step'), msg=read('message'), time=read('remaining_time')
  const number=step.attrs.step_number ?? step.value, total=step.attrs.step_total
  const temperature=key=>{
    const {value,attrs}=read(key)
    return value==null?null:value+' '+(attrs.unit_of_measurement || '°C')
  }
  return {mode,cooking,number,total,
    progress:mode==='done'?100:total>0 && number>=0 && number!=null?Math.min(100,100*number/total):null,
    step:step.value!==String(number)?step.value:null,
    recipe:read('recipe').value, current:temperature('current_temperature'), target:temperature('target_temperature'),
    remaining:time.value==null?null:(time.attrs.is_time_estimated?'≈ ':'')+time.value+' '+(time.attrs.unit_of_measurement || 'min'),
    finish:read('step_finish_time').value,last:read('last_update').value,
    event:read('cooking_event','event'), push:read('push_connection','binary_sensor').value,
    message:[...new Set([msg.attrs.title,msg.attrs.body || msg.value].filter(valid))],
    severity:msg.attrs.criticality,tracker:states[config.tracker]?.state,update:states[config.update]}
}

const machine=svg`<svg viewBox="0 0 180 190" aria-hidden="true">
 <defs>
  <linearGradient id="coal"><stop stop-color="#121719"/><stop offset=".31" stop-color="#485355"/><stop offset=".68" stop-color="#22292b"/><stop offset="1" stop-color="#090e11"/></linearGradient>
  <linearGradient id="metal" x2="0" y2="1"><stop stop-color="#758380"/><stop offset=".16" stop-color="#333d3e"/><stop offset="1" stop-color="#101517"/></linearGradient>
  <pattern id="rib" width="4" height="4" patternUnits="userSpaceOnUse"><path d="M1 0v4" stroke="#000" opacity=".55"/><path d="M2 0v4" stroke="white" opacity=".12"/></pattern>
 </defs>
 <ellipse cx="90" cy="177" rx="74" ry="7" fill="#06231e" opacity=".16"/>
 <g class="steam" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round">
  <path d="M65 39C51 26 78 24 65 11"/><path d="M84 36C69 23 98 18 84 5"/><path d="M101 39C88 29 114 23 101 14"/>
 </g>
 <path d="M35 116Q39 105 53 105H127Q139 105 143 119L161 162Q166 178 148 178H30Q14 178 19 161Z" fill="url(#metal)"/>
 <path d="M127 58Q166 48 155 85L137 116Q128 127 120 111" fill="none" stroke="#1b2223" stroke-width="12"/>
 <path id="bowl" d="M30 58Q30 49 43 48H126Q141 49 139 60L127 112Q124 127 86 128Q45 127 42 113Z" fill="url(#coal)"/>
 <path d="M30 58Q30 49 43 48H126Q141 49 139 60L127 112Q124 127 86 128Q45 127 42 113Z" fill="url(#rib)"/>
 <path d="M23 51Q24 38 84 38Q145 38 146 51V56Q84 65 23 56Z" fill="url(#metal)"/>
 <ellipse cx="84" cy="44" rx="39" ry="5" fill="#12191a"/>
 <rect x="64" y="36" width="40" height="8" rx="4" fill="url(#metal)"/>
 <path d="M32 58Q83 65 137 58" stroke="#99aca8" fill="none"/>
 <path d="M39 132Q40 128 46 128H134Q139 128 140 132L149 165Q150 171 144 171H35Q29 171 31 165Z" fill="#0b1011" stroke="#56615f"/>
 <g stroke="#97f2bb" fill="none" stroke-width="2.5">
  <circle cx="60" cy="149" r="10"/><circle cx="90" cy="149" r="10"/><circle cx="120" cy="149" r="10"/>
  <path class="dial" d="M90 142v7l5 3" stroke-linecap="round"/>
 </g>
</svg>`

export class ThermomixTM7 extends LitElement {
  static properties={hass:{attribute:false},config:{state:true}}
  setConfig(config){
    if(!/^sensor\.[a-z0-9_]+_cooking_state$/.test(config.entity)) throw Error('sensor.*_cooking_state')
    this.config=config
  }
  getCardSize(){return 5}
  render(){
    if(!this.hass || !this.config)return
    const lang=resolveLanguage(this.hass.locale?.language || this.hass.language)
    const t=k=>translate(k,lang)
    const d=cookingData(this.hass.states,this.config)
    const clock=(v,date=false)=>v && Number.isFinite(Date.parse(v))?new Date(v).toLocaleString(lang,{
      timeZone:this.hass.config?.time_zone,hour:'2-digit',minute:'2-digit',...(date?{day:'numeric',month:'short'}:{})}):'—'
    const link=v=>['on','home'].includes(v)?t('tmOn'):['off','not_home'].includes(v)?t('tmOff'):'—'
    const active=['running','paused','done','stale'].includes(d.mode)
    const status=d.mode==='offline'?t('jura_offline'):t('tm_'+d.mode)
    const version=d.update?.attributes || {}
    const row=(k,v)=>html`<div class="row"><span>${k}</span><b>${v}</b></div>`
    return html`<ha-card class=${d.mode}>
      <header><strong>${this.config.title || 'Thermomix TM7'}</strong><span role="status"><i></i>${status}</span></header>
      <main>
        <div class="art">${machine}</div>
        <section>
          <h2>${active && d.recipe || (!active && this.config.tracker ? t('tmTracker') : status)}</h2>
          ${active && d.number!=null?html`<b>${t('tmStep')} ${d.number}${d.total?' / '+d.total:''}</b>`:''}
          ${active && d.step?html`<div>${d.step}</div>`:''}
          ${active && d.progress!=null?html`<div class="bar"><div style=${'width:'+d.progress+'%'}></div></div>`:''}
          ${active && d.remaining && d.mode!=='done'?html`<small>${t('tmLeft')}</small><strong class="time">${d.remaining}</strong>`:''}
          ${!active?html`<small>${this.config.tracker?link(d.tracker):t('tmLast')+' · '+clock(d.last,true)}</small>`:''}
        </section>
      </main>
      ${d.message.length?html`<aside>${d.severity?html`<b>${d.severity} · </b>`:''}${d.message.join(' · ')}</aside>`:''}
      ${d.current || active && (d.target || d.finish)?html`<div class="metrics">
        <div><small>${t('jura_temperature')}</small><b>${d.current || '—'}${active && d.target?' → '+d.target:''}</b></div>
        ${active && d.finish?html`<div><small>${t('tmEnd')}</small><b>${clock(d.finish)}</b></div>`:''}
      </div>`:''}
      <details><summary>${t('tmDetails')} <span>Push · ${link(d.push)}</span></summary>
        ${row(t('tmLast'),clock(d.last,true))}
        ${row(t('tmEvent'),[d.event.attrs.event_type,clock(d.event.value,true)].filter(Boolean).join(' · '))}
        ${row(t('tm_running'),d.cooking==='on'?'✓':d.cooking==='off'?'✕':'—')}
        ${this.config.tracker?row(t('tmTracker'),link(d.tracker)):''}
        ${this.config.update?row(t('tmUpdate'),(version.installed_version || '—')+(d.update?.state==='on'?' → '+(version.latest_version || '↑'):'')):''}
      </details>
    </ha-card>`
  }
  static styles=css`
    :host{display:block;container-type:inline-size}
    ha-card{display:block;--tone:#198563;color:var(--primary-text-color,#19372f);background:var(--ha-card-background,var(--card-background-color,#fff));border-radius:var(--ha-card-border-radius,22px);padding:16px;overflow-wrap:anywhere;font:14px/1.35 var(--primary-font-family,system-ui)}
    .paused,.stale{--tone:#d38a27}.offline,.idle,.acknowledged{--tone:#778b91}
    header,main,.metrics,.row{display:flex;align-items:center;justify-content:space-between;gap:12px}
    header strong{font-size:16px}header span{display:flex;align-items:center;gap:7px;font-size:12px;font-weight:650;border-radius:20px;padding:6px 10px;background:color-mix(in srgb,var(--tone) 12%,transparent)}
    i{width:8px;height:8px;flex:none;border-radius:50%;background:var(--tone)}
    main{margin:8px 0 12px}.art{width:42%;max-width:180px;flex:none;background:radial-gradient(closest-side,color-mix(in srgb,var(--tone) 23%,transparent),transparent)}
    svg{width:100%;display:block;color:var(--tone)}.steam{opacity:0}
    section{flex:1;min-width:0}h2{font-size:clamp(17px,5.3cqw,24px);line-height:1.15;margin:0 0 10px;letter-spacing:-.03em}
    .bar{margin:8px 0 14px;height:6px;border-radius:8px;overflow:hidden;background:#89979830}
    .bar div{height:100%;background:var(--tone);border-radius:inherit;position:relative;overflow:hidden;transition:width .7s ease}
    small{display:block;opacity:.76;font-size:12px}.time{font-size:clamp(20px,7cqw,32px);font-variant-numeric:tabular-nums}
    .metrics{background:color-mix(in srgb,var(--tone) 9%,transparent);border-radius:15px;padding:12px 14px;flex-wrap:wrap}
    .metrics b{display:block;margin-top:3px;font-size:16px}
    aside{padding:10px 12px;background:#edae3924;border-left:3px solid #edae39;margin-bottom:10px}
    summary{cursor:pointer;padding:14px 0 0;font-weight:600}summary span{float:right;font-weight:400;font-size:12px}
    .row{padding-top:10px;font-size:13px}.row b{text-align:right}
    @media(prefers-reduced-motion:no-preference){
      .running .steam{opacity:1}.running .steam path{animation:rise 2.8s ease-in-out infinite}
      .running .steam path:nth-child(2){animation-delay:-1.6s}.running .steam path:last-child{animation-delay:-.8s}
      .running .dial{transform-origin:90px 149px;animation:turn 6s linear infinite}
      .running .bar div:after{content:'';position:absolute;inset:0;background:linear-gradient(105deg,transparent 25%,#ffffff70,transparent 75%);animation:sweep 3s ease infinite}
      .done i{animation:pulse 1.3s ease-out 3}
    }
    @media(prefers-reduced-motion:reduce){.bar div{transition:none}}
    @keyframes rise{0%{opacity:0;transform:translateY(6px) scaleY(.85)}45%{opacity:.64}100%{opacity:0;transform:translate(5px,-9px)}}
    @keyframes turn{to{transform:rotate(360deg)}}
    @keyframes sweep{from{transform:translateX(-100%)}to{transform:translateX(110%)}}
    @keyframes pulse{from{box-shadow:0 0 0 0 #28be8066}to{box-shadow:0 0 0 10px transparent}}
    @container(max-width:330px){ha-card{padding:12px}header strong{font-size:14px}.metrics b{font-size:14px}main{gap:7px}}
  `
}
if(!customElements.get('thermomix-tm7'))customElements.define('thermomix-tm7',ThermomixTM7)
