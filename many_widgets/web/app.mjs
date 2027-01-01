import {isSwitchedLoad,powerUnits} from './pie-config.mjs'
import {wifiExample} from './wifi-share-config.mjs'
import {presenceHouseConfig} from "./presence-house-config.mjs"
import {defaultStabilityRange,stabilityRanges} from "./device-stability-config.mjs"
import {serverEntities,temperatureKeys,diskHistoryDays,defaultDiskHistory,loadHistoryMinutes} from "./server-usage-config.mjs"
import {phaseSensors, resourceFor, widgets, widgetYaml} from './catalog.mjs'
import {languages, resolveLanguage, translate} from './locale.mjs'

import './socket-card.mjs'

const $ = selector => document.querySelector(selector)
const escape = value => String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char])
const sections = ['catalog','guide','settings']
const official = 'https://www.home-assistant.io/dashboards/'
const dialog = $('#widget-dialog')
const drafts = new Map()
const names = new Map()
const extras = new Map()
const yamlDrafts = new Map()
let socketOptions = {name:'',icon:'',showChart:true,energyDisplay:'total'}
let section = 'catalog', query = '', active, statusTimer
let preference = 'auto'
try { preference = localStorage.getItem('manywidgets-language') || 'auto' } catch {}
function homeAssistant() {
  try {
    let frame = window
    while (frame.parent !== frame) {
      frame = frame.parent
      const hass = frame.document.querySelector('home-assistant')?.hass
      if (hass) return hass
    }
  } catch {}
}
const language = () => resolveLanguage(preference==='auto' ?
  homeAssistant()?.locale?.language || homeAssistant()?.language : preference)
const t = key => escape(translate(key,language()))
const normalize = value => value.toLocaleLowerCase(language()).normalize('NFD').replace(/\p{M}/gu,'').replaceAll('ł','l')

function renderCards() {
  const terms = normalize(query.trim()).split(/\s+/)
  const visible = widgets.filter(widget => terms.every(term =>
    normalize([translate(widget.id,language()),translate(widget.id,'en'),widget.type,...widget.entities].join(' ')).includes(term)))
  $('#results').innerHTML = visible.map(widget=>`<article class="card">
    <div class="card-body"><div class="card-label"><code>${widget.type}</code></div>
    <h2>${t(widget.id)}</h2>
    <div class="catalog-demo" role="group" aria-label="${t('sample')}" data-catalog-demo="${widget.id}"></div>
    <div class="card-actions"><button data-open="${widget.id}">${t('demo')} · ${t('configure')}</button>
      <button class="primary" data-copy="${widget.id}">${t('copy')}</button>
      ${installButton(widget)}</div></div>
  </article>`).join('') || `<p class="empty" role="status">${t('empty')}</p>`
  for (const widget of visible) {
    const host = document.querySelector(`[data-catalog-demo="${widget.id}"]`)
    if (widget.id==='socket') {
      const card = document.createElement('manywidgets-socket')
      setSocketDemo(card,{name:translate(widget.id,language()),show_chart:true})
      host.replaceChildren(card)
    } else {
      void mountImportedDemo(widget,host,true).catch(()=>{
        if (host.isConnected) host.textContent=translate('demoUnavailable',language())
      })
    }
  }
  $('#count').textContent = new Intl.NumberFormat(language()).format(visible.length)+' / '+widgets.length
}

function render() {
  document.documentElement.lang = language()
  $('#nav').innerHTML = sections.map(key=>`<button data-section="${key}" ${key===section?'aria-current="page"':''}>${t(key)}</button>`).join('')
  const view = $('#view')
  if (section==='catalog') {
    view.innerHTML = `<div class="heading"><h1>${t('heading')}</h1><p>${t('intro')}</p></div>
      <div class="filters"><label class="search"><span aria-hidden="true">⌕</span>
      <input id="search" type="search" placeholder="${t('search')}" aria-label="${t('search')}" value="${escape(query)}"></label>
      <output id="count" aria-live="polite"></output></div>
      <div class="results" id="results"></div>`
    renderCards()
  } else if (section==='guide') {
    view.innerHTML = `<div class="heading"><h1>${t('guide')}</h1></div>
      <section class="panel"><h2>${t('install')}</h2><ol><li>${t('step1')}</li><li>${t('step2')}</li></ol>
      <p>${t('permissions')}</p>${widgets.map(widget=>resourceHelp(widget)).join('')}
      <div class="detail-actions">
      <a href="${official}cards/" target="_blank" rel="noopener">Home Assistant ↗</a></div></section>`
  } else {
    view.innerHTML = `<div class="heading"><h1>${t('settings')}</h1></div>
      <section class="panel"><label>${t('language')} <select id="language">${Object.entries({auto:translate('automatic',language()),...languages})
        .map(([key,label])=>`<option value="${key}" ${key===preference?'selected':''}>${escape(label)}</option>`).join('')}</select></label>
      <div class="detail-actions"><a class="support-link coffee" href="https://buymeacoffee.com/buuuudzik" target="_blank" rel="noopener">☕ Buy me a coffee</a></div></section>`
  }
}

let resourceStatus = 'resourceHelp'
let registeredResources = []
let registration
let resourceChecked = false

function syncResourceControls() {
  for (const element of document.querySelectorAll('[data-resource-status]')) {
    element.textContent=translate(resourceStatus==='resourceReady' && installed(element.dataset.resourceStatus)?'resourceReady':'resourceHelp',language())
  }
  for (const button of document.querySelectorAll('[data-install-widget]')) {
    button.textContent=translate(installed(button.dataset.installWidget)?'uninstall':'installWidget',language())
    button.disabled=Boolean(registration) || !resourceChecked
  }
}

const installed = id => registeredResources.find(item=>item.type==='module' &&
  item.url===resourceFor(widgets.find(widget=>widget.id===id)))
function manageResource(action='check',id) {
  if (registration) return registration
  const hass=homeAssistant()
  if (!hass?.user?.is_admin || typeof hass.callWS!=='function') {
    syncResourceControls()
    return
  }
  const change=async ()=>{
    const resources=await hass.callWS({type:'lovelace/resources'})
    resourceChecked=Array.isArray(resources)
    if (!resourceChecked) throw new Error('Unreadable resource list')
    registeredResources=resources
    if (action==='check') return
    const dashboardResource=resourceFor(widgets.find(widget=>widget.id===id))
    const entry=installed(id)
    if (action==='remove' && entry) {
      if (!confirm(translate('uninstallPrompt',language()))) return
      await hass.callWS({type:'lovelace/resources/delete',resource_id:entry.id})
      registeredResources=resources.filter(item=>item.id!==entry.id)
    }
    if (action==='install' && !entry) {
      const assets=await fetch('/local/manywidgets/version.json',{cache:'no-store'})
      if (!assets.ok || !/^[a-f0-9]{16}$/.test((await assets.json()).version)) throw new Error('Missing installed assets')
      if (resources.some(item=>item.url===dashboardResource)) throw new Error('Unexpected resource type')
      registeredResources=[...resources,await hass.callWS({type:'lovelace/resources/create',url:dashboardResource,res_type:'module'})]
    }
  }
  registration=(navigator.locks ? navigator.locks.request('manywidgets-resource',change) : change())
    .then(()=>{resourceChecked=true;resourceStatus='resourceReady'},
      ()=>{resourceStatus='resourceHelp'})
    .finally(()=>{registration=undefined;syncResourceControls()})
  syncResourceControls()
  return registration
}

function installButton(widget) {
  return homeAssistant()?.user?.is_admin ? `<button data-install-widget="${widget.id}" ${!resourceChecked || registration?'disabled':''}>
    ${t(installed(widget.id)?'uninstall':'installWidget')}</button>` : ''
}

function resourceHelp(widget) {
  return `<section class="resource-help"><p data-resource-status="${widget.id}" role="status">${t(installed(widget.id)?'resourceReady':'resourceHelp')}</p>
    <input readonly value="${resourceFor(widget)}" aria-label="${t('resource')}">
    ${installButton(widget)} <button data-resource="${widget.id}">${t('copyResource')}</button></section>`
}

function setSocketDemo(card,config) {
  const [entity,power,energy,current,voltage,energyToday] = widgets[0].entities
  const now=Date.now()/1000
  if (!card.demoHass) {
    const hass={language:language(),states:{
      [entity]:{state:'on'},
      [power]:{state:'126',attributes:{unit_of_measurement:'W'}},
      [energy]:{state:'3.42',attributes:{unit_of_measurement:'kWh'}},
      [energyToday]:{state:'.28',attributes:{unit_of_measurement:'kWh'}},
      [current]:{state:'.55',attributes:{unit_of_measurement:'A'}},
      [voltage]:{state:'230',attributes:{unit_of_measurement:'V'}},
    },callWS:async ({start_time})=>{
      const start=Date.parse(start_time)/1000
      return {[power]:[18,86,74,130,90,126].map((s,index)=>({s,lu:start+(now-start)*index/6}))}
    },callService:async (_domain,service)=>{
      const on=service==='turn_on'
      hass.states[entity].state=on?'on':'off'
      hass.states[power].state=on?'126':'0'
      hass.states[current].state=on?'.55':'0'
      card.hass=hass
    }}
    card.demoHass=hass
  }
  card.setConfig({entity,power_entity:power,energy_entity:energy,current_entity:current,
    voltage_entity:voltage,energy_today_entity:energyToday,...config})
  card.hass=card.demoHass
}

function updateSocketDemo() {
  const card = $('#socket-demo')
  if (!card) return
  const values=drafts.get('socket') || widgets[0].entities
  const [entity,,,current,voltage,energyToday] = widgets[0].entities
  setSocketDemo(card,{entity:values[0]?entity:undefined,current_entity:values[3]?current:undefined,
    voltage_entity:values[4]?voltage:undefined,energy_today_entity:values[5]?energyToday:undefined,
    energy_display:socketOptions.energyDisplay,icon:socketOptions.icon.trim(),
    name:socketOptions.name.trim() || translate('socket',language()),show_chart:socketOptions.showChart})
}

async function showImportedDemo(widget) {
  const host=dialog.querySelector('[data-imported-demo]')
  if (host) await mountImportedDemo(widget,host)
}

function serverDemoHass(config={}) {
  const now=Date.now(), entities=config.entities ?? serverEntities
  const readings={
    cpu:[5,'%',3],memory:[24.3,'%',1.5],disk:[40.1,'%',.8],
    cpu_temperature:[41.9,'°C',3],disk_temperature:[38.9,'°C',2],
    pi_temperature:[47.3,'°C',4],
  }
  const states=Object.fromEntries(Object.entries(readings).filter(([key])=>entities[key]).map(([key,[value,unit]])=>
    [entities[key],{state:String(value),attributes:{unit_of_measurement:unit}}]))
  if (entities.fan) states[entities.fan]={state:'780',attributes:{unit_of_measurement:'rpm'}}
  if (entities.last_boot) states[entities.last_boot]={state:new Date(now-(14*60+9)*60000).toISOString()}
  if (entities.power_status) states[entities.power_status]=entities.last_boot ?
    {state:'off',attributes:{device_class:'problem'}} :
    {state:'on',attributes:{device_class:'connectivity'},last_changed:new Date(now-(14*60+9)*60000).toISOString()}
  return {states,language:language(),callApi:async (_method,path)=>{
    const params=new URLSearchParams(path.split('?')[1])
    const end=Date.parse(params.get('end_time'))
    const start=Date.parse(decodeURIComponent(path.split('?')[0].split('/').at(-1)))
    const ids=params.get('filter_entity_id').split(',')
    return Object.entries(readings).filter(([key])=>ids.includes(entities[key])).map(([key,[value,unit,variation]])=>{
      const intervals=key==='cpu' || key==='memory' ? 1440 : 96
      return Array.from({length:intervals+1},(_,index)=>({
        entity_id:entities[key],
        state:String(Math.max(0,value+(index===intervals?0:Math.sin(index*.31+variation)*variation))),
        attributes:{unit_of_measurement:unit},
        last_changed:new Date(start+(end-start)*index/intervals).toISOString(),
      }))
    })
  }}
}

function stabilityDemoHass(entity) {
  return {language:language(),states:{[entity]:{state:'on'}},callApi:async (_method,path)=>{
    const [period,query]=path.split('?')
    const start=Date.parse(decodeURIComponent(period.split('/').at(-1)))
    const end=Date.parse(new URLSearchParams(query).get('end_time'))
    const record=(state,time)=>({entity_id:entity,state,last_changed:new Date(time).toISOString()})
    return [[record('on',start),...[4,8,7,1].flatMap((minutes,index)=>{
      const outage=start+(end-start)*(.25+.16*index)
      return [record('off',outage),record('on',outage+minutes*60000)]
    })]]
  }}
}

function miniPowerDemo(states,entity) {
  return async (_method,path)=>{
    const state=states[entity]
    if (!state) return []
    const [period,query]=path.split('?')
    const start=Date.parse(decodeURIComponent(period.split('/').at(-1)))
    const end=Date.parse(new URLSearchParams(query).get('end_time'))
    const factors=[.23,.29,.26,.45,.52,.62,.48,.8,1.15,.85,.58,.67]
    return [[...Array.from({length:48},(_,index)=>({...state,entity_id:entity,
      state:String(Math.round(Number(state.state)*factors[index%factors.length])),
      last_changed:new Date(start+(end-start)*index/48).toISOString(),
    })),{...state,entity_id:entity,last_changed:new Date(end).toISOString()}]]
  }
}

function presenceDemoHass(config) {
  const states=Object.create(null)
  for (const [index,zone] of (config.zones ?? []).entries()) {
    const active=zone.active_state ?? 'on'
    const inactive=active==='home' ? 'not_home' : active==='off' ? 'on' : 'off'
    const entities=Array.isArray(zone.entities) ? zone.entities : [zone.entity]
    for (const entity of entities) {
      if (typeof entity==='string') states[entity] ??= {state:index%2===0 ? active : inactive}
    }
    if (zone.gate_entity) states[zone.gate_entity]={state:zone.gate_inverted ? 'off' : 'on'}
  }
  return {states,language:language()}
}

function kettleDemoHass({entities:e},card) {
  const values={temperature:'84',target:'100',duration:'30',keepWarm:'off',start:'on',status:'heating'}
  const states=Object.fromEntries(Object.entries(values).map(([key,state])=>[e[key],{state,attributes:
    key==='duration'?{min:0,max:720,step:1,unit_of_measurement:'min'}:
    key==='target'?{min:0,max:100,step:1,unit_of_measurement:'°C'}:{}}]))
  const hass={states,language:language(),kettleDemo:true,callApi:async()=>{
    const now=Date.now()
    const samples=[24,24,24,25,57,89,98,99,99,94,88,84,78,73,69,65,61,57,54,51,48,46,44,42,40,39,38,38,46,65,84]
    const row=(id,state,seconds)=>({entity_id:id,state:String(state),last_changed:new Date(now-seconds*1000).toISOString()})
    return [samples.slice(0,27).map((state,i)=>row(e.temperature,state,(30-i)*120))
      .concat([38,49,61,72,84].map((v,i)=>row(e.temperature,v,120-i*30))),
      [row(e.status,'heating',3240),row(e.status,'cooling',2750),row(e.status,'heating',125)]]
  }}
  if (card) hass.callService=async (domain,service,{entity_id,value})=>{
    states[entity_id].state=domain==='number'?String(value):service==='turn_on'?'on':'off'
    const heating=states[e.start].state==='on'
    states[e.status].state=heating?'heating':states[e.keepWarm].state==='on'?'warm':'cooling'
    card.hass={...hass}
  }
  return hass
}

function doorDemoHass({entities},card) {
  const states={}
  const values={lock:'locked',contact:'off',autocloseEnabled:'on',autocloseDuration:'900',autocloseAt:'0'}
  for (const [key,id] of Object.entries(entities)) {
    states[id]={state:values[key],attributes:key==='autocloseDuration'?{min:30,max:3600,step:1}:{}}
  }
  const hass={states,language:language()}
  if (card) hass.callService=async (domain,service,{entity_id,value})=>{
    states[entity_id].state=domain==='lock' ? service+'ed' :
      domain==='input_boolean' ? service.slice(5) : String(value)
    if (entities.autocloseAt) {
      const seconds=Number(states[entities.autocloseDuration]?.state)
      states[entities.autocloseAt].state=states[entities.lock].state==='unlocked' && seconds
        ? String(Date.now()/1000+seconds) : '0'
    }
    card.hass={...hass}
  }
  return hass
}

async function mountImportedDemo(widget,host,compact=false) {
  await import('./bundled/'+widget.id+'.js')
  if (!host.isConnected || (!compact && (active!==widget || !dialog.open))) return
  if (widget.id==='wifi-share') {
    const card=document.createElement(widget.id)
    card.setConfig(wifiExample)
    card.hass={language:language()}
    host.replaceChildren(card)
    return
  }
  if (['tesla-model-y','thermomix-tm7','jura-z10','entrance-door','driveway-gate','smart-kettle','server-usage','nice-pie-chart'].includes(widget.id)) {
    const card=document.createElement(widget.id)
    const options=configOptions(widget)
    const {parseWidgetYaml}=await import('./bundled/yaml-config.js')
    if (!host.isConnected || (!compact && (active!==widget || !dialog.open))) return
    const config=compact && widget.id==='server-usage' ? {} : parseWidgetYaml(
      widgetYaml(widget,compact ? widget.entities : drafts.get(widget.id),compact ? {} : options),widget.type)
    card.setConfig(config)
    card.hass=['nice-pie-chart','tesla-model-y','thermomix-tm7','jura-z10','driveway-gate'].includes(widget.id) ? sampleYamlHass(config,card) :
      widget.id==='smart-kettle' ? kettleDemoHass(config,card) :
      widget.id==='entrance-door' ? doorDemoHass(config,card) : serverDemoHass(config)
    host.replaceChildren(card)
    return
  }
  if (widget.id==='device-stability') {
    const card=document.createElement(widget.id)
    const entity=compact ? widget.entities[0] : (drafts.get(widget.id) ?? widget.entities)[0]
    const {name,default_range,show_legend}=compact ? {} : configOptions(widget)
    card.setConfig({entity,name,default_range,show_legend})
    card.hass=stabilityDemoHass(entity)
    host.replaceChildren(card)
    return
  }
  if (widget.id==='presence-house') {
    const card=document.createElement(widget.id)
    const entities=compact ? widget.entities : drafts.get(widget.id) ?? widget.entities
    const {name,gateInverted}=compact ? {} : configOptions(widget)
    const config=presenceHouseConfig(entities,language(),name,gateInverted)
    card.setConfig(config)
    card.hass=presenceDemoHass(config)
    host.replaceChildren(card)
    return
  }
  const types={
    'energy-monitor':['W','kWh','°C','kWh'],
    'energy-mini':['W','kWh','V','A'],
  }
  const readings={
    'energy-monitor':[1430,3421.5,26,3421.5],
    'energy-mini':[580,264.5,231.5,2.51],
  }
  const states=Object.fromEntries(widget.entities.map((id,index)=>[id,
    {state:String(readings[widget.id][index]),attributes:{unit_of_measurement:types[widget.id][index]}}]))
  if (widget.id==='energy-monitor' && !compact) {
    for (let phase=1;phase<=3;phase++) {
      for (const [key,value,unit] of [
        ['voltage',230,'V'],['current',2.1,'A'],['power_factor',.97,''],['power_active',480,'W'],
        ['power_reactive',44,'var'],['power_apparent',487,'VA'],
        ['total_forward_active_energy',1120,'kWh'],['total_forward_reactive_energy',12,'kvarh'],
      ]) states['sensor.meter_'+key+'_phase_'+phase]={state:String(value),attributes:{unit_of_measurement:unit}}
    }
  }
  const now=Date.now()
  const card=document.createElement(widget.id)
  card.catalogPreview=compact
  card.hass={language:language(),config:{time_zone:Intl.DateTimeFormat().resolvedOptions().timeZone},states,
    callApi:widget.id==='energy-mini' ? miniPowerDemo(states,widget.entities[0]) :
      async ()=>Object.entries(states).filter(([,state])=>state.attributes.unit_of_measurement==='W')
      .map(([entity_id,state])=>[.5,.9,.7,1].map((factor,index)=>({...state,entity_id,state:String(Number(state.state)*factor),
        last_changed:new Date(now-(3-index)*3600000).toISOString()}))),
    callWS:async ({statistic_ids,start_time})=>Object.fromEntries(statistic_ids.map(id=>
      [id,widget.id==='energy-mini' ? [{start:Date.parse(start_time),change:1.75}] :
        Array.from({length:7},(_,i)=>({start:Date.parse(start_time)+i*86400000,change:1+i*.35}))])),
  }
  const config={title:translate(widget.id,language())}
  if (widget.id==='energy-mini' && !compact) config.optimized=configOptions(widget).optimized
  card.setConfig(config)
  host.replaceChildren(card)
}

function additionalFields(widget) {
  if(widget.id==='smart-kettle'){
    const opts=extras.get(widget.id)??{}
    return `<fieldset><label><input data-kettle id="estimate" type="checkbox" ${opts.estimate_water?'checked':''}> ${t('kettleEstimate')}</label>
      <div class="phase-fields"><label>${t('kettleCapacity')} (l)<input data-kettle type="number" step="any" min="0.01" id="capacity" value="${opts.capacity_l??1.7}"></label>
      <label>${t('kettleWatts')} (W)<input data-kettle type="number" min="1" id="watts" value="${opts.power_w??2200}"></label></div>
      <label><input data-kettle id="meter-debug" type="checkbox" ${opts.debug?'checked':''}> ${t('kettleMeterDebug')}</label></fieldset>`
  }
  const values=extras.get(widget.id)
  if (widget.id==='wifi-share') return `<label>${t('wifiSsid')}
    <input id="wifi-ssid" data-wifi value="${escape(values?.ssid ?? '')}" spellcheck="false" autocapitalize="off"></label>
    <label>${t('wifiPassword')} · ${t('optional')}
      <input id="wifi-password" data-wifi type="password" value="${escape(values?.password ?? '')}" autocomplete="new-password"></label>
    <label>${t('wifiNotes')} · ${t('optional')}<textarea id="wifi-notes" data-wifi rows="3">${escape(values?.notes ?? '')}</textarea></label>
    <label class="chart-choice"><input type="checkbox" id="wifi-qr" data-wifi ${values?.show_qr===false?'':'checked'}> ${t('wifiQr')}</label>
    <p class="eyebrow">${t('wifiVisibility')}</p>`
  if (widget.phaseKeys) return `<details class="phase-fields"><summary>${t('phases')} · ${t('optional')}</summary>
    ${[1,2,3].map(phase=>`<fieldset><legend>L${phase}</legend>${widget.phaseKeys.map(key=>`
      <label>${t(phaseSensors[key])}
        <input data-phase="${phase-1}" data-phase-key="${key}" value="${escape(values?.phases[phase-1][key] || '')}"
          placeholder="sensor.${key}_l${phase}" spellcheck="false" autocapitalize="off">
      </label>`).join('')}</fieldset>`).join('')}</details>
    ${widget.id==='energy-mini'? `<label class="chart-choice">
      <input type="checkbox" id="mini-optimized" ${values?.optimized?'checked':''}> ${t('miniOptimized')}
    </label>` : ''}`
  if (widget.id==='driveway-gate') return `<label class="chart-choice">
    <input type="checkbox" id="gate-grayscale" ${values?.grayscale===false?'':'checked'}> ${t('gateGrayscale')}
    </label>`
  if (widget.id==='presence-house') return `<label class="chart-choice">
    <input type="checkbox" id="presence-gate-inverted" ${values?.gateInverted?'checked':''}> ${t('presenceGateInvert')}
    </label><p class="eyebrow">${t('presenceAdvanced')}</p>`
  if (widget.id==='device-stability') return `<label>${t('stabilityDefaultRange')}
    <select id="stability-range">${Object.entries(stabilityRanges).map(([key,{label}])=>
      `<option value="${key}" ${key===(values?.default_range ?? defaultStabilityRange)?'selected':''}>${t(label)}</option>`).join('')}</select>
    </label><label class="chart-choice">
      <input type="checkbox" id="stability-legend" ${values?.show_legend!==false?'checked':''}> ${t('stabilityShowLegend')}
    </label>`
  if (widget.id==='server-usage') return `<label>${t('serverDiskHistory')}
    <select id="server-disk-history">${Object.keys(diskHistoryDays).map(period=>
      `<option value="${period}" ${period===(values?.disk_history || defaultDiskHistory)?'selected':''}>
        ${t(period==='day'?'serverHistory':'serverHistory_'+period)}</option>`).join('')}</select>
    </label><label>${t('serverLoadHistory')}
    <select id="server-load-history">${Object.keys(loadHistoryMinutes).map(mode=>
      `<option value="${mode}" ${mode===(values?.load_history || 'raw')?'selected':''}>
        ${t('serverLoad_'+mode)}</option>`).join('')}</select>
    </label><label>${t('serverTemperatureView')}
    <select id="server-temperature-view">${['list','chart'].map(mode=>
      `<option value="${mode}" ${mode===(values?.temperature_view || 'list')?'selected':''}>
        ${t('serverTemperature_'+mode)}</option>`).join('')}</select>
    </label><details class="phase-fields"><summary>${t('serverBackgroundCharts')}</summary>
    ${temperatureKeys.map(key=>`<label class="chart-choice">
      <input type="checkbox" data-server-chart="${key}" ${values?.charts?.[key]?'checked':''}> ${t('server_'+key)}
    </label>`).join('')}</details>`
  if (widget.id==='nice-pie-chart') return `<label>${t('unit')}
    <input id="series-unit" list="pie-units" value="${escape(values?.unit ?? 'kWh')}" spellcheck="false">
    <datalist id="pie-units"><option value="W"><option value="kW"><option value="Wh"><option value="kWh"><option value="MWh"></datalist>
    </label>`
  return ''
}

function yamlTester(widget) {
  return `<details class="yaml-tester" ${yamlDrafts.has(widget.id)?'open':''}>
    <summary>${t('yamlTest')}</summary>
    <label>${t('yamlPaste')}
      <textarea id="yaml-input" rows="9" spellcheck="false">${escape(yamlDrafts.get(widget.id) || '')}</textarea>
    </label>
    <div class="detail-actions">
      <button type="button" class="primary" data-test-yaml>${t('yamlTest')}</button>
      <button type="button" data-use-generated>${t('yamlGenerated')}</button>
    </div>
    <p id="yaml-test-status" role="status" hidden></p>
    <div id="yaml-preview"></div>
  </details>`
}

const samples = {
  entity:['on',''], power:[126,'W'], energy:[3.42,'kWh'], energy_today:[.28,'kWh'],
  current:[.55,'A'], voltage:[230,'V'], temperature:[24,'°C'], total_energy:[3.42,'kWh'],
  power_factor:[.98,''], power_active:[126,'W'], power_reactive:[12,'var'], power_apparent:[128,'VA'],
  total_forward_active_energy:[3.42,'kWh'],total_forward_reactive_energy:[.12,'kvarh'],
}

function sampleYamlHass(config,card) {
  if (config.type==='custom:tesla-model-y') {
    const values={charge_port_door:'open',charge_cable:'on',charging:'on',charger_power:11,external_charger_power:11.34,charge_energy_added:17.5,energy_remaining:56.34,battery_heater:"off",preconditioning_enabled:"on",
      speed:0,shift_state:'p',battery_range:326,odometer:42318,frunk:'closed',trunk:'closed',outside_temperature:5,inside_temperature:11.6,battery_min:8.5,battery_max:10,battery_level:76,charge_limit:81}
    const states=Object.fromEntries(Object.entries(config.entities).map(([key,id])=>
      [id,{state:String(values[key]??'off'),attributes:['charge_energy_added','energy_remaining'].includes(key)?{unit_of_measurement:'kWh'}:{}}]))
    const demo={language:language(),states,callApi:async (_,path)=>{
      const start=Date.parse(decodeURIComponent(path.split('?')[0].split('/').pop()))
      const end=Date.parse(new URLSearchParams(path.split('?')[1]).get('end_time'))
      return ['outside_temperature','inside_temperature','battery_min','battery_max','external_charger_power','charge_energy_added','energy_remaining','battery_heater','preconditioning_enabled'].map((key,j)=>
        Array.from({length:97},(_,i)=>{
          const h=(end-start)*(96-i)/96/3600000
          if(j>=4)return {entity_id:config.entities[key],state:String(j===4?(h<=2?11.34:0):j===5?Math.max(0,17.5-h*8.75):j===6?56.34-Math.min(h,2)*8.25:j===7?(h>1.5&&h<2?"on":"off"):(h<0.25?"on":"off")),
            attributes:states[config.entities[key]]?.attributes,last_updated:new Date(start+(end-start)*i/96).toISOString()}
          const delta=[2*Math.sin(h*.75),8*Math.sin(h*1.35)**4,3*Math.sin(h*.9),3*Math.sin(h*.9)+.5*Math.sin(h*2)][j]
          return {entity_id:config.entities[key],state:(values[key]+delta).toFixed(1),last_changed:new Date(end-h*3600000).toISOString()}
        }))
    },callService:async (_,service,{entity_id,value})=>{
      if(service!=='set_value'||entity_id!==config.entities.charge_limit)return
      states[entity_id]={state:String(value),attributes:{}}
      card.hass={...demo}
    }}
    return demo
  }
  if (config.type==='custom:thermomix-tm7') {
    const base=config.entity.slice(7,-13)
    const states={}
    const add=(key,state,attributes={},domain='sensor')=>{
      states[domain+'.'+base+key]={state,attributes}
    }
    add('cooking_state','running')
    add('cooking','on',{},'binary_sensor')
    add('push_connection','on',{},'binary_sensor')
    add('recipe','Risotto ai funghi')
    add('current_step','5',{step_number:5,step_total:8})
    add('current_temperature','86')
    add('target_temperature','98')
    add('remaining_time','12',{is_time_estimated:true})
    add('step_finish_time',new Date(Date.now()+720000).toISOString())
    add('last_update',new Date().toISOString())
    add('cooking_event',new Date().toISOString(),{event_type:'step_changed'},'event')
    if(config.tracker) states[config.tracker]={state:'home'}
    if(config.update) states[config.update]={state:'off',attributes:{installed_version:'v0.1.1'}}
    return {states,language:language()}
  }
  if (config.type==='custom:jura-z10') {
    const prefix=config.entity.replace(/status$/,'')
    const products=['espresso','coffee','cappuccino','latte_macchiato','cortado','flat_white'].map(name=>({
      name,params:[
        {field:'strength',min:1,max:10,step:1,default:6},
        {field:'water_ml',min:20,max:240,step:5,default:name==='coffee'?120:40},
        {field:'temperature',items:['low','normal','high'].map((name,value)=>({name,value})),default:1},
        ...(/latte|cappuccino|cortado|flat_white/.test(name)?[
          {field:'milk_s',min:0,max:45,step:1,default:8},
          {field:'milk_foam_s',min:0,max:45,step:1,default:12}]:[])
      ]
    }))
    const buttons=products.map(({name:product})=>
      ['button.'+prefix.slice(7)+'brew_'+product,{state:'unknown'}])
    const demo={language:language(),callWS:async()=>({machines:[{entities:{status:config.entity},products}]}),states:{
      ...Object.fromEntries(buttons),
      ...Object.fromEntries(products.map(({name},i)=>[prefix+'brew_'+name,{
        state:String([1720,1260,845,431,312,110][i]),attributes:{unit_of_measurement:'brews',state_class:'total_increasing'}
      }])),
      [config.entity]:{state:'filter_alert',attributes:{
        brew_ready:true, brewing:false, last_poll_success:true,
        active_alerts:['coffee_ready','filter_alert','descale_alert','cappu_clean_alert'],
        percents:{filter_change:100, cleaning:10, descale:null},
        counters:{filter_change:25, cleaning:13, descale:2, cappu_clean:142, cappu_rinse:2712, coffee_rinse:4232}
      }},
      [prefix+'brew_total']:{state:'4678'},
      [prefix+'machine_type']:{state:'Z10 (CNA)'}
    }}
    if (card) demo.callService=async (_domain,_service,{entity_id,product})=>{
      const update=brewing=>{
        const state=demo.states[config.entity]
        state.attributes={...state.attributes,brewing,brew_ready:!brewing}
        demo.states[prefix+'brew_progress']={state:brewing ? (product ?? entity_id.split('_brew_').pop()).replaceAll('_',' ') : 'unknown'}
        card.hass={...demo}
      }
      update(true)
      setTimeout(()=>{
        if (!card.isConnected) return
        const recipe=product ?? entity_id.split('_brew_').pop()
        for(const key of ['total',recipe]){
          const counter=demo.states[prefix+'brew_'+key]
          if(counter) counter.state=String(+counter.state+1)
        }
        update(false)
      },13500)
    }
    return demo
  }
  if (config.type==='custom:smart-kettle') return kettleDemoHass(config)
  if (config.type==='custom:driveway-gate') return {
    language:language(), gateDemo:true, states:{[config.entity]:{state:'unknown'}},
    callService:async()=>{},
  }
  if (config.type==='custom:entrance-door') return doorDemoHass(config)
  if (config.type==='custom:presence-house') return presenceDemoHass(config)
  if (config.type==='custom:device-stability') return stabilityDemoHass(config.entity)
  if (config.type==='custom:server-usage') return serverDemoHass(config)
  const states=Object.create(null)
  const add=(id,key)=>{
    if (typeof id!=='string' || !Object.hasOwn(samples,key)) return
    const [state,unit]=samples[key]
    states[id]={state:String(state),attributes:{unit_of_measurement:unit}}
  }
  for (const [key,id] of Object.entries(config)) add(id,key.replace(/_entity$/,''))
  if (Array.isArray(config.entities)) {
    const unit=config.unit?.trim() || 'W'
    let total=0
    config.entities.forEach((item,index)=>{
      if (typeof item?.entity!=='string') return
      const switched=isSwitchedLoad(item.entity)
      const value=switched ? item.power_w/powerUnits[unit] : index+2
      total+=value
      states[item.entity]={state:switched?'on':String(value),attributes:{unit_of_measurement:unit}}
    })
    if (typeof config.sum==='string') {
      states[config.sum]={state:String(total+2),attributes:{unit_of_measurement:unit}}
    }
  } else {
    for (const [key,id] of Object.entries(config.entities || {})) add(id,key)
    for (const phase of config.entities?.phases || config.phases || []) {
      for (const [key,id] of Object.entries(phase)) add(id,key)
    }
  }
  return {states,language:language(),config:{time_zone:Intl.DateTimeFormat().resolvedOptions().timeZone},
    callApi:config.type==='custom:energy-mini' ? miniPowerDemo(states,config.entities?.power) : async ()=>[],
    callWS:async ()=>({})}
}

async function testYaml() {
  const widget=active
  const input=$('#yaml-input'), output=$('#yaml-preview'), status=$('#yaml-test-status')
  const button=dialog.querySelector('[data-test-yaml]')
  const source=input.value
  button.disabled=true
  output.replaceChildren()
  status.hidden=true
  status.classList.remove('yaml-error')
  const stillCurrent=()=>dialog.open && output.isConnected && input.value===source
  try {
    const {parseWidgetYaml}=await import('./bundled/yaml-config.js')
    const config=parseWidgetYaml(source,widget.type)
    if (widget.id!=='socket') await import('./bundled/'+widget.id+'.js')
    if (!stillCurrent()) return
    const card=document.createElement(widget.type.slice('custom:'.length))
    card.setConfig(config)
    const hass=widget.id==='driveway-gate' ? null : homeAssistant()
    card.hass=hass ? {
      states:hass.states,config:hass.config,locale:hass.locale,language:hass.language,
      callApi:hass.callApi?.bind(hass),callWS:hass.callWS?.bind(hass),
    } : sampleYamlHass(config,card)
    output.replaceChildren(card)
    status.textContent=translate(hass?'yamlReady':'yamlSample',language())
    status.hidden=false
  } catch (error) {
    if (!stillCurrent()) return
    const key=error?.message
    const parserError=['yamlInvalid','yamlMapping','yamlType','yamlTooLong'].includes(key)
    const detail=parserError?error.detail:key
    status.textContent=translate(parserError?key:'yamlConfig',language())+(detail?' '+detail:'')
    status.hidden=false
    status.classList.add('yaml-error')
  } finally { button.disabled=false }
}

function openWidget(widget) {
  active = widget
  const socket=widget.id==='socket'
  const wifi=widget.id==='wifi-share'
  const values = drafts.get(widget.id) || (socket || ['nice-pie-chart','presence-house'].includes(widget.id)?[...widget.entities.slice(0,-1),'']:widget.entities)
  dialog.innerHTML = `<header><div><h2 id="widget-title">${t(widget.id)}</h2></div>
    <button data-close aria-label="${t('close')}" title="${t('close')}">×</button></header>
    <div class="detail"><section><p class="eyebrow">${t('demo')} · ${t('sample')}</p>${socket?'<manywidgets-socket id="socket-demo"></manywidgets-socket>':'<div data-imported-demo></div>'}</section>
      <section class="configuration"><label>${t('cardName')}
        <input id="widget-name" value="${escape(socket?socketOptions.name:names.get(widget.id) || '')}" placeholder="${t(widget.id==='server-usage'?'serverTitle':widget.id)}"></label>${socket?`<label>${t('icon')}
        <input id="socket-icon" value="${escape(socketOptions.icon)}" placeholder="mdi:power-socket-eu" spellcheck="false"></label>`: ''}<div id="entities">${widget.entities.map((entity,index)=>`<label>${t((widget.fields || ['socketSwitch','powerSensor','energySensor','currentSensor','voltageSensor','energyToday'])[index])} <code>${widget.id==='driveway-gate'?'button.* / input_button.* / script.* / switch.*':widget.id==='device-stability'?'binary_sensor.* / input_boolean.*':widget.id==='nice-pie-chart' && index<3?'sensor.* / switch.* / light.*':entity.split('.')[0]+'.*'}</code>
        ${widget.optionalEntities?.includes(index)?`<small>${t('optional')}</small>`:''}
        <input name="entity" value="${escape(values[index])}" placeholder="${entity}" spellcheck="false" autocapitalize="off">
        ${widget.id==='driveway-gate'?`<small>${t('gateHint')}</small>`:''}</label>
        ${widget.id==='nice-pie-chart' && index<3?`<label>${t('seriesName')} · ${t(widget.fields[index])}
          <input data-series-name value="${escape(extras.get(widget.id)?.seriesNames[index] || '')}"></label>
          <label>${t('pieGroup')} · ${t(widget.fields[index])} <small>${t('optional')}</small>
          <input data-series-group placeholder="${t('pieGroupExample')}" value="${escape(extras.get(widget.id)?.seriesGroups?.[index] || '')}"></label>
          <label hidden>${t('pieWatts')} · ${t(widget.fields[index])}
          <input data-series-watts type="number" min="0" step="any" placeholder="9" value="${extras.get(widget.id)?.seriesWatts?.[index] || ''}"></label>`:''}`).join('')}</div>
        ${additionalFields(widget)}
        ${socket?`<label>${t('energyDisplay')}
          <select id="energy-display">
            <option value="total">${t('energyTotal')}</option>
            <option value="today" ${socketOptions.energyDisplay==='today'?'selected':''}>${t('energyToday')}</option>
          </select>
        </label>
        <label class="chart-choice"><input type="checkbox" id="socket-chart" ${socketOptions.showChart?'checked':''}> ${t('showChart')}</label>` : ''}
        <p id="entity-error" role="status" hidden>${t(wifi?'wifiInvalid':'invalidEntity')}</p>
        ${wifi?'<details id="wifi-yaml"><summary>YAML</summary>':''}
        <textarea id="yaml" aria-label="YAML" readonly rows="9" spellcheck="false"></textarea>
        ${wifi?'</details>':''}
        <div class="detail-actions"><button class="primary" data-copy="${widget.id}">${t('copy')}</button>
        </div>
        ${yamlTester(widget)}
        ${resourceHelp(widget)}
      </section></div><div class="dialog-status" role="status" hidden></div>`
  updateYaml()
  if (!dialog.open) dialog.showModal()
  if (socket) updateSocketDemo()
  else void showImportedDemo(widget).catch(()=>{
    const host=dialog.querySelector('[data-imported-demo]')
    if (host && active===widget) host.textContent=translate('demoUnavailable',language())
  })
  void manageResource()
}

function configOptions(widget) {
  const name=widget.id==='socket'?socketOptions.name:names.get(widget.id)
  if (widget.id==='wifi-share') return {ssid:'',password:'',...extras.get(widget.id),name:name?.trim() || ''}
  return {...socketOptions,...extras.get(widget.id),language:language(),icon:socketOptions.icon.trim(),name:name?.trim() || translate(widget.id==='server-usage'?'serverTitle':widget.id,language())}
}

function updateYaml() {
  const entities = [...dialog.querySelectorAll('[name="entity"]')].map(input=>input.value.trim())
  const selection=$('#energy-display')
  if (selection) {
    selection.options[1].disabled=!entities[5]
    if (!entities[5]) selection.value='total'
    socketOptions.energyDisplay=selection.value
  }
  if (active.phaseKeys) {
    const phases=[{},{},{}]
    for (const input of dialog.querySelectorAll('[data-phase]')) phases[Number(input.dataset.phase)][input.dataset.phaseKey]=input.value.trim()
    extras.set(active.id,{phases,...(active.id==='energy-mini' ? {optimized:$('#mini-optimized').checked} : {})})
  }
  if(active.id==='smart-kettle')extras.set(active.id,{
    estimate_water:$('#estimate').checked,debug:$('#meter-debug').checked,
    capacity_l:$('#capacity').valueAsNumber,power_w:$('#watts').valueAsNumber,
  })
  if (active.id==='wifi-share') extras.set(active.id,{
    ssid:$('#wifi-ssid').value,password:$('#wifi-password').value,notes:$('#wifi-notes').value,show_qr:$('#wifi-qr').checked,
  })
  if (active.id==='driveway-gate') extras.set(active.id,{grayscale:$('#gate-grayscale').checked})
  if (active.id==='presence-house') extras.set(active.id,{gateInverted:$('#presence-gate-inverted').checked})
  if (active.id==='device-stability') extras.set(active.id,{default_range:$('#stability-range').value,show_legend:$('#stability-legend').checked})
  if (active.id==='server-usage') extras.set(active.id,{
    disk_history:$('#server-disk-history').value,
    load_history:$('#server-load-history').value,
    temperature_view:$('#server-temperature-view').value,
    charts:Object.fromEntries([...dialog.querySelectorAll('[data-server-chart]')]
      .map(input=>[input.dataset.serverChart,input.checked])),
  })
  if (active.id==='nice-pie-chart') {
    const unit=$('#series-unit')
    const seriesWatts=[...dialog.querySelectorAll('[data-series-watts]')].map((input,i)=>{
      const switched=isSwitchedLoad(entities[i])
      if (switched && input.parentElement.hidden && !Object.hasOwn(powerUnits,unit.value.trim())) unit.value='W'
      input.parentElement.hidden=!switched
      return input.valueAsNumber
    })
    extras.set(active.id,{
      seriesGroups:[...dialog.querySelectorAll('[data-series-group]')].map(input=>input.value.trim()),
      seriesWatts,unit:unit.value.trim(),seriesNames:[...dialog.querySelectorAll('[data-series-name]')].map(input=>input.value.trim()),
    })
  }
  drafts.set(active.id,entities)
  let yaml = ''
  try { yaml = widgetYaml(active,entities,configOptions(active)) } catch (error) {
    if (active.id==='nice-pie-chart') $('#entity-error').textContent=translate(error.message,language())
  }
  $('#yaml').value = yaml
  $('#entity-error').hidden = Boolean(yaml)
  dialog.querySelector('[data-copy]').disabled = !yaml
  dialog.querySelector('[data-use-generated]').disabled = !yaml
}
function announce(key) {
  const status = dialog.open ? dialog.querySelector('.dialog-status') : $('#status')
  status.textContent = translate(key,language())
  status.hidden = false
  clearTimeout(statusTimer)
  statusTimer = setTimeout(()=>{status.hidden=true},3500)
}
async function copyWidget(widget) {
  try {
    const yaml = widgetYaml(widget,drafts.get(widget.id) || widget.entities,configOptions(widget))
    await navigator.clipboard.writeText(yaml)
    announce('copied')
  } catch {
    if (!dialog.open) openWidget(widget)
    if (!$('#yaml').value) return $('#wifi-ssid, #entities input')?.focus()
    if (widget.id==='wifi-share') $('#wifi-yaml').open=true
    $('#yaml').focus()
    $('#yaml').select()
    announce('manualCopy')
  }
}

document.addEventListener('click',event=>{
  const button = event.target.closest('button')
  if (!button) return
  const data = button.dataset
  if (data.section) { section=data.section; render(); void manageResource() }
  if (data.open) openWidget(widgets.find(widget=>widget.id===data.open))
  if (data.copy) {
    const widget=widgets.find(item=>item.id===data.copy)
    if (!dialog.open && !drafts.has(widget.id)) openWidget(widget)
    else void copyWidget(widget)
  }
  if (data.installWidget) void manageResource(installed(data.installWidget)?'remove':'install',data.installWidget)
  if ('resource' in data) {
    void (async () => {
      try { await navigator.clipboard.writeText(resourceFor(widgets.find(widget=>widget.id===data.resource))); announce('copiedResource') }
      catch { const input=button.closest('.resource-help').querySelector('input'); input.focus(); input.select(); announce('manualResource') }
    })()
  }
  if ('testYaml' in data) void testYaml()
  if ('useGenerated' in data) {
    const input=$('#yaml-input')
    input.value=$('#yaml').value
    input.dispatchEvent(new Event('input',{bubbles:true}))
    input.focus()
  }
  if ('close' in data) {
    $('#yaml-preview')?.replaceChildren()
    dialog.close()
  }
})
document.addEventListener('input',({target})=>{
  if (target.id==='yaml-input') {
    yamlDrafts.set(active.id,target.value)
    $('#yaml-preview').replaceChildren()
    $('#yaml-test-status').hidden=true
  }
  if (target.id==='search') { query=target.value; renderCards() }
  if (active?.id==='socket' && ['widget-name','socket-icon','socket-chart','energy-display'].includes(target.id)) {
    Object.assign(socketOptions,{name:$('#widget-name').value,icon:$('#socket-icon').value,showChart:$('#socket-chart').checked})
    updateYaml()
    updateSocketDemo()
  }
  if (target.id==='widget-name' && active?.id!=='socket') {
    names.set(active.id,target.value)
    updateYaml()
    if (['server-usage','device-stability','presence-house','tesla-model-y','thermomix-tm7','jura-z10','entrance-door','driveway-gate','smart-kettle'].includes(active.id)) void showImportedDemo(active).catch(()=>{})
  }
  if (dialog.contains(target) && (target.name==='entity' || target.matches('[data-kettle],[data-wifi],[data-phase],[data-series-name],[data-series-group],[data-series-watts],#series-unit,[data-server-chart],#server-disk-history,#server-load-history,#server-temperature-view,#stability-range,#stability-legend,#mini-optimized,#gate-grayscale,#presence-gate-inverted'))) {
    updateYaml()
    if (active.id==='socket') updateSocketDemo()
    if ((target.id==='mini-optimized' || ['nice-pie-chart','server-usage','device-stability','presence-house','tesla-model-y','thermomix-tm7','jura-z10','entrance-door','driveway-gate','smart-kettle'].includes(active.id)) && $('#yaml').value) void showImportedDemo(active).catch(()=>{})
  }
})
document.addEventListener('change',({target})=>{
  if (target.id!=='language') return
  preference=target.value
  try { localStorage.setItem('manywidgets-language',preference) } catch {}
  render()
  $('#language').focus()
})
dialog.addEventListener('close',()=>$('#yaml-preview')?.replaceChildren())
render()
void manageResource()
