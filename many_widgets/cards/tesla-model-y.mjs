import {LitElement,html,css} from 'lit'
import {resolveLanguage,translate} from '../web/locale.mjs'
import {modelY} from './shared/model-y.mjs'

import {readings} from './shared/tesla-states.mjs'
const doors=['front_driver_door','front_passenger_door','rear_driver_door','rear_passenger_door']
const details=['frunk','trunk','charge_port_door','charge_cable','charging','user_present']
class TeslaModelY extends LitElement {
  static properties={data:{state:true},lang:{state:true},config:{state:true}}
  static styles=css`
    :host{display:block;color:var(--primary-text-color,#202837);font:14px var(--ha-font-family-body,system-ui)}
    ha-card{display:block;background:var(--ha-card-background,#fff);border-radius:18px;overflow:hidden}
    header,footer,.row{display:flex;align-items:center;justify-content:space-between;gap:8px}
    header{padding:16px 16px 0}strong{font-size:17px}small{display:block;font-size:11px;opacity:.72}
    .stage{position:relative;background:radial-gradient(ellipse at 50% 62%,#7d92ac42,transparent 71%)}
    canvas{display:block;width:100%;aspect-ratio:1.75;touch-action:pan-y;cursor:grab}
    button{position:absolute;bottom:6px;right:12px;border:0;border-radius:50%;background:#8793aa21;color:inherit;width:36px;height:36px;cursor:pointer;font-size:21px}
    .grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;padding:0 12px 12px}
    .row{padding:8px;border-radius:9px;background:#8194ac12;font-size:12px;flex-wrap:wrap}
    .row b{font-weight:550}.active{background:#ffaf2426}.on{background:#16bb8526}
    .wide{grid-column:1/-1}.wide b{text-align:right}
    footer{padding:0 16px 14px;font-variant-numeric:tabular-nums}
    ha-icon{--mdc-icon-size:16px;margin-right:4px;vertical-align:middle}
    .badge{padding:6px 9px;border-radius:13px;font-size:12px;background:#8793aa21;white-space:nowrap}
    .drive{background:#428bf02b}
  `
  setConfig(config){
    if(!config?.entities || typeof config.entities!=='object' || Array.isArray(config.entities))
      throw Error('tesla-model-y: entities')
    this.config=config
    if(this.lastHass)this.hass=this.lastHass
  }
  set hass(hass){
    this.lastHass=hass
    if(!this.config)return
    this.lang=resolveLanguage(hass.locale?.language||hass.language)
    const data=readings(this.config.entities,hass.states)
    for(const key of ['speed','charger_power','battery_range'])
      data[key+'Unit']=hass.states[this.config.entities[key]]?.attributes?.unit_of_measurement
    if(JSON.stringify(data)!==JSON.stringify(this.data))this.data=data
  }
  getCardSize(){return 8}
  connectedCallback(){super.connectedCallback();this.requestUpdate()}
  disconnectedCallback(){this.view?.dispose();this.view=null;super.disconnectedCallback()}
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
    const rotate=()=>this.view?.rotate(Math.PI/2)
    return html`<ha-card>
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
      <div class="grid">
        <div class="row wide ${open.length?'active':''}"><span><ha-icon icon="mdi:car-door"></ha-icon>${t('doors')}</span>
        <b>${doors.every(k=>d[k]===false)?t('closed'):doors.filter(k=>d[k]!==false).map(k=>t(k)+' · '+(d[k]?t('open'):'—')).join(', ')}</b></div>
        ${details.map((k,i)=>html`<div class="row ${d[k]?(i<3?'active':'on'):''}"><span><ha-icon
          icon="mdi:${['car','car-back','ev-plug-type2','power-plug','lightning-bolt','account'][i]}"></ha-icon>${t(k)}</span>
          <b>${d[k]==null?'—':i<3?t(d[k]?'open':'closed'):k==='charging' && d[k] && d.charger_power>0?measure('charger_power','kW'):t(d[k]?'yes':'no')}</b></div>`)}
      </div>
      <footer><span><ha-icon icon="mdi:speedometer"></ha-icon>${measure('speed','km/h')}</span>
        <span>${t('battery_range')} · ${measure('battery_range','km')}</span></footer>
    </ha-card>`
  }
}
if(!customElements.get('tesla-model-y'))customElements.define('tesla-model-y',TeslaModelY)
