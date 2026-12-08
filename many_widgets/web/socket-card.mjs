import {resolveLanguage, translate} from './locale.mjs'

const validEntity = (entity,domain) => typeof entity==='string' && entity.startsWith(domain+'.') && /^[a-z]+\.[a-z0-9_]+$/.test(entity)
const unavailable = new Set(['unknown','unavailable',''])
const number = value => value == null || unavailable.has(value) || !Number.isFinite(Number(value)) ? null : Number(value)
const labels = {
  current:['Current','Prąd','Strom','Corriente','Courant','Corrente','Corrente'],
  voltage:['Voltage','Napięcie','Spannung','Tensión','Tension','Tensione','Tensão'],
  power:['Power','Moc','Leistung','Potencia','Puissance','Potenza','Potência'],
  today:['Power today','Moc dzisiaj','Leistung heute','Potencia hoy','Puissance aujourd’hui','Potenza oggi','Potência hoje'],
  noHistory:['No history','Brak historii','Kein Verlauf','Sin historial','Aucun historique','Nessuna cronologia','Sem histórico'],
  details:['Measurements','Pomiary','Messwerte','Mediciones','Mesures','Misurazioni','Medições'],
  error:['Switch action failed','Nie udało się przełączyć gniazdka','Schalten fehlgeschlagen','Error al conmutar','Échec de la commutation','Commutazione non riuscita','Falha ao comutar'],
}
const codes = ['en','pl','de','es','fr','it','pt']

export function dayStart(now, timeZone) {
  const format = new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'})
  const day = format.format(now)
  let low = Math.floor(now/1000)-27*3600, high = Math.floor(now/1000)
  while (low+1<high) {
    const mid = Math.floor((low+high)/2)
    if (format.format(mid*1000)===day) high=mid
    else low=mid
  }
  return high*1000
}

export function powerWatts(value,unit) {
  const reading=number(value)
  return reading===null ? null : reading*({kW:1000,MW:1000000,mW:.001}[unit] ?? 1)
}

export function historyPoints(rows,start,end,unit) {
  return rows.map(row=>{
    const stamp=row.lu ?? row.lc
    const time=typeof stamp==='number' ? stamp*1000 : Date.parse(row.last_updated ?? row.last_changed)
    return {time, value:powerWatts(row.s ?? row.state,row.a?.unit_of_measurement ?? row.attributes?.unit_of_measurement ?? unit)}
  }).filter(({time})=>Number.isFinite(time)&&time<=end)
    .map(point=>({...point,time:Math.max(start,point.time)}))
    .sort((a,b)=>a.time-b.time)
}

class ManyWidgetsSocket extends HTMLElement {
  constructor() {
    super()
    this.attachShadow({mode:'open'})
    this.shadowRoot.innerHTML = `<style>
      :host{display:block;height:100%;color:var(--primary-text-color,#182924)}
      ha-card{display:block;height:100%;position:relative;overflow:hidden;box-sizing:border-box;padding:.45rem .75rem;min-height:5rem;background:var(--ha-card-background,var(--card-background-color,#fff))}
      :host([data-sections]) ha-card {
        height:calc(var(--row-size) * var(--row-height,56px) + (var(--row-size) - 1) * var(--row-gap,8px));
      }
      header,.readings{display:flex;align-items:center;justify-content:space-between;gap:.45rem}
      ha-card > header,ha-card > .readings,ha-card > .error{position:relative;z-index:1}
      header .card-name{min-width:0;overflow-wrap:anywhere;color:var(--secondary-text-color,#52635b);font-size:var(--ha-font-size-m,14px);line-height:var(--ha-line-height-condensed,1.3);font-weight:var(--ha-font-weight-medium,500)}
      .readings{justify-content:flex-start;align-items:center;min-height:32px;margin:.05rem 0 0;flex-wrap:wrap}
      .power{display:flex;align-items:baseline;gap:.25rem;font-size:1.75rem;font-weight:500;line-height:1.12;font-variant-numeric:tabular-nums}
      .power small{font-size:.85rem;font-weight:400}
      .energy{margin-inline-start:auto;white-space:nowrap;font-variant-numeric:tabular-nums}
      button,.device-icon{display:inline-grid;place-items:center;flex:none;width:36px;height:36px;box-sizing:border-box;color:var(--secondary-text-color,#52635b)}
      button{font:inherit;cursor:pointer;background:transparent;border:0;border-radius:50%;padding:0}
      button:hover:not(:disabled){background:var(--divider-color,#d7e2db)}
      button:focus-visible{outline:2px solid var(--primary-color,#00795d);outline-offset:1px}
      button:disabled{opacity:.55;cursor:default}
      #toggle{display:inline-flex;justify-content:center;align-items:center;gap:.28rem;width:auto;min-width:42px;padding:0 .5rem;border:1px solid var(--divider-color,#d7e2db);border-radius:8px;font-size:var(--ha-font-size-s,12px);white-space:nowrap}
      .switch-icon{display:grid;place-items:center;flex:none;width:18px;height:18px;line-height:0}
      .switch-icon ha-icon{--mdc-icon-size:18px;width:18px;height:18px}
      .switch-icon ha-icon:defined{display:block}
      .switch-icon .icon-fallback,#switch-state{display:block;line-height:1}
      .switch-icon ha-icon:defined + .icon-fallback{display:none}
      #toggle[aria-pressed=true]{color:var(--state-switch-active-color,var(--primary-color,#00795d));border-color:currentColor}
      ha-icon{--mdc-icon-size:21px}
      ha-icon:not(:defined){display:none}
      ha-icon:defined + .icon-fallback{display:none}
      #info{width:32px;height:32px;align-self:center}
      #info ha-icon{--mdc-icon-size:17px}
      [hidden]{display:none!important}
      .energy,small{font-size:.77rem;color:var(--secondary-text-color,#4e6359)}
      .chart{position:absolute;inset:auto 0 0;pointer-events:none;opacity:.55}
      .chart small{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
      canvas{display:block;width:100%;height:39px}
      dialog{position:absolute;inset:0;box-sizing:border-box;margin:0;width:100%;max-width:none;height:100%;max-height:none;overflow:hidden;background:var(--ha-card-background,var(--card-background-color,#fff));color:inherit;border:0;padding:.6rem .75rem;z-index:2}
      dialog[open]{display:flex;flex-direction:column;gap:.3rem}
      .detail-scroll{min-height:0;overflow:auto;overscroll-behavior:contain}
      dl{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:.35rem .5rem;margin:.25rem 0;font-size:.85rem}
      dd{margin:0;font-variant-numeric:tabular-nums}
      .error{color:var(--error-color,#b00020)}
    </style>
    <ha-card>
      <header><span id="name" class="card-name"></span>
        <button id="toggle" type="button" aria-pressed="false">
          <span class="switch-icon" aria-hidden="true"><ha-icon id="icon"></ha-icon><span class="icon-fallback">⏻</span></span>
          <span id="switch-state" aria-hidden="true"></span>
        </button>
        <span class="device-icon" id="static-icon" aria-hidden="true">
          <ha-icon id="meter-icon"></ha-icon><span class="icon-fallback">ϟ</span>
        </span>
      </header>
      <div class="readings">
        <div class="power" id="power"><span id="watts"></span><small id="watts-unit">W</small></div>
        <button id="info" type="button" aria-controls="overlay" aria-expanded="false">
          <ha-icon icon="mdi:information-outline" aria-hidden="true"></ha-icon><span class="icon-fallback" aria-hidden="true">ⓘ</span>
        </button>
        <span class="energy" id="energy-value"></span>
      </div>
      <small id="error" class="error" role="status" hidden></small>
      <div class="chart" id="chart" hidden><canvas width="480" height="72" role="img"></canvas><small id="history-empty" hidden></small></div>
      <dialog id="overlay" aria-labelledby="measurements">
        <header><strong id="measurements"></strong><button id="close" type="button">×</button></header>
        <div class="detail-scroll" tabindex="0" role="region" aria-labelledby="measurements">
          <dl>
            <dt id="detail-power-label"></dt><dd id="detail-power"></dd>
            <dt id="detail-energy-label"></dt><dd id="detail-energy"></dd>
            <dt id="detail-today-label"></dt><dd id="detail-today"></dd>
            <dt id="current-label"></dt><dd id="current"></dd>
            <dt id="voltage-label"></dt><dd id="voltage"></dd>
          </dl>
        </div>
      </dialog>
    </ha-card>`
    this.$('info').onclick = () => {
      this.$('overlay').show()
      this.$('overlay').querySelector('.detail-scroll').scrollTop=0
      this.$('info').setAttribute('aria-expanded','true')
      this.$('close').focus()
    }
    const close = () => {
      this.$('overlay').close()
      this.$('info').setAttribute('aria-expanded','false')
      this.$('info').focus()
    }
    this.$('close').onclick = close
    this.$('overlay').onkeydown = event => {
      if (event.key==='Escape') {event.stopPropagation();close()}
    }
    this.$('toggle').onclick = () => void this.toggle()
    this.shadowRoot.querySelector('canvas').hidden=true
  }

  $(id) { return this.shadowRoot.getElementById(id) }
  setConfig(config) {
    if ((config.entity && !validEntity(config.entity,'switch')) ||
        !['power_entity','energy_entity'].every(key=>validEntity(config[key],'sensor')) ||
        !['current_entity','voltage_entity','energy_today_entity'].every(key=>!config[key] || validEntity(config[key],'sensor')) ||
        (config.energy_display!==undefined && !['total','today'].includes(config.energy_display)) ||
        (config.energy_display==='today' && !config.energy_today_entity)) {
      throw new Error('Check the configured entity IDs and provide an energy_today_entity when energy_display is today.')
    }
    this.config = {...config}
    this.historyRequest = null
    this.points = []
    this.period = undefined
    this.drawHistory()
    this.render()
  }
  static getStubConfig() {
    return {name:'Power socket',power_entity:'sensor.socket_power',energy_entity:'sensor.socket_energy',show_chart:true}
  }
  set layout(value) { this.toggleAttribute('data-sections',value==='grid') }
  getCardSize() { return 2 }
  getGridOptions() { return {columns:6,rows:2,min_columns:3,min_rows:2} }
  set hass(value) { this._hass=value; this.render() }
  connectedCallback() {
    this.render()
    this.timer=setInterval(()=>this.refreshHistory(),60000)
  }
  disconnectedCallback() { clearInterval(this.timer) }

  render() {
    const hass=this._hass, config=this.config
    if (!hass || !config) return
    const language=resolveLanguage(hass.locale?.language || hass.language)
    const t=key=>labels[key]?.[codes.indexOf(language)] ?? translate(key,language)
    const state=key=>hass.states[config[key]]
    const unit=key=>state(key)?.attributes?.unit_of_measurement
    const format=(value,suffix)=>value===null ? '—' :
      new Intl.NumberFormat(language,{maximumFractionDigits:2}).format(value)+' '+suffix
    const power=powerWatts(state('power_entity')?.state,unit('power_entity'))
    const energyKwh=key=>{
      const value=number(state(key)?.state)
      return value===null ? null : value*({Wh:.001,MWh:1000,GWh:1000000}[unit(key)] ?? 1)
    }
    const total=energyKwh('energy_entity')
    const today=energyKwh('energy_today_entity')
    const daily=config.energy_display==='today'
    this.$('name').textContent=config.name || state('entity')?.attributes?.friendly_name || t('socket')
    this.$('icon').setAttribute('icon',config.icon || 'mdi:power-socket-eu')
    this.$('meter-icon').setAttribute('icon',config.icon || 'mdi:meter-electric-outline')
    this.$('static-icon').hidden=Boolean(config.entity)
    this.$('watts').textContent=power===null?'—':new Intl.NumberFormat(language,{maximumFractionDigits:2}).format(power)
    this.$('watts-unit').hidden=power===null
    this.$('power').setAttribute('aria-label',t('power')+' '+format(power,'W'))
    const energyLabel=t(daily?'energyToday':'energyTotal')
    const energyValue=format(daily?today:total,'kWh')
    this.$('energy-value').textContent=energyValue
    this.$('energy-value').title=energyLabel
    this.$('detail-power-label').textContent=t('power')
    this.$('detail-power').textContent=format(power,'W')
    this.$('detail-energy-label').textContent=t('energyTotal')
    this.$('detail-energy').textContent=format(total,'kWh')
    this.$('detail-today-label').textContent=t('energyToday')
    this.$('detail-today').textContent=format(today,'kWh')
    this.$('detail-today-label').hidden=this.$('detail-today').hidden=!config.energy_today_entity
    this.$('current').textContent=format(number(state('current_entity')?.state),unit('current_entity') ?? 'A')
    this.$('voltage').textContent=format(number(state('voltage_entity')?.state),unit('voltage_entity') ?? 'V')
    this.$('measurements').textContent=t('details')
    for (const [label,key] of [['current','current_entity'],['voltage','voltage_entity']]) {
      this.$(label+'-label').hidden=this.$(label).hidden=!config[key]
    }
    this.$('current-label').textContent=t('current')
    this.$('voltage-label').textContent=t('voltage')
    this.$('info').setAttribute('aria-label',t('details'))
    this.$('info').title=t('details')
    this.$('close').setAttribute('aria-label',t('close'))
    const on=state('entity')?.state==='on'
    const toggle=this.$('toggle')
    toggle.hidden=!config.entity
    const canSwitch=['on','off'].includes(state('entity')?.state)
    toggle.setAttribute('aria-label',t('socketSwitch'))
    toggle.title=canSwitch?t(on?'on':'off'):t('socketSwitch')
    this.$('switch-state').textContent=canSwitch?t(on?'onShort':'offShort'):'—'
    toggle.setAttribute('aria-pressed',String(on))
    toggle.disabled=this.pending || !canSwitch || typeof hass.callService!=='function'
    this.$('error').textContent=t('error')
    this.$('chart').hidden=config.show_chart===false
    this.$('history-empty').textContent=t('noHistory')
    this.shadowRoot.querySelector('canvas').setAttribute('aria-label',t('today'))
    if (!this.$('chart').hidden) void this.refreshHistory()
  }

  async toggle() {
    const entity=this.config.entity, hass=this._hass
    const state=hass.states[entity]?.state
    if (!entity || this.pending || typeof hass.callService!=='function' || !['on','off'].includes(state)) return
    this.pending=true
    this.$('error').hidden=true
    this.render()
    try { await hass.callService('switch',state==='on'?'turn_off':'turn_on',{}, {entity_id:entity}) }
    catch { this.$('error').hidden=false }
    finally { this.pending=false; this.render() }
  }

  async refreshHistory() {
    const config=this.config,hass=this._hass
    if (!this.isConnected || !hass || !config || config.show_chart===false || !hass.states[config.power_entity]) return
    const now=Date.now()
    const timeZone=hass.config?.time_zone
    const timezoneKey=timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone
    if (this.historyRequest?.timezoneKey===timezoneKey && now-this.historyRequest.at<60000) return
    const start=dayStart(now,timeZone)
    const request={at:now,timezoneKey}
    this.historyRequest=request
    let points=[]
    try {
      const result=await hass.callWS({type:'history/history_during_period',start_time:new Date(start).toISOString(),
        end_time:new Date(now).toISOString(),entity_ids:[config.power_entity],minimal_response:true,no_attributes:true,
        significant_changes_only:false})
      points=historyPoints(result?.[config.power_entity] ?? [],start,now,hass.states[config.power_entity].attributes?.unit_of_measurement)
    } catch {}
    if (this.historyRequest!==request) return
    this.points=points
    this.period={start,end:now}
    this.drawHistory()
  }

  drawHistory() {
    const canvas=this.shadowRoot.querySelector('canvas')
    const points=this.points ?? []
    const hasData=points.some(point=>point.value!==null)
    canvas.hidden=!hasData
    this.$('history-empty').hidden=hasData || !this.period
    if (!hasData || !this.period) return
    const {start,end}=this.period
    const context=canvas.getContext('2d')
    const {width,height}=canvas
    const {low,high}=points.reduce((bounds,{value})=>value===null ? bounds :
      {low:Math.min(bounds.low,value),high:Math.max(bounds.high,value)},{low:0,high:1})
    context.clearRect(0,0,width,height)
    const color=getComputedStyle(this).getPropertyValue('--manywidgets-chart-color').trim() || '#ef9439'
    const gradient=context.createLinearGradient(0,0,0,height)
    gradient.addColorStop(0,color)
    gradient.addColorStop(1,'transparent')
    context.lineWidth=2
    context.lineJoin='round'
    context.strokeStyle=color
    context.fillStyle=gradient
    let segment=[]
    const flush=()=>{
      if (!segment.length) return
      context.beginPath()
      for (const [index,[x,y]] of segment.entries()) {
        if (index===0) context.moveTo(x,y)
        else context.lineTo(x,y)
      }
      context.stroke()
      context.lineTo(segment.at(-1)[0],height)
      context.lineTo(segment[0][0],height)
      context.closePath()
      context.save()
      context.globalAlpha=.2
      context.fill()
      context.restore()
      segment=[]
    }
    for (const {time,value} of points) {
      const x=(time-start)/Math.max(1,end-start)*width
      if (value===null) {
        if (segment.length) segment.push([x,segment.at(-1)[1]])
        flush()
      } else {
        const y=height-2-(height-5)*(value-low)/(high-low)
        segment.push([x,y])
      }
    }
    if (segment.length) segment.push([width,segment.at(-1)[1]])
    flush()
  }
}

if (!customElements.get('manywidgets-socket')) {
  customElements.define('manywidgets-socket',ManyWidgetsSocket)
  if (typeof window !== 'undefined') {
    window.customCards ??= []
    window.customCards.push({type:'manywidgets-socket',name:'ManyWidgets Power Socket',description:'Switch, live electrical readings and today’s power history'})
  }
}
