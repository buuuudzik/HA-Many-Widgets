import {dashboardResource, widgets, widgetYaml} from './catalog.mjs'
import {languages, resolveLanguage, translate} from './locale.mjs'

import './socket-card.mjs'

const $ = selector => document.querySelector(selector)
const escape = value => String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char])
const sections = ['catalog','guide','settings']
const official = 'https://www.home-assistant.io/dashboards/'
const installation = 'https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url='+encodeURIComponent('https://github.com/buuuudzik/HA-Many-Widgets')
const dialog = $('#widget-dialog')
const drafts = new Map()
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
    <div class="card-actions"><button data-open="${widget.id}">${t('demo')} · ${t('configure')}</button>
      <button class="primary" data-copy="${widget.id}">${t('copy')}</button>
      ${installButton()}</div></div>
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
      <div class="results" id="results"></div>`
    renderCards()
  } else if (section==='guide') {
    view.innerHTML = `<div class="heading"><h1>${t('guide')}</h1></div>
      <section class="panel"><h2>${t('install')}</h2><ol><li>${t('step1')}</li><li>${t('step2')}</li></ol>
      <p>${t('permissions')}</p>${resourceHelp()}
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
  const values=drafts.get('socket') || widgets[0].entities
  card.setConfig({entity:values[0]?entity:undefined,power_entity:power,energy_entity:energy,
    current_entity:values[3]?current:undefined,voltage_entity:values[4]?voltage:undefined,
    energy_today_entity:values[5]?energyToday:undefined,energy_display:socketOptions.energyDisplay,icon:socketOptions.icon.trim(),
    name:socketOptions.name.trim() || translate('socket',language()),show_chart:socketOptions.showChart})
  card.hass=card.demoHass
}

function openWidget(widget) {
  active = widget
  const values = drafts.get(widget.id) || [...widget.entities.slice(0,5),'']
  dialog.innerHTML = `<header><div><h2 id="widget-title">${t(widget.id)}</h2></div>
    <button data-close aria-label="${t('close')}" title="${t('close')}">×</button></header>
    <div class="detail"><section><p class="eyebrow">${t('demo')} · ${t('sample')}</p><manywidgets-socket id="socket-demo"></manywidgets-socket></section>
      <section class="configuration"><label>${t('cardName')}
        <input id="socket-name" value="${escape(socketOptions.name)}" placeholder="${t('socket')}"></label><label>${t('icon')}
        <input id="socket-icon" value="${escape(socketOptions.icon)}" placeholder="mdi:power-socket-eu" spellcheck="false"></label><div id="entities">${widget.entities.map((entity,index)=>`<label>${t(['socketSwitch','powerSensor','energySensor','currentSensor','voltageSensor','energyToday'][index])} <code>${entity.split('.')[0]}.*</code>
        ${widget.optionalEntities?.includes(index)?`<small>${t('optional')}</small>`:''}
        <input name="entity" value="${escape(values[index])}" placeholder="${entity}" spellcheck="false" autocapitalize="off"></label>`).join('')}</div>
        <label>${t('energyDisplay')}
          <select id="energy-display">
            <option value="total">${t('energyTotal')}</option>
            <option value="today" ${socketOptions.energyDisplay==='today'?'selected':''}>${t('energyToday')}</option>
          </select>
        </label>
        <label class="chart-choice"><input type="checkbox" id="socket-chart" ${socketOptions.showChart?'checked':''}> ${t('showChart')}</label>
        <p id="entity-error" role="status" hidden>${t('invalidEntity')}</p>
        <textarea id="yaml" aria-label="YAML" readonly rows="9" spellcheck="false"></textarea>
        <div class="detail-actions"><button class="primary" data-copy="${widget.id}">${t('copy')}</button>
        </div>
        ${resourceHelp()}
      </section></div><div class="dialog-status" role="status" hidden></div>`
  updateYaml()
  if (!dialog.open) dialog.showModal()
  updateSocketDemo()
  void manageResource()
}

function updateYaml() {
  const entities = [...dialog.querySelectorAll('[name="entity"]')].map(input=>input.value.trim())
  const selection=$('#energy-display')
  selection.options[1].disabled=!entities[5]
  if (!entities[5]) selection.value='total'
  socketOptions.energyDisplay=selection.value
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
  if (data.open) openWidget(widgets.find(widget=>widget.id===data.open))
  if (data.copy) {
    const widget=widgets.find(item=>item.id===data.copy)
    if (!dialog.open && !drafts.has(widget.id)) openWidget(widget)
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
})
document.addEventListener('input',({target})=>{
  if (target.id==='search') { query=target.value; renderCards() }
  if (['socket-name','socket-icon','socket-chart','energy-display'].includes(target.id)) {
    Object.assign(socketOptions,{name:$('#socket-name').value,icon:$('#socket-icon').value,showChart:$('#socket-chart').checked})
    updateYaml()
    updateSocketDemo()
  }
  if (target.name==='entity' && dialog.contains(target)) {
    updateYaml()
    updateSocketDemo()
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
