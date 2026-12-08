import {dashboardResource, widgets, widgetYaml} from './catalog.mjs'
import {languages, resolveLanguage, translate} from './locale.mjs'

import './socket-card.mjs'

const $ = selector => document.querySelector(selector)
const escape = value => String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char])
const categories = ['all','controls','climate','monitoring','planning']
const sections = ['catalog','guide','settings']
const official = 'https://www.home-assistant.io/dashboards/'
const installation = 'https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url='+encodeURIComponent('https://github.com/buuuudzik/HA-Many-Widgets')
const dialog = $('#widget-dialog')
const drafts = new Map()
let socketOptions = {name:'',icon:'',showChart:true}
let section = 'catalog', category = 'all', query = '', active, statusTimer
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

function demo(widget, interactive=false) {
  if (widget.id==='socket') return interactive ? '<manywidgets-socket id="socket-demo"></manywidgets-socket>' :
    `<div class="demo demo-socket theme-controls"><div><strong>126 W</strong><small>3.42 kWh</small></div><span class="sample-icon">⏻</span></div>`
  const visual = ({
    tile: () => `<span class="sample-icon">${widget.glyph}</span><strong data-demo-value>${widget.sample}</strong>`,
    dial: () => `<div class="dial"><strong data-demo-value>${widget.sample}</strong></div>`,
    gauge: () => `<div class="gauge"><strong>${widget.sample}</strong></div>`,
    graph: () => `<div class="graph" aria-hidden="true">${[32,45,38,53,70,62,81,73,91].map(height=>`<i class="h${height}"></i>`).join('')}</div><strong>${widget.sample}</strong>`,
    list: () => `<div class="sample-list" aria-hidden="true">${[1,2,3].map(()=>`<span>${widget.sample} <i></i></span>`).join('')}</div>`,
    calendar: () => `<div class="sample-days">${[10,11,12,13,14,15,16].map(day=>`<span ${day===12?'class="chosen"':''}>${day}</span>`).join('')}</div>`,
    weather: () => `<span class="sun">${widget.glyph}</span><strong>${widget.sample}</strong>`,
    button: () => `<span class="sample-icon">${widget.glyph}</span><strong data-demo-value>${widget.id==='switch'?t('on'):widget.sample}</strong>`,
  })[widget.preview]()
  const input = {
    light: `<label class="demo-input">${t('brightness')} <input type="range" min="0" max="100" value="70" data-demo-range></label>`,
    temperature: `<label class="demo-input">${t('temperature')} <input type="range" min="15" max="30" step=".5" value="21.5" data-demo-range></label>`,
    switch: `<button type="button" data-demo-switch aria-pressed="true">${t('switch')}</button>`,
    scene: `<button type="button" data-demo-scene>${t('scene')}</button>`,
  }[widget.id] || ''
  return `<div class="demo demo-${widget.preview} theme-${widget.category}">${visual}${interactive?input:''}</div>`
}

function renderCards() {
  const terms = normalize(query.trim()).split(/\s+/)
  const visible = widgets.filter(widget => (category==='all' || widget.category===category) && terms.every(term =>
    normalize([translate(widget.id,language()),translate(widget.id,'en'),translate(widget.category,language()),widget.type,...widget.entities].join(' ')).includes(term)))
  $('#results').innerHTML = visible.map(widget=>`<article class="card">
    ${demo(widget)}
    <div class="card-body"><div class="card-label"><span>${t(widget.category)}</span><code>${widget.type}</code></div>
    <h2>${t(widget.id)}</h2>
    <div class="card-actions"><button data-open="${widget.id}">${t('demo')} · ${t('configure')}</button>
      <button class="primary" data-copy="${widget.id}">${t('copy')}</button>
      ${widget.id==='socket'?installButton():''}</div></div>
  </article>`).join('') || `<p class="empty" role="status">${t('empty')}</p>`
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
      <div class="categories">${categories.map(key=>`<button data-category="${key}" aria-pressed="${key===category}">${t(key)}</button>`).join('')}</div>
      <div class="results" id="results"></div>`
    renderCards()
  } else if (section==='guide') {
    view.innerHTML = `<div class="heading"><h1>${t('guide')}</h1></div>
      <section class="panel"><h2>${t('install')}</h2><ol><li>${t('step1')}</li><li>${t('step2')}</li></ol>
      <p>${t('updates')}</p><p>${t('permissions')}</p>${resourceHelp()}
      <div class="detail-actions"><a class="support-link" href="${installation}" target="_blank" rel="noopener">${t('addToHA')} ↗</a>
      <a class="support-link coffee" href="https://buymeacoffee.com/buuuudzik" target="_blank" rel="noopener">☕ Buy me a coffee</a>
      <a href="${official}cards/" target="_blank" rel="noopener">Home Assistant ↗</a></div></section>`
  } else {
    view.innerHTML = `<div class="heading"><h1>${t('settings')}</h1></div>
      <section class="panel"><label>${t('language')} <select id="language">${Object.entries({auto:translate('automatic',language()),...languages})
        .map(([key,label])=>`<option value="${key}" ${key===preference?'selected':''}>${escape(label)}</option>`).join('')}</select></label></section>`
  }
}

let resourceStatus = 'resourceHelp'
let registeredResource
let registration
let resourceChecked = false

function syncResourceControls() {
  for (const element of document.querySelectorAll('[data-resource-status]')) {
    element.textContent=translate(resourceStatus,language())
  }
  for (const button of document.querySelectorAll('[data-install-widget]')) {
    button.textContent=translate(registeredResource?'uninstall':'installWidget',language())
    button.disabled=Boolean(registration) || !resourceChecked
  }
}

function manageResource(action='check') {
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
    const installed=resources.find(item=>item.url===dashboardResource && item.type==='module')
    registeredResource=installed
    if (action==='remove' && installed) {
      if (!confirm(translate('uninstallPrompt',language()))) return
      await hass.callWS({type:'lovelace/resources/delete',resource_id:installed.id})
      registeredResource=undefined
    }
    if (action==='install' && !installed) {
      const assets=await fetch('/local/manywidgets/version.json',{cache:'no-store'})
      if (!assets.ok || !/^[a-f0-9]{16}$/.test((await assets.json()).version)) throw new Error('Missing installed assets')
      if (resources.some(item=>item.url===dashboardResource)) throw new Error('Unexpected resource type')
      registeredResource=await hass.callWS({type:'lovelace/resources/create',url:dashboardResource,res_type:'module'})
    }
  }
  registration=(navigator.locks ? navigator.locks.request('manywidgets-resource',change) : change())
    .then(()=>{resourceChecked=true;resourceStatus=registeredResource?'resourceReady':'resourceHelp'},
      ()=>{resourceStatus='resourceHelp'})
    .finally(()=>{registration=undefined;syncResourceControls()})
  syncResourceControls()
  return registration
}

function installButton() {
  return homeAssistant()?.user?.is_admin ? `<button data-install-widget ${!resourceChecked || registration?'disabled':''}>
    ${t(registeredResource?'uninstall':'installWidget')}</button>` : ''
}

function resourceHelp() {
  return `<section class="resource-help"><p data-resource-status role="status">${t(resourceStatus)}</p>
    <input id="resource-url" readonly value="${dashboardResource}" aria-label="${t('resource')}">
    ${installButton()} <button data-resource>${t('copyResource')}</button></section>`
}

function updateSocketDemo() {
  const card = $('#socket-demo')
  if (!card) return
  const [entity,power,energy,current,voltage] = widgets[0].entities
  const now=Date.now()/1000
  if (!card.demoHass) {
    const hass={language:language(),states:{
      [entity]:{state:'on'},
      [power]:{state:'126',attributes:{unit_of_measurement:'W'}},
      [energy]:{state:'3.42',attributes:{unit_of_measurement:'kWh'}},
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
  const values=drafts.get('socket') || widgets[0].entities
  card.setConfig({entity:values[0]?entity:undefined,power_entity:power,energy_entity:energy,
    current_entity:values[3]?current:undefined,voltage_entity:values[4]?voltage:undefined,icon:socketOptions.icon.trim(),
    name:socketOptions.name.trim() || translate('socket',language()),show_chart:socketOptions.showChart})
  card.hass=card.demoHass
}

function openWidget(widget) {
  active = widget
  const values = drafts.get(widget.id) || widget.entities
  dialog.innerHTML = `<header><div><span class="eyebrow">${t(widget.category)}</span><h2 id="widget-title">${t(widget.id)}</h2></div>
    <button data-close aria-label="${t('close')}" title="${t('close')}">×</button></header>
    <div class="detail"><section><p class="eyebrow">${t('demo')} · ${t('sample')}</p>${demo(widget,true)}</section>
      <section class="configuration">${widget.id==='socket'?`<label>${t('cardName')}
        <input id="socket-name" value="${escape(socketOptions.name)}" placeholder="${t('socket')}"></label><label>${t('icon')}
        <input id="socket-icon" value="${escape(socketOptions.icon)}" placeholder="mdi:power-socket-eu" spellcheck="false"></label>`:''}<div id="entities">${widget.entities.map((entity,index)=>`<label>${t(widget.id==='socket'?['socketSwitch','powerSensor','energySensor','currentSensor','voltageSensor'][index]:'entity')} <code>${entity.split('.')[0]}.*</code>
        ${widget.optionalEntities?.includes(index)?`<small>${t('optional')}</small>`:''}
        <input name="entity" value="${escape(values[index])}" placeholder="${entity}" spellcheck="false" autocapitalize="off"></label>`).join('')}</div>
        ${widget.id==='socket'?`<label class="chart-choice"><input type="checkbox" id="socket-chart" ${socketOptions.showChart?'checked':''}> ${t('showChart')}</label>`:''}
        <p id="entity-error" role="status" hidden>${t('invalidEntity')}</p>
        <textarea id="yaml" aria-label="YAML" readonly rows="9" spellcheck="false"></textarea>
        <div class="detail-actions"><button class="primary" data-copy="${widget.id}">${t('copy')}</button>
          ${widget.id==='socket'?'':`<a href="${official}${widget.type}/" target="_blank" rel="noopener">${t('guide')} ↗</a>`}</div>
        ${widget.id==='socket'?resourceHelp():''}
      </section></div><div class="dialog-status" role="status" hidden></div>`
  updateYaml()
  if (!dialog.open) dialog.showModal()
  updateSocketDemo()
  if (widget.id==='socket') void manageResource()
}

function updateYaml() {
  const entities = [...dialog.querySelectorAll('[name="entity"]')].map(input=>input.value.trim())
  drafts.set(active.id,entities)
  let yaml = ''
  try { yaml = widgetYaml(active,entities,{...socketOptions,icon:socketOptions.icon.trim(),name:socketOptions.name.trim() || translate('socket',language())}) } catch {}
  $('#yaml').value = yaml
  $('#entity-error').hidden = Boolean(yaml)
  dialog.querySelector('[data-copy]').disabled = !yaml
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
    const yaml = widgetYaml(widget,drafts.get(widget.id) || widget.entities,{...socketOptions,icon:socketOptions.icon.trim(),name:socketOptions.name.trim() || translate('socket',language())})
    await navigator.clipboard.writeText(yaml)
    announce('copied')
  } catch {
    if (!dialog.open) openWidget(widget)
    if (!$('#yaml').value) return $('#entities input').focus()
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
  if (data.category) {
    category=data.category
    for (const item of document.querySelectorAll('[data-category]')) item.setAttribute('aria-pressed',String(item===button))
    renderCards()
  }
  if (data.open) openWidget(widgets.find(widget=>widget.id===data.open))
  if (data.copy) {
    const widget=widgets.find(item=>item.id===data.copy)
    if (widget.id==='socket' && !dialog.open && !drafts.has(widget.id)) openWidget(widget)
    else void copyWidget(widget)
  }
  if ('installWidget' in data) void manageResource(registeredResource?'remove':'install')
  if ('resource' in data) {
    void (async () => {
      try { await navigator.clipboard.writeText(dashboardResource); announce('copiedResource') }
      catch { $('#resource-url').focus(); $('#resource-url').select(); announce('manualResource') }
    })()
  }
  if ('close' in data) dialog.close()
  if ('demoSwitch' in data) {
    const on = button.getAttribute('aria-pressed')!=='true'
    button.setAttribute('aria-pressed',String(on))
    dialog.querySelector('[data-demo-value]').textContent=translate(on?'on':'off',language())
  }
  if ('demoScene' in data) announce('selectedScene')
})
document.addEventListener('input',({target})=>{
  if (target.id==='search') { query=target.value; renderCards() }
  if (['socket-name','socket-icon','socket-chart'].includes(target.id)) {
    socketOptions = {name:$('#socket-name').value,icon:$('#socket-icon').value,showChart:$('#socket-chart').checked}
    updateYaml()
    updateSocketDemo()
  }
  if (target.name==='entity' && dialog.contains(target)) {
    updateYaml()
    updateSocketDemo()
  }
  if ('demoRange' in target.dataset) {
    dialog.querySelector('[data-demo-value]').textContent = active.id==='light' ? target.value+'%' :
      new Intl.NumberFormat(language()).format(Number(target.value))+' °C'
  }
})
document.addEventListener('change',({target})=>{
  if (target.id!=='language') return
  preference=target.value
  try { localStorage.setItem('manywidgets-language',preference) } catch {}
  render()
  $('#language').focus()
})
render()
void manageResource()
