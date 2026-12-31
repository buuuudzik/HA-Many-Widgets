import {LitElement,html,css,svg} from 'lit'
import {resolveLanguage,translate} from '../web/locale.mjs'
import {modelY} from './shared/model-y.mjs'

import {parseHistory,chartPath,chartExtremes} from './shared/history.mjs'
import {readings,preparationEnergy,chargingTotals,sessionBalance,temperatures,degrees,temperatureTimes} from './shared/tesla-states.mjs'
const doors=['front_driver_door','front_passenger_door','rear_driver_door','rear_passenger_door']
const details=['frunk','trunk','charge_port_door','charge_cable','charging','user_present']
class TeslaModelY extends LitElement {
  hours=6
  hiddenTemps=new Set()
  static properties={dark:{state:true},series:{state:true},data:{state:true},lang:{state:true},config:{state:true},draft:{state:true},pending:{state:true},error:{state:true}}
  static styles=css`
    :host{display:block;font:14px var(--ha-font-family-body,system-ui)}
    ha-card[data-theme=dark]{color-scheme:dark}
    ha-card[data-theme=light]{color-scheme:light}
    ha-card{
      display:block;container-type:inline-size;--edge:16px;border-radius:18px;overflow:hidden;
      --surface:light-dark(#fff,#191f28);
      --ink:light-dark(#202837,#f0f4fc);
      --muted:var(--secondary-text-color,light-dark(#526178,#bbc8da));
      --panel:light-dark(#8194ac12,#a1c4f51a);
      --control:light-dark(#618cd520,#83b8ff29);
      --accent:light-dark(#2264cc,#92c6ff);
      --selected-text:light-dark(#fff,#092849);
      --line:light-dark(#8793aa44,#a0bcdf52);
      --outside:light-dark(#2374ce,#73baff);
      --inside:light-dark(#bb6908,#ffbb60);
      --minimum:light-dark(#09867b,#4de0bf);
      --maximum:light-dark(#cd385e,#ff86a4);
      background:var(--ha-card-background,var(--card-background-color,var(--surface)));
      color:var(--primary-text-color,var(--ink))
    }
    button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
    header,footer,.row{display:flex;align-items:center;justify-content:space-between;gap:8px}
    header{padding:18px var(--edge) 4px}header small{margin-top:4px;letter-spacing:.04em}strong{font-size:17px}small{display:block;font-size:11px;color:var(--muted)}
    .stage{position:relative;background:radial-gradient(ellipse at 50% 62%,light-dark(#7d92ac42,#91b7e873),transparent 74%)}
    canvas{display:block;width:100%;aspect-ratio:1.75;touch-action:pan-y;cursor:grab}
    .stage button{position:absolute;bottom:4px;right:var(--edge);border:0;border-radius:50%;background:var(--control);color:inherit;width:36px;height:36px;cursor:pointer;font-size:21px}
    .grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:0 var(--edge)}
    .row{padding:11px 12px;gap:6px 10px;border-radius:12px;background:var(--panel);font-size:12px;flex-wrap:wrap}
    .row b{font-weight:550}.active{background:light-dark(#ffaf2426,#ffb24024)}.on{background:light-dark(#16bb8526,#32dcab21)}
    .active b,.active ha-icon{color:light-dark(#854600,#ffd08a)}
    .on b,.on ha-icon{color:light-dark(#00674f,#6debc6)}
    .wide{grid-column:1/-1}.wide b{text-align:right}
    .balance{margin:8px var(--edge) 0;padding:12px;background:var(--panel);border-radius:12px;font-size:12px;display:grid;gap:8px}
    .balance>.period{border:0;padding:0}
    .balance>div{display:flex;justify-content:space-between;gap:4px;flex-wrap:wrap}
    .balance b{font-variant-numeric:tabular-nums}
    .balance .split{height:7px;background:#df912c;border-radius:6px;overflow:hidden}
    .split i{background:#109675}
    .power{overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
    footer{flex-wrap:wrap}
    .odometer{display:flex;justify-content:space-between;align-items:center;width:100%;font-variant-numeric:tabular-nums}
    footer{padding:16px var(--edge) 18px;font-variant-numeric:tabular-nums}
    ha-icon{--mdc-icon-size:16px;margin-right:4px;vertical-align:middle}
    .badge{padding:6px 9px;border-radius:13px;font-size:12px;background:var(--control);white-space:nowrap}
    .battery{margin:14px var(--edge) 20px;font-variant-numeric:tabular-nums}
    .levels{display:flex;justify-content:space-between;font-size:13px;gap:6px;flex-wrap:wrap}
    .levels b{font-size:16px}
    .rail{height:42px;position:relative;margin:6px 10px 8px;direction:ltr}
    .track{position:absolute;inset:17px 0;height:8px;background:light-dark(#8793aa38,#9cb5d65c);border-radius:8px}
    .fill{height:100%;border-radius:8px;background:linear-gradient(90deg,light-dark(#109675,#21b993),light-dark(#25cf95,#67f3c7))}
    .tick,.marker{position:absolute;top:6px;height:30px;width:2px;background:currentColor;opacity:.45}
    .marker{top:11px;width:14px;height:14px;transform:translateX(-50%);border:3px solid var(--surface);
      background:var(--accent);border-radius:50%;box-shadow:0 1px 5px #17284855;opacity:1}
    .rail input{position:absolute;top:0;height:42px;margin:0;opacity:0;cursor:ew-resize;appearance:none;background:none;padding:0}
    .rail input::-webkit-slider-thumb{appearance:none;width:22px;height:22px}
    .rail input::-moz-range-thumb{width:22px;height:22px;border:none}
    .rail:focus-within .marker{outline:2px solid var(--accent);outline-offset:2px}
    .presets{display:grid;grid-template-columns:repeat(5,minmax(0,58px));gap:6px;justify-content:end}
    .presets button{border:0;border-radius:12px;padding:0 6px;height:40px;font:inherit;font-weight:600;cursor:pointer;background:var(--control);color:inherit}
    .presets button[aria-pressed=true],.period button[aria-pressed=true]{background:var(--accent);color:var(--selected-text);font-weight:650}
    .presets button:disabled{opacity:.78;cursor:default}
    .presets small{grid-column:1/-1}
    .presets small:empty{display:none}
    @container (max-width:480px){
      .row:not(.wide){flex-direction:column;align-items:flex-start;justify-content:flex-start}
      .row:not(.wide) b{margin-top:auto;font-size:14px}
    }
    @container (min-width:481px){
      header,.battery,.grid,footer,.stage,.thermal{--edge:22px}
    }
    @container (max-width:330px){
      header,.battery,.grid,footer,.stage,.thermal{--edge:12px}
      .row{padding:10px}.levels{font-size:12px}.levels b{font-size:14px}
      .presets{gap:4px}
      .presets button{padding:0 2px;font-size:13px}
    }
    .thermal{padding:0 var(--edge) 18px;font-variant-numeric:tabular-nums}
    .period,.time,.axis{display:flex;justify-content:space-between;gap:6px}
    .period{align-items:center;border-top:1px solid var(--line);padding-top:14px;flex-wrap:wrap}
    .period div{display:flex;gap:4px}
    .period button{background:transparent;border:0;border-radius:10px;font:inherit;color:inherit;padding:9px;cursor:pointer;font-size:13px}
    .plot{margin-top:12px;padding:12px 14px;background:var(--panel);border-radius:14px}
    .legend{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
    @container (min-width:525px){.legend{grid-template-columns:repeat(4,minmax(0,1fr))}}
    .legend button{display:flex;flex-direction:column;justify-content:space-between;font:inherit;text-align:left;color:inherit;background:light-dark(#fff9,#0002);border:1px solid var(--line);border-radius:10px;padding:8px;cursor:pointer}
    .legend button[aria-pressed=false]{color:var(--muted);border-style:dashed;background:transparent}
    .legend button[aria-pressed=false] i{background:transparent!important;box-shadow:inset 0 0 0 1px currentColor}
    .legend span{font-size:11.5px}.legend b{display:block;font-size:17px;margin-top:3px}
    .legend i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:6px}
    .graph{display:grid;grid-template-columns:auto 1fr;gap:6px 9px;margin-top:18px;font-size:11px}
    .graph svg{width:100%;height:120px;display:block;min-width:0}
    .time{grid-column:2;display:grid;grid-template-columns:1fr 1fr 1fr;gap:0}.time span:nth-child(2){text-align:center}.time span:last-child{text-align:right}.axis{flex-direction:column;text-align:right}
    .time,.axis{color:var(--muted)}.plot small{margin-top:12px}
    .drive{background:#428bf02b}
  `
  setConfig(config){
    if(!config?.entities || typeof config.entities!=='object' || Array.isArray(config.entities))
      throw Error('tesla-model-y: entities')
    this.resetLimit()
    this.config=config
    if(this.lastHass)this.hass=this.lastHass
  }
  set hass(hass){
    this.lastHass=hass
    this.dark=hass.themes?.darkMode
    if(!this.config)return
    this.lang=resolveLanguage(hass.locale?.language||hass.language)
    const data=readings(this.config.entities,hass.states)
    data.timeZone=hass.locale?.time_zone==='local'?undefined:hass.config?.time_zone
    data.unit=hass.config?.unit_system?.temperature==='°F'?'°F':'°C'
    for(const k of temperatures)data[k]=degrees(hass.states[this.config.entities[k]],data.unit)
    const attrs=hass.states[this.config.entities.charge_limit]?.attributes||{}
    data.min=Number(attrs.min??50)
    data.max=Number(attrs.max??100)
    data.step=Number(attrs.step??1)
    data.control=this.config.entities.charge_limit?.startsWith('number.') &&
      typeof hass.callService==='function' && data.charge_limit!=null &&
      data.min>=0 && data.min<data.max && data.max<=100 && data.step>0 && Number.isFinite(data.step)
    if(this.pending!=null && this.pending===data.charge_limit)this.resetLimit()
    if(!data.control)this.draft=null
    for(const key of ['speed','battery_range'])
      data[key+'Unit']=hass.states[this.config.entities[key]]?.attributes?.unit_of_measurement
    if(JSON.stringify(data)!==JSON.stringify(this.data))this.data=data
    this.refreshHistory()
  }
  resetLimit(error=false){
    clearTimeout(this.timer)
    this.pending=null
    this.draft=null
    this.error=error
  }
  allowed(value){
    const d=this.data
    return d.control && this.pending==null && value>=d.min && value<=d.max &&
      Math.abs((value-d.min)/d.step-Math.round((value-d.min)/d.step))<1e-6
  }
  async setLimit(value){
    this.draft=null
    if(!this.allowed(value)||value===this.data.charge_limit)return
    this.error=false
    this.pending=value
    const timer=this.timer=setTimeout(()=>this.resetLimit(true),20000)
    try{
      await this.lastHass.callService('number','set_value',{
        entity_id:this.config.entities.charge_limit,value
      })
    }catch{
      if(this.timer===timer && this.pending!=null)this.resetLimit(true)
    }
  }
  battery(t){
    const d=this.data,limit=this.draft??this.pending??d.charge_limit
    if(!this.config.entities.battery_level&&!this.config.entities.charge_limit)return ''
    const pct=v=>v==null?'—':v+'%'
    return html`<section class="battery">
      <div class="levels"><span>${t('battery_level')} <b>${pct(d.battery_level)}</b></span>
        <span>${t('charge_limit')} <b>${pct(d.charge_limit)}</b></span></div>
      <div class="rail">
        <div class="track"><div class="fill" style="width:${d.battery_level??0}%"></div></div>
        <i class="tick" style="left:80%"></i><i class="tick" style="right:0"></i>
        ${limit==null?'':html`<i class="marker" style="left:${limit}%"></i>`}
        ${!d.control?'':html`<input type="range" min=${d.min} max=${d.max} step=${d.step}
          style="left:calc(${d.min}% - 11px);width:calc(${d.max-d.min}% + 22px)"
          aria-label=${t('charge_limit')} aria-valuetext=${pct(limit)} .value=${String(limit)}
          ?disabled=${this.pending!=null}
          @input=${e=>{this.error=false;this.draft=e.target.valueAsNumber}}
          @pointercancel=${()=>{this.draft=null}}
          @change=${e=>this.setLimit(e.target.valueAsNumber)}>`}
      </div>
      <div class="presets"><small role="status">${this.error?t('limit_error'):
        this.pending!=null?'→ '+pct(limit)+' …':this.draft!=null?'→ '+pct(limit):''}</small>
        ${[80,85,90,95,100].map(v=>html`<button type="button" aria-pressed=${d.charge_limit===v}
          aria-label="${t('charge_limit')} ${v}%" ?disabled=${!this.allowed(v)}
          @click=${()=>this.setLimit(v)}>${v}%</button>`)}
      </div>
    </section>`
  }
  async refreshHistory(){
    const hass=this.lastHass
    if(!this.isConnected || !this.data || !hass)return
    const unit=this.data.unit
    const metrics=temperatures.filter(k=>/^sensor\.[a-z0-9_]+$/.test(this.config.entities[k]))
      .map(k=>[k,this.config.entities[k],state=>degrees(state,unit)])
    const entities=this.config.entities
    if(entities.external_charger_power && entities.charge_energy_added){
      for(const field of ['external_charger_power','charge_energy_added','energy_remaining','battery_heater','preconditioning_enabled']){
        const id=entities[field]
        if(/^(binary_)?sensor\.[a-z0-9_]+$/.test(id))metrics.push([field,id,state=>readings({[field]:id},{[id]:state})[field]])
      }
    }
    const key=JSON.stringify([metrics,hass.user?.id,unit,typeof hass.callApi,this.hours])
    if(key!==this.historyKey){
      this.historyKey=key
      this.series=null
      this.nextRefresh=0
    }
    const end=Date.now()
    if(!metrics.length || !hass.callApi || end<this.nextRefresh)return
    const start=end-this.hours*3600000
    const params=new URLSearchParams({filter_entity_id:metrics.map(m=>m[1]).join(','),
      end_time:new Date(end).toISOString(),significant_changes_only:'0'})
    const token=this.historyToken=Symbol()
    this.loading=true
    this.nextRefresh=end+300000
    try{
      const response=await hass.callApi('GET','history/period/'+encodeURIComponent(new Date(start).toISOString())+'?'+params)
      if(token===this.historyToken && this.historyKey===key)
        this.series={start,end,points:parseHistory(response,metrics,start,end)}
    }catch{
      if(token===this.historyToken && this.historyKey===key)this.series=null
    }
    finally{if(token===this.historyToken){this.loading=false;this.requestUpdate()}}
  }
  period(t,title){
    return html`
      <div class="period"><b>${t(title)}</b><div>${[1,6,24].map(h=>html`
        <button type="button" aria-pressed=${this.hours===h} @click=${()=>{
          this.hours=h;this.refreshHistory()
        }}>${h} h</button>`)}</div></div>
    `
  }
  energyPanel(t){
    const e=this.config.entities
    if(!e.external_charger_power||!e.charge_energy_added)return ''
    const {input,battery,net}=this.series?chargingTotals(this.series):{}
    const balance=sessionBalance(input,e.energy_remaining?net:battery)
    const energy=n=>n==null?'—':n.toLocaleString(this.lang,{maximumFractionDigits:2})+' kWh'
    const line=(key,n,share)=>html`<div><span>${t(key)}</span><b>${energy(n)}${share==null?'':' · '+share.toLocaleString(this.lang,{style:'percent',maximumFractionDigits:1})}</b></div>`
    return html`<section class="balance">
      ${this.period(t,'balance')}
      ${input==null||battery==null||(e.energy_remaining&&net==null)?html`<small>${this.loading?'…':t('no_history')}</small>`:''}
      ${line('wall_energy',input)}
      ${balance?html`<div class="split"><i style="width:${balance.share*100}%"></i></div>`:''}
      ${e.energy_remaining?line('net_energy',net,balance?.share):line('charge_energy_added',battery,balance?.share)}
      ${line('other_energy',balance?.other,balance?1-balance.share:null)}
      <small>${t('session_hint')}</small>
      ${e.energy_remaining?line('charge_energy_added',battery):''}
      ${e.battery_heater||e.preconditioning_enabled?html`
        ${line('during_prep',this.series?preparationEnergy(this.series):null)}
        <small>${t('prep_hint')}</small>`:''}
    </section>`
  }
  thermalPanel(t){
    if(!temperatures.some(k=>this.config.entities[k]))return ''
    const colors=['var(--outside)','var(--inside)','var(--minimum)','var(--maximum)']
    const fmt=new Intl.NumberFormat(this.lang,{maximumFractionDigits:1})
    const chart=keys=>{
      keys=keys.filter(k=>this.config.entities[k])
      if(!keys.length)return ''
      const {start,end,points={}}=this.series||{}
      const visible=keys.filter(k=>!this.hiddenTemps.has(k))
      const bounds=chartExtremes(visible.flatMap(k=>points[k]||[]))
      const low=Math.floor(bounds?.min??0),high=Math.max(low+1,Math.ceil(bounds?.max??0))
      const y=v=>5+110*(high-v)/(high-low)
      const color=k=>colors[temperatures.indexOf(k)]
      return html`<div class="plot">
        <div class="legend">${keys.map(k=>html`<button type="button" aria-pressed=${!this.hiddenTemps.has(k)}
          @click=${()=>{
            if(this.hiddenTemps.has(k))this.hiddenTemps.delete(k)
            else this.hiddenTemps.add(k)
            this.requestUpdate()
          }}>
          <span><i style="background:${color(k)}"></i>${t(k)}</span>
          <b>${this.data[k]==null?'—':fmt.format(this.data[k])+' '+this.data.unit}</b>
        </button>`)}</div>
        ${!visible.length?html`<small>${t('choose_temperature')}</small>`:!bounds?html`<small>${this.series===null && this.loading?'…':t('no_history')}</small>`:html`
          <div class="graph"><div class="axis"><span>${high}°</span><span>${fmt.format((high+low)/2)}°</span><span>${low}°</span></div>
          <svg viewBox="0 0 300 120" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0 5H300M0 60H300M0 115H300" stroke="currentColor" opacity=".14" stroke-dasharray="3 3"/>
            ${visible.map(k=>svg`<path d=${chartPath(points[k]||[],start,end,y,300)} stroke=${color(k)}
              stroke-width="2" vector-effect="non-scaling-stroke" fill="none" stroke-linejoin="round"/>`)}
          </svg>
          <div class="time">${temperatureTimes(start,end,this.data.timeZone,t('yesterday')).map(label=>html`<span>${label}</span>`)}<span>${t('now')}</span></div></div>`}
      </div>`
    }
    return html`<section class="thermal">
      ${this.period(t,'temperatures')}
      ${chart(temperatures)}
    </section>`
  }
  getCardSize(){
    return (this.config?.entities.charge_limit?12:9)+(this.config?.entities.charge_energy_added?4:0)+(temperatures.some(k=>this.config?.entities[k])?6:0)
  }
  connectedCallback(){
    super.connectedCallback()
    this.requestUpdate()
    this.refreshHistory()
    this.interval=setInterval(()=>this.refreshHistory(),300000)
  }
  disconnectedCallback(){
    clearInterval(this.interval)
    this.historyToken=null
    this.nextRefresh=0
    this.resetLimit();this.view?.dispose();this.view=null;super.disconnectedCallback()}
  updated(){
    const canvas=this.renderRoot.querySelector('canvas')
    if(!canvas||!this.isConnected)return
    if(!this.view && !this.failed){
      try{this.view=modelY(canvas)}
      catch{this.failed=true;this.requestUpdate();return}
    }
    this.view?.update(this.data)
  }
  render(){
    if(!this.data)return html``
    const d=this.data,t=k=>translate('tesla_'+k,this.lang)
    const moving=d.speed>0, open=doors.filter(k=>d[k])
    const measure=(k,unit)=>d[k]==null?'—':Math.round(d[k]*10)/10+' '+(d[k+'Unit']||unit)
    const powerKeys=['external_charger_power','charger_power'].filter(k=>this.config.entities[k])
    const rotate=()=>this.view?.rotate(Math.PI/2)
    return html`<ha-card data-theme=${this.dark==null?'auto':this.dark?'dark':'light'}>
      <header><div><strong>${this.config.title||'Model Y Performance'}</strong>
      <small>TESLA · MODEL Y PERFORMANCE</small></div>
      <span class="badge ${moving?'drive':''}">${d.shift_state||'—'} · ${d.speed==null?'—':t(moving?'moving':'stopped')}</span></header>
      ${this.failed?'':html`<div class="stage">
        <canvas aria-label="${t('rotate')}" @pointerdown=${e=>{
          e.target.setPointerCapture(e.pointerId);this.left=e.clientX
        }} @pointermove=${e=>{
          if(e.target.hasPointerCapture(e.pointerId)){
            this.view?.rotate((this.left-e.clientX)*.013);this.left=e.clientX
          }
        }}></canvas><button aria-label="${t('rotate')}" @click=${rotate}>↻</button>
      </div>`}
      ${this.battery(t)}
      <div class="grid">
        <div class="row wide ${open.length?'active':''}"><span><ha-icon icon="mdi:car-door"></ha-icon>${t('doors')}</span>
        <b>${doors.every(k=>d[k]===false)?t('closed'):doors.filter(k=>d[k]!==false).map(k=>t(k)+' · '+(d[k]?t('open'):'—')).join(', ')}</b></div>
        ${details.map((k,i)=>html`<div class="row ${d[k]?(i<3?'active':'on'):''}"><span><ha-icon
          icon="mdi:${['car','car-back','ev-plug-type2','power-plug','lightning-bolt','account'][i]}"></ha-icon>${t(k)}</span>
          <b>${d[k]==null?'—':i<3?t(d[k]?'open':'closed'):t(d[k]?'yes':'no')}</b></div>`)}
        ${powerKeys.map(k=>html`<div class="row power ${powerKeys.length===1?'wide':''} ${d[k]>0?'on':''}">
          <span><ha-icon icon="mdi:${k==='charger_power'?'car-electric':'ev-station'}"></ha-icon>${t(k)}</span>
          <b>${d[k]==null?'—':d[k].toLocaleString(this.lang,{maximumFractionDigits:3})+' kW'}</b>
        </div>`)}
      </div>
      ${this.energyPanel(t)}
      <footer><span><ha-icon icon="mdi:speedometer"></ha-icon>${measure('speed','km/h')}</span>
        <span>${t('battery_range')} · ${measure('battery_range','km')}</span>
        ${this.config.entities.odometer?html`<span class="odometer"><span><ha-icon icon="mdi:counter"></ha-icon>${t('odometer')}</span>
          <b>${d.odometer==null?'—':Math.round(d.odometer).toLocaleString(this.lang)+' km'}</b></span>`:''}
      </footer>
      ${this.thermalPanel(t)}
    </ha-card>`
  }
}
if(!customElements.get('tesla-model-y'))customElements.define('tesla-model-y',TeslaModelY)
