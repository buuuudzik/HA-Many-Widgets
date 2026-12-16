import {heatingRates,nominalRate,volumeLitres} from './shared/kettle-meter.mjs'
import {LitElement,html,svg,css} from 'lit'
import {translate,resolveLanguage} from '../web/locale.mjs'
import {parseHistory,chartPath,chartExtremes} from './shared/history.mjs'
import {kettleArt,artStyles} from './shared/kettle-art.mjs'

const hour=3600000
const domains={temperature:'sensor',target:'number',duration:'number',keepWarm:'switch',start:'switch',status:'sensor'}
const modes=['standby','heating','cooling','warm']
const icons={
  power:'M12 2v10 M6 5a9 9 0 1 0 12 0',
  warm:'M3 19h18M6 15c5-5-4-6 0-12m6 12c5-5-4-6 0-12m6 12c5-5-4-6 0-12',
  chart:'M2 17l6-8 5 5 8-10',
  kettle:'M6 6h11l2 12q0 2-3 2H7q-3 0-3-3L6 6 2 5l3 6M8 3h7m3 4q8-1 1 9',
  target:'M10 14V5a2 2 0 1 1 4 0v9a4 4 0 1 1-4 0M12 10v7',
  duration:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2',
}
const icon=name=>svg`<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d=${icons[name]}/></svg>`
const numeric=value=>String(value??'').trim() && Number.isFinite(Number(value))?Number(value):null

export function limits(key,entity){
  const attributes=entity?.attributes??{}
  const min=numeric(attributes.min)??0
  const max=numeric(attributes.max)??(key==='duration'?720:100)
  const step=numeric(attributes.step)??1
  const valid=value=>Number.isFinite(value)&&value>=min&&value<=max&&step>0&&
    Math.abs((value-min)/step-Math.round((value-min)/step))<1e-6
  return {min,max,step,valid}
}

export class Kettle extends LitElement {
  static properties={hass:{},config:{},history:{state:true},pending:{state:true},error:{state:true},cursor:{state:true}}
  setConfig(config){
    for(const [key,domain] of Object.entries(domains)){
      const id=config.entities?.[key]
      if(typeof id!=='string'||!id.startsWith(domain+'.')||!/^[a-z]+\.[a-z0-9_]+$/.test(id))
        throw new Error(this.t('invalidEntity')+' '+key)
    }
    if(new Set(Object.keys(domains).map(key=>config.entities[key])).size!==6)throw new Error(this.t('invalidEntity'))
    const {capacity_l=1.7,power_w=2200}=config
    if(![capacity_l,power_w].every(n=>Number.isFinite(n)&&n>0))throw new Error(this.t('kettleCapacity')+' / '+this.t('kettleWatts'))
    this.config={...config,capacity_l,power_w}
    this.error=null
  }
  getCardSize(){return 8}
  getGridOptions(){return {columns:12,rows:'auto',min_columns:6}}
  t(key){return translate(key,this.lang)}
  get lang(){return resolveLanguage(this.hass?.locale?.language||this.hass?.language)}
  entity(key){return this.hass?.states?.[this.config?.entities[key]]}
  get metering(){return this.config?.estimate_water===true || this.config?.debug===true}
  get historyIds(){
    const e=this.config.entities
    return this.metering?[e.temperature,e.status].join(','):e.temperature
  }
  get storageKey(){
    return ['mw.kettle',this.hass.kettleDemo?'demo':this.hass.user?.id,this.historyIds,this.config.power_w,this.config.capacity_l].join(':')
  }
  storeMeter(){
    if(this.hass.kettleDemo)return
    try{
      localStorage.setItem(this.storageKey,JSON.stringify({reference:this.reference,last:this.last}))
    }catch{this.error=this.t('kettleStorageFail')}
  }
  record(row){
    const time=Date.parse(row.last_changed||row.last_updated)
    if(!Number.isFinite(time))return
    const status=row.entity_id===this.config.entities.status
    let value=numeric(row.state)
    if(value!==null && this.entity('temperature')?.attributes?.unit_of_measurement==='°F')value=(value-32)*5/9
    if(!status && !['°C','°F',undefined].includes(this.entity('temperature')?.attributes?.unit_of_measurement))value=null
    this.events.set(time+':'+status,status?{time,mode:row.state}:{time,value})
  }
  willUpdate(){
    if(!this.config || !this.hass || !this.metering){this.meterKey=null;this.seenKey=null;return}
    if(this.meterKey!==this.storageKey){
      this.meterKey=this.storageKey
      this.events=new Map()
      this.last=this.reference=undefined
      try{
        const saved=JSON.parse(localStorage.getItem(this.storageKey))
        if(saved?.reference>0 && Number.isFinite(saved.reference))this.reference=saved.reference
        if(Number.isFinite(saved?.last?.rate) && Number.isFinite(saved.last.time))this.last=saved.last
      }catch{}
    }
    const temp=this.entity('temperature'),status=this.entity('status')
    if(this.seenTemp===temp && this.seenStatus===status && this.seenHistory===this.history && this.seenKey===this.meterKey)return
    this.seenKey=this.meterKey
    this.seenTemp=temp
    this.seenStatus=status
    this.seenHistory=this.history
    for(const key of ['temperature','status']){
      const row=this.entity(key)
      if(row)this.record({...row,entity_id:this.config.entities[key]})
    }
    for(const [key,event] of this.events)if(event.time<Date.now()-hour)this.events.delete(key)
    const result=heatingRates([...this.events.values()])
    this.current=status?.state==='heating' && numeric(temp?.state)!==null?result.current:null
    if(result.last && (!this.last || result.last.time>this.last.time)){
      this.last=result.last
      this.storeMeter()
    }
  }
  get baseline(){return this.reference??nominalRate(this.config.power_w)}
  calibrate(litres){
    this.reference=litres==null?undefined:this.last.rate*litres
    this.error=null
    this.storeMeter()
    this.requestUpdate()
  }
  diagnostics(){
    const rate=value=>value.toFixed(1)+' °C/min'
    const last=this.last
    return html`<div class="meter">
      <strong>${this.t('kettleMeterDebug')}</strong>
      ${this.current?html`<div>${this.t('kettle_heating')} · ${rate(this.current.rate)}</div>`:''}
      <div>${this.t('kettleLastHeat')} · ${last?rate(last.rate)+' · '+new Date(last.time).toLocaleString(this.lang,{dateStyle:'short',timeStyle:'short'}):'—'}</div>
      <div>1 l · ${rate(this.baseline)}</div>
      ${last?html`<form @submit=${e=>{
        e.preventDefault()
        this.calibrate(e.target.elements.litres.valueAsNumber)
      }}>
        <label>${this.t('kettleKnown')} (l)
          <input required name="litres" type="number" step="any" min="0.001" max=${this.config.capacity_l} placeholder="1.0">
        </label>
        <button>${this.t('kettleCalibrate')}</button>
      </form>`:''}
      ${this.reference?html`<button @click=${()=>this.calibrate(null)}>${this.t('kettleRestoreRate')}</button>`:''}
    </div>`
  }
  connectedCallback(){
    super.connectedCallback()
    this.timer=setInterval(()=>this.load(),60000)
    this.load()
  }
  disconnectedCallback(){
    clearInterval(this.timer)
    this.token=null
    this.source=null
    super.disconnectedCallback()
  }
  updated(){
    if(this.isConnected && this.config && this.hass && this.source!==this.historyIds)this.load()
  }
  async load(){
    if(!this.isConnected||!this.config||!this.hass)return
    const id=this.config.entities.temperature
    if(this.source!==this.historyIds){this.history=undefined;this.cursor=null}
    this.source=this.historyIds
    const token=this.token=Symbol()
    const end=Date.now(), start=end-hour
    try{
      const data=await this.hass.callApi('GET','history/period/'+encodeURIComponent(new Date(start).toISOString())+
        '?filter_entity_id='+encodeURIComponent(this.historyIds)+'&end_time='+encodeURIComponent(new Date(end).toISOString())+
        '&no_attributes&significant_changes_only=0')
      const {points}=parseHistory(data,[['points',id,row=>numeric(row.state)]],start,end)
      if(this.token===token){
        if(this.metering && this.events)for(const group of data)for(const row of group)this.record(row)
        this.history={points,start,end}
      }
    }catch{
      if(this.token===token)this.history=null
    }
  }
  async command(key,value){
    if(!this.hass?.callService||this.pending)return
    const domain=domains[key],entity=this.entity(key)
    const data={entity_id:this.config.entities[key]}
    let service
    if(domain==='number'){
      if(numeric(entity?.state)===null||!limits(key,entity).valid(value)||Number(entity.state)===value)return
      service='set_value'
      data.value=value
    }else if(domain==='switch' && ['on','off'].includes(entity?.state)){
      service=entity.state==='on'?'turn_off':'turn_on'
    }else return
    this.error=null
    this.pending=key
    try{await this.hass.callService(domain,service,data)}
    catch(err){this.error=this.t('kettleError')+(err?.message?' · '+err.message:'')}
    finally{this.pending=null}
  }
  stepper(key){
    const entity=this.entity(key), value=numeric(entity?.state)
    const {min,max,step,valid}=limits(key,entity)
    const disabled=value===null||!!this.pending||!this.hass.callService
    const label=this.t(key==='target'?'kettleTarget':'kettleDuration')
    const unit=entity?.attributes?.unit_of_measurement||(key==='target'?'°C':'min')
    const adjust=sign=>{
      const next=Number((value+sign*step).toFixed(6))
      return html`<button aria-label=${label+(sign>0?' +':' −')} ?disabled=${disabled||!valid(next)}
        @click=${()=>this.command(key,next)}>${sign>0?'+':'−'}</button>`
    }
    return html`<div class="setting">
      <label for=${key}>${icon(key)}${label}</label>
      <div class="stepper">${adjust(-1)}
        <div><input id=${key} type="number" aria-label=${label} min=${min} max=${max} step=${step} placeholder="—"
          .value=${value===null?'':String(value)} ?disabled=${disabled}
          @keydown=${e=>{if(e.key==='Enter')e.target.blur()}}
          @change=${async e=>{
            const input=e.target
            if(input.value && input.checkValidity())await this.command(key,input.valueAsNumber)
            input.value=numeric(this.entity(key)?.state)??''
          }}><span>${unit}</span></div>
        ${adjust(1)}</div>
    </div>`
  }
  toggle(key){
    const state=this.entity(key)?.state
    const on=state==='on',known=on||state==='off',keep=key==='keepWarm'
    const label=this.t(keep?'kettleKeep':on?'kettleStop':'kettleStart')
    return html`<button class=${keep?'keep':'power'} aria-pressed=${on}
      ?disabled=${!known||!!this.pending||!this.hass.callService} @click=${()=>this.command(key)}>
      ${icon(keep?'warm':'power')}${this.pending===key?'…':!known&&!keep?this.t('kettleUnavailable'):label}
      ${keep?html`<i></i>`:''}
    </button>`
  }
  chart(temp,unit){
    const heading=html`<div class="chartHead">${icon('chart')}${this.t('kettleTemperature')}<small>${this.t('kettleHistory')}</small></div>`
    const stats=chartExtremes(this.history?.points??[])
    if(!stats)return html`${heading}<div class="empty">${this.history===undefined?'…':this.t('kettleNoData')}</div>`
    const {start,end}=this.history
    const points=this.history.points.slice()
    if(temp!==null)points[points.length-1]={time:end,value:temp}
    const low=Math.floor(Math.min(stats.min,temp??Infinity)/10)*10
    const high=Math.max(low+20,Math.ceil(Math.max(stats.max,temp??-Infinity)/10)*10)
    const y=v=>6+60*(high-v)/(high-low)
    const path=chartPath(points,start,end,y,300)
    const fill=path.split('M').slice(1).map(segment=>{
      const first=segment.split(',')[0],last=segment.split('L').at(-1).split(',')[0]
      return 'M'+segment+'L'+last+',72H'+first+'Z'
    }).join('')
    const timeLabel=time=>new Date(time).toLocaleTimeString(this.lang,{hour:'2-digit',minute:'2-digit',hour12:false,timeZone:this.hass.config?.time_zone})
    const hover=this.cursor==null?null:points.findLast(p=>p.time<=start+this.cursor*hour)
    return html`${heading}<div class="plot">
      <div class="scale">${[high,(high+low)/2,low].map(n=>html`<span>${n}°</span>`)}</div>
      <div class="graph" @pointermove=${e=>{
        const box=e.currentTarget.getBoundingClientRect()
        this.cursor=Math.max(0,Math.min(1,(e.clientX-box.left)/box.width))
      }} @pointerleave=${()=>this.cursor=null} @pointercancel=${()=>this.cursor=null}>
        <svg viewBox="0 0 300 72" preserveAspectRatio="none" role="img" aria-label=${this.t('kettleHistory')+' '+stats.min+'–'+stats.max+unit}>
          <defs><linearGradient id="area" x2="0" y2="1"><stop stop-color="var(--line)" stop-opacity=".33"/>
            <stop offset="1" stop-color="var(--line)" stop-opacity=".015"/></linearGradient></defs>
          ${[6,36,66].map(v=>svg`<path d=${'M0 '+v+'H300'} stroke="var(--edge)" stroke-dasharray="3 4"/>`)}
          <path d=${fill} fill="url(#area)"/>
          <path d=${path} stroke="var(--line)" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" fill="none" vector-effect="non-scaling-stroke"/>
        </svg>
        ${temp!==null?html`<i class="point" style=${'top:'+y(temp)/72*100+'%'}></i>`:''}
        ${hover?html`<div class="marker" style=${'left:'+this.cursor*100+'%'}></div>
          <div class="tip" style=${'left:'+Math.max(22,Math.min(78,this.cursor*100))+'%'}>${timeLabel(start+this.cursor*hour)} · ${hover.value??'—'}${unit}</div>`:''}
        <div class="axis">${[0,15,30,45].map(n=>html`<span>${timeLabel(start+n*60000)}</span>`)}<span>${this.t('kettleNow')}</span></div>
      </div>
    </div>`
  }
  render(){
    if(!this.hass||!this.config)return html``
    const reading=this.entity('temperature')
    const temp=numeric(reading?.state),unit=reading?.attributes?.unit_of_measurement||'°C'
    const state=this.entity('status')?.state
    const mode=modes.includes(state)?state:'unknown'
    const enabled=this.config.estimate_water===true
    const volume=enabled && this.current?volumeLitres(this.baseline,this.current.rate):null
    const capacity=this.config.capacity_l
    const hot=temp!==null && temp>=(unit==='°F'?158:70)
    const display=temp===null?'—':temp.toLocaleString(this.lang,{maximumFractionDigits:1})
    return html`<ha-card>
      <section class=${mode+(hot?' hot':'')}>
        <header>${icon('kettle')}<h2>${this.config.title||this.t('smart-kettle')}</h2>
          <span class="badge"><i></i>${this.t(mode==='unknown'?'kettleUnavailable':'kettle_'+mode)}</span>
        </header>
        <div class="scene" role="img" aria-label=${this.t('kettleTemperature')+' '+display+unit}>
          ${kettleArt(display,unit,enabled && volume==null?null:enabled?volume/capacity:undefined)}
        </div>
        ${enabled && mode==='heating'?html`<div class="volume">${volume==null?this.t('kettleMeasuring'):
          (volume>capacity?'> ':'≈ ')+Math.min(volume,capacity).toLocaleString(this.lang,{maximumFractionDigits:2})+' l'}</div>`:''}
        <div class="chart">${this.chart(temp,unit)}</div>
        <div class="controls">${this.stepper('target')}${this.stepper('duration')}</div>
        <div class="actions">${this.toggle('keepWarm')}${this.toggle('start')}</div>
        ${this.config.debug===true?this.diagnostics():''}
        ${this.error?html`<p role="alert">${this.error}</p>`:''}
      </section>
    </ha-card>`
  }
  static styles=[artStyles,css`
    :host {display:block;min-width:0;container-type:inline-size}
    * {box-sizing:border-box}
    ha-card {display:block;overflow:hidden;border-radius:20px;background:var(--ha-card-background,var(--card-background-color,var(--paper,#fff)));color:var(--primary-text-color,var(--ink,#202934))}
    section {--aqua:#c6efff;--deep:#55afd6;--line:#338ac2;--mist:#7899a9;
      --edge:color-mix(in srgb,currentColor 13%,transparent);--soft:color-mix(in srgb,currentColor 5%,transparent);
      --muted:var(--secondary-text-color,color-mix(in srgb,currentColor 70%,transparent));
      font:14px/1.35 system-ui,sans-serif;padding:16px;position:relative;isolation:isolate}
    .heating,.warm,.hot {--aqua:#ffe3a3;--deep:#f58d36;--line:#ea7323;--mist:#c17d47}
    .cooling {--line:#438fbc;--mist:#77a5bf}
    .unknown {--aqua:#dfebec;--deep:#98aaae;--line:#889698}
    .scene {position:relative;height:clamp(158px,55cqw,226px);margin:-4px 0 2px}
    .scene::before {content:'';position:absolute;inset:-48px -16px -6px;z-index:-1;
      background:radial-gradient(ellipse at 50% 63%,color-mix(in srgb,var(--deep) 21%,transparent),transparent 69%)}
    header,h2,.badge,.chartHead,.axis,.stepper,.stepper div,label,button,.actions {display:flex;align-items:center}
    header {gap:8px;position:relative;z-index:1}
    .icon {height:18px;width:18px;fill:none;stroke:currentColor;stroke-width:1.85;stroke-linecap:round;stroke-linejoin:round;flex:none}
    header>.icon {height:23px;width:23px}
    h2 {margin:0;flex:1;font-size:17px;font-weight:680;letter-spacing:-.4px;overflow-wrap:anywhere;min-width:0}
    .badge {gap:7px;padding:6px 10px;border-radius:40px;font-size:12px;font-weight:620;background:color-mix(in srgb,var(--line) 13%,transparent)}
    .badge i,.point {background:var(--line);width:7px;height:7px;border-radius:50%}
    .heating .badge i,.heating .point {animation:heat 2s infinite}
    @keyframes heat {0%{box-shadow:0 0 0 0 #f88d4088}100%{box-shadow:0 0 0 6px #f88d4000}}
    .chart {margin:4px 0 15px}
    .chartHead {gap:6px;font-size:13px;font-weight:640}
    .chartHead .icon {color:var(--line)}
    small {margin-left:auto;font-size:11px;color:var(--muted);font-weight:500}
    .plot {display:grid;grid-template-columns:30px 1fr;gap:7px;margin:12px 6px 0 0;font-variant-numeric:tabular-nums}
    .graph {position:relative;cursor:crosshair;touch-action:pan-y}
    .graph svg {display:block;width:100%;height:72px;overflow:visible}
    .scale,.axis {font-size:10px;color:var(--muted);justify-content:space-between}
    .scale {display:flex;height:74px;flex-direction:column;text-align:right}
    .axis {margin-top:5px}
    .point {position:absolute;right:0;transform:translate(50%,-50%);outline:1.5px solid var(--ha-card-background,#fff)}
    .marker,.tip {pointer-events:none;position:absolute;top:0}
    .marker {height:72px;border-left:1px dashed var(--line)}
    .tip {background:#202934;color:#fff;white-space:nowrap;transform:translate(-50%,-80%);padding:4px 7px;font-size:11px;border-radius:6px}
    .empty {height:95px;display:grid;place-items:center;color:var(--muted);font-size:12px}
    .controls,.actions {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
    .setting {background:var(--soft);border:1px solid color-mix(in srgb,currentColor 6%,transparent);border-radius:14px;padding:10px 8px 8px;display:flex;flex-direction:column}
    label {font-size:11.5px;line-height:1.25;color:var(--muted);justify-content:center;text-align:center;gap:3px;font-weight:540;flex:1}
    label .icon {width:15px;height:15px}
    .stepper {justify-content:space-between;margin-top:8px}
    button,input {font:inherit;color:inherit;background:transparent;border:none;min-width:0}
    button {justify-content:center;cursor:pointer;transition:transform .15s,background .2s}
    button:enabled:active {transform:scale(.94)}
    button:disabled,input:disabled {opacity:.5;cursor:default}
    :focus-visible {outline:2px solid var(--line);outline-offset:1px}
    .stepper button {padding:0;width:30px;height:30px;flex:none;font-size:20px;border-radius:10px;
      background:var(--edge);box-shadow:0 1px 3px #14243418}
    .stepper div {justify-content:center;gap:2px;min-width:0}
    .stepper input {appearance:textfield;-moz-appearance:textfield;width:3.1ch;padding:0;text-align:center;font-size:18px;font-weight:650;font-variant-numeric:tabular-nums}
    input::-webkit-inner-spin-button,input::-webkit-outer-spin-button {-webkit-appearance:none;margin:0}
    .stepper span {font-size:11px;color:var(--muted)}
    .volume {text-align:center;font-weight:650;margin:0 auto 10px;background:var(--soft);border-radius:18px;padding:4px 12px;width:fit-content}
    .meter {margin-top:12px;padding:12px;background:var(--soft);border-radius:14px;font-size:13px;line-height:1.6}
    .meter form {display:flex;align-items:end;flex-wrap:wrap;gap:8px}
    .meter label {display:grid;text-align:left;flex:1}
    .meter input,.meter button {padding:8px;border-radius:9px;background:var(--edge);margin-top:5px;width:100%}
    .meter button {width:auto;font-weight:600}
    .actions {margin-top:10px}
    .actions button {padding:10px 6px;border-radius:13px;gap:6px;font-size:13px;font-weight:620;min-height:45px}
    .power {background:linear-gradient(120deg,#ffb348,#ff903f);color:#3f210f;box-shadow:0 3px 8px #f2823029}
    .power[aria-pressed=true] {background:linear-gradient(120deg,#ffae4d,#ff8050)}
    .keep {border:1px solid var(--edge)}
    .keep[aria-pressed=true] {background:#f4933021;border-color:#ef923c88}
    .keep i {width:26px;height:16px;border-radius:18px;background:#95a0ab;flex:none}
    .keep i::before {content:'';display:block;width:12px;height:12px;border-radius:50%;margin:2px;background:white;transition:transform .2s}
    .keep[aria-pressed=true] i {background:#e47921}
    .keep[aria-pressed=true] i::before {transform:translateX(10px)}
    p {font-size:12px;margin:10px 0 0;color:var(--error-color,#c34228);overflow-wrap:anywhere}
    @container(max-width:350px){
      section {padding:12px}
      .controls,.actions {gap:7px}
      .setting {padding:8px 5px}
      .stepper button {width:26px;height:28px}
      .stepper input {font-size:16px}
      label .icon,.keep .icon {display:none}
      .actions button {font-size:12px}
    }
    @container(max-width:286px){
      .controls,.actions {grid-template-columns:1fr}
      header {flex-wrap:wrap}
      .axis span:nth-child(even){display:none}
      .chartHead {flex-wrap:wrap}
    }
    @media(prefers-reduced-motion:reduce){
      .heating .badge i,.heating .point {animation:none}
      * {transition:none!important}
    }
  `]
}
if(!customElements.get('smart-kettle'))customElements.define('smart-kettle',Kettle)
