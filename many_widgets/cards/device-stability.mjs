import {LitElement,css,html} from 'lit'
import {resolveLanguage,translate} from '../web/locale.mjs'
import {isBooleanEntity,normalizeStabilityRange,stabilityRanges} from '../web/device-stability-config.mjs'

const MINUTE = 60 * 1000
const REFRESH_INTERVAL = 5 * MINUTE
const statusOf = state => state === 'on' ? 'online' : state === 'off' ? 'offline' : 'unknown'

export function summarizeHistory(rows,start,end) {
  const changes = rows.flatMap(row => {
    const at = Date.parse(row?.last_changed ?? row?.last_updated)
    return Number.isFinite(at) && at < end ? [{at,status:statusOf(row.state)}] : []
  }).sort((a,b) => a.at-b.at)
  const segments = [{start,status:'unknown'}]
  for (const change of changes) {
    const at = Math.max(start,change.at)
    const previous = segments.at(-1)
    if (at === previous.start) previous.status = change.status
    else if (previous.status !== change.status) segments.push({start:at,status:change.status})
  }

  let online = 0, downtime = 0, interruptions = 0, longest = 0
  for (const [index,segment] of segments.entries()) {
    segment.end = segments[index+1]?.start ?? end
    const duration = segment.end - segment.start
    if (segment.status === 'online') online += duration
    if (segment.status === 'offline') {
      downtime += duration
      longest = Math.max(longest,duration)
      if (segments[index-1]?.status === 'online') interruptions++
    }
  }
  const known = online + downtime
  return {segments,downtime,interruptions,longest,known,uptime:known ? online/known : null}
}

function formatDuration(milliseconds,locale,round = Math.round) {
  const minutes = round(milliseconds/MINUTE)
  if (milliseconds > 0 && minutes === 0) return '< ' + unit(1,'minute')
  const days = Math.floor(minutes/1440)
  const hours = Math.floor(minutes%1440/60)
  const parts = []
  if (days) parts.push(unit(days,'day'))
  if (hours) parts.push(unit(hours,'hour'))
  if (!days && (minutes%60 || !hours)) parts.push(unit(minutes%60,'minute'))
  return parts.join(' ')

  function unit(value,name) {
    return new Intl.NumberFormat(locale,{style:'unit',unit:name}).format(value)
  }
}

class DeviceStability extends LitElement {
  static properties = {hass:{},config:{state:true},range:{state:true},report:{state:true},error:{state:true},now:{state:true}}
  requestId = 0

  constructor() {
    super()
    this.now = Date.now()
  }

  static getStubConfig() { return {entity:'binary_sensor.device_online'} }
  getCardSize() { return 4 }

  setConfig(config) {
    if (!isBooleanEntity(config?.entity)) throw new Error('device-stability requires a binary_sensor or input_boolean entity.')
    const range = normalizeStabilityRange(config.default_range ?? undefined)
    if (!range) throw new Error('default_range must be 24h, 7d or 30d.')
    if (config.name !== undefined && typeof config.name !== 'string') throw new Error('name must be a string.')
    if (config.show_legend !== undefined && typeof config.show_legend !== 'boolean') {
      throw new Error('show_legend must be a boolean.')
    }
    this.requestId++
    this.config = config
    this.range = range
    this.report = null
    this.error = false
  }

  connectedCallback() {
    super.connectedCallback()
    this.now = Date.now()
    this.timer = setInterval(() => this.refresh(),REFRESH_INTERVAL)
    this.clock = setInterval(() => {
      if (this.hass?.states?.[this.config?.entity]?.state === 'off') this.now = Date.now()
    },MINUTE)
    this.refresh()
  }

  disconnectedCallback() {
    super.disconnectedCallback()
    clearInterval(this.timer)
    clearInterval(this.clock)
    this.requestId++
  }

  updated(changes) {
    const id = this.config?.entity
    const previous = changes.get('hass')?.states?.[id]
    const current = this.hass?.states?.[id]
    if (current?.state === 'off' && (changes.has('config') ||
        (changes.has('hass') && previous?.last_changed !== current.last_changed))) this.now = Date.now()
    if (changes.has('config') || changes.has('range') ||
        (changes.has('hass') && (!changes.get('hass') || previous?.state !== current?.state))) {
      this.refresh()
    }
  }

  async refresh() {
    if (!this.isConnected || !this.hass || !this.config) return
    const request = ++this.requestId
    const {entity} = this.config
    const end = Date.now()
    const start = end - stabilityRanges[this.range].duration
    const params = new URLSearchParams({
      filter_entity_id:entity,end_time:new Date(end).toISOString(),
      significant_changes_only:'0',minimal_response:'1',no_attributes:'1',
    })
    try {
      const result = await this.hass.callApi('GET',`history/period/${encodeURIComponent(new Date(start).toISOString())}?${params}`)
      if (!Array.isArray(result) || !result.every(Array.isArray)) throw new Error('Invalid history response.')
      if (request !== this.requestId) return
      this.report = {start,end,...summarizeHistory(result[0] ?? [],start,end)}
      this.error = false
    } catch {
      if (request !== this.requestId) return
      this.error = true
    }
  }

  selectRange(event) {
    if (this.range === event.target.value) return
    this.requestId++
    this.report = null
    this.error = false
    this.range = event.target.value
  }

  render() {
    if (!this.config || !this.hass) return html``
    const locale = resolveLanguage(this.hass.locale?.language ?? this.hass.language)
    const t = key => translate(key,locale)
    const current = this.hass.states?.[this.config.entity]
    const currentStatus = statusOf(current?.state)
    const offlineSince = Date.parse(current?.last_changed)
    const offlineFor = this.now - offlineSince
    const statusText = currentStatus === 'online' ? 'OK' : currentStatus === 'unknown' ? t('serverNoData') :
      Number.isFinite(offlineFor) && offlineFor > 0
        ? t('stabilityOfflineFor').replace('{duration}',formatDuration(offlineFor,locale,Math.floor))
        : t('stabilityOfflineNow')
    const report = this.report
    const fullyOnline = report?.uptime === 1 && report.known === report.end-report.start &&
      report.downtime === 0 && report.interruptions === 0 && report.longest === 0
    const percent = new Intl.NumberFormat(locale,{style:'percent',maximumFractionDigits:2})
    const axis = new Intl.DateTimeFormat(locale,{
      timeZone:this.hass.config?.time_zone,
      ...(this.range === '24h' ? {hour:'2-digit',minute:'2-digit'} : {month:'short',day:'numeric'}),
    })
    const detail = new Intl.DateTimeFormat(locale,{timeZone:this.hass.config?.time_zone,dateStyle:'short',timeStyle:'short'})
    const duration = value => report?.known ? formatDuration(value,locale) : '—'
    const labels = {online:'stabilityOnline',offline:'stabilityOffline',unknown:'stabilityUnknown'}
    return html`<ha-card>
      <header>
        <h2>${this.config.name?.trim() || t('device-stability')}</h2>
        <fieldset class="range-control" aria-label="${t('stabilityRange')}">
          ${Object.entries(stabilityRanges).map(([key,{label}]) => html`
            <label title="${t(label)}">
              <input type="radio" name="stability-range" value="${key}" aria-label="${t(label)}"
                .checked="${key === this.range}" @change="${this.selectRange}">
              <span aria-hidden="true">${key}</span>
            </label>`)}
        </fieldset>
      </header>
      <div class="uptime">
        <div class="uptime-reading"><strong>${report?.uptime != null ? percent.format(report.uptime) : '—'}</strong>
          <span>${t('serverUptime')}</span></div>
        <span class="live-status live-${currentStatus}">${statusText}</span>
      </div>
      ${report ? html`
        <div class="timeline" role="group" aria-label="${t('stabilityRange')}">
          ${report.segments.map(segment => {
            const description = `${t(labels[segment.status])} · ${detail.formatRange(segment.start,segment.end)}`
            return html`<span class="${segment.status}" style="flex-grow:${segment.end-segment.start}"
              role="img" aria-label="${description}" title="${description}"></span>`
          })}
        </div>
        ${fullyOnline ? null : html`<div class="axis" aria-hidden="true">${[0,.25,.5,.75,1].map(fraction =>
          html`<span>${axis.format(report.start+(report.end-report.start)*fraction)}</span>`)}</div>`}` : null}
      ${this.error || !report || !report.known ? html`<p class="status" role="status">${t(this.error ?
        'serverHistoryError' : report ? 'serverNoData' : 'stabilityLoading')}</p>` : null}
      ${fullyOnline || this.config.show_legend === false ? null : html`<div class="legend">${Object.entries(labels).filter(([status]) => status !== 'unknown' ||
        report?.segments.some(item => item.status === 'unknown')).map(([status,label]) =>
        html`<span><i class="${status}" aria-hidden="true"></i>${t(label)}</span>`)}</div>`}
      ${fullyOnline ? null : html`<dl class="${this.config.show_legend === false ? 'without-legend' : ''}">
        <div><dt>${t('stabilityDowntime')}</dt><dd>${duration(report?.downtime)}</dd></div>
        <div><dt>${t('stabilityInterruptions')}</dt><dd>${report?.known ? report.interruptions.toLocaleString(locale) : '—'}</dd></div>
        <div><dt>${t('stabilityLongest')}</dt><dd>${duration(report?.longest)}</dd></div>
      </dl>`}
    </ha-card>`
  }

  static styles = css`
    :host { display:block; container-type:inline-size; font-variant-numeric:tabular-nums; }
    ha-card { padding:16px; }
    header { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; }
    h2 { margin:0; color:var(--primary-text-color); font-size:15px; font-weight:600; }
    .range-control { display:inline-flex; gap:1px; min-width:0; margin:0; padding:2px;
      border:1px solid var(--divider-color,#d8dce0); border-radius:999px;
      background:var(--secondary-background-color,#f3f5f4); }
    .range-control label { position:relative; cursor:pointer; }
    .range-control input { position:absolute; width:1px; height:1px; margin:0; opacity:0; }
    .range-control span { display:block; min-width:20px; padding:2px 4px; border-radius:999px;
      color:var(--secondary-text-color,#626b73); text-align:center; font-size:10px; line-height:1.2; font-weight:600; white-space:nowrap; }
    .range-control label:hover span { color:var(--primary-text-color,#17201c); }
    .range-control input:checked + span { background:var(--ha-card-background,var(--card-background-color,#fff));
      color:var(--primary-text-color,#17201c); box-shadow:0 1px 3px #0002; }
    .range-control input:focus-visible + span { outline:2px solid var(--primary-color,#16825a); outline-offset:1px; }
    .uptime { display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:4px 8px; margin:10px 0 12px; }
    .uptime-reading { display:flex; align-items:baseline; gap:8px; }
    .uptime strong { font-size:36px; line-height:1.15; color:var(--success-color,#00713a); }
    .uptime span,.axis,.legend,dt,.status { font-size:12px; color:var(--secondary-text-color,#626b73); }
    .uptime .live-status { display:inline-flex; align-items:center; gap:5px; margin-inline-start:auto;
      font-weight:600; text-align:end; }
    .live-status::before { content:''; width:7px; height:7px; flex:none; border-radius:50%; background:currentColor; }
    .uptime .live-online { color:var(--success-color,#00713a); }
    .uptime .live-offline { color:var(--error-color,#b72332); }
    .timeline { height:24px; display:flex; overflow:hidden; border-radius:4px; }
    .timeline span { flex-basis:0; min-width:0; }
    .online { background:var(--stability-online,#209968); }
    .offline { background:var(--stability-offline,#d74343); }
    .unknown { background:repeating-linear-gradient(135deg,transparent 0 3px,var(--secondary-text-color,#626b73) 3px 4px);
      background-color:var(--divider-color,#e4e6e9); }
    .axis { display:flex; justify-content:space-between; gap:4px; margin-top:10px; white-space:nowrap; }
    .legend { display:flex; flex-wrap:wrap; gap:6px 16px; margin:12px 0 16px; }
    .legend span { display:inline-flex; align-items:center; gap:4px; }
    .legend i { width:9px; height:9px; border-radius:50%; }
    dl { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:8px; border-top:1px solid var(--divider-color,#e4e6e9);
      padding-top:14px; margin:0; }
    dl.without-legend { margin-top:16px; }
    dd { margin:4px 0 0; font-size:14px; font-weight:600; }
    @container (max-width:320px) { .axis span:nth-child(even) { display:none; } }
  `
}

if (!customElements.get('device-stability')) {
  customElements.define('device-stability',DeviceStability)
  window.customCards ??= []
  window.customCards.push({type:'device-stability',name:'Device Stability',description:'Uptime and outages from a boolean entity.'})
}
