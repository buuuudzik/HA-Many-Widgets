import { LitElement, html, css, svg } from "lit";

import { resolveLanguage, translate } from "../web/locale.mjs";
import { serverEntities, diskHistoryDays, defaultDiskHistory, loadHistoryMinutes, temperatureKeys } from "../web/server-usage-config.mjs";
const LOADS = [
  { label: "CPU", icon: "mdi:chip", key: "cpu" },
  { label: "RAM", icon: "mdi:memory", key: "memory" },
];
const TEMPERATURE_COLORS = ["var(--server-chart)", "var(--server-disk-temperature)", "var(--server-board-temperature)"];
const REFRESH_INTERVAL = 300000;
const HOUR = 60 * 60000;
const HISTORY_WINDOW = 24 * HOUR;
const TEMPERATURE_RANGES = {
  "1h": {duration: HOUR, label: "serverHistory_hour"},
  "1d": {duration: HISTORY_WINDOW, label: "serverHistory"},
};
const object = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const finite = (value) => typeof value === "number" && Number.isFinite(value);

function normalizeConfig(config) {
  if (!object(config)) throw new Error("Expected a server-usage card configuration.");
  if (config.name !== undefined && typeof config.name !== "string") throw new Error("name must be a string.");
  if (config.title !== undefined && typeof config.title !== "string") throw new Error("title must be a string.");
  if (config.theme_mode !== undefined && !["auto", "light", "dark"].includes(config.theme_mode)) {
    throw new Error("theme_mode must be auto, light or dark.");
  }
  if (config.entities !== undefined && !object(config.entities)) throw new Error("entities must be a mapping.");
  const overrides = config.entities || {};
  if (Object.keys(overrides).some((key) => !Object.hasOwn(serverEntities, key))) throw new Error("Unknown key in entities.");
  const entities = { ...(config.entities ?? serverEntities) };
  for (const [key, id] of Object.entries(entities)) {
    const domain = key === "power_status" ? "binary_sensor" : "sensor";
    if (typeof id !== "string" || !new RegExp(`^${domain}\\.[a-z0-9_]+$`).test(id)) {
      throw new Error(`Invalid entity in entities.${key}.`);
    }
  }
  const charts = config.charts === undefined ? {} : config.charts;
  if (!object(charts) || Object.entries(charts).some(([key, enabled]) =>
    (key !== "fan" && !temperatureKeys.includes(key)) || typeof enabled !== "boolean")) {
    throw new Error("charts: expected boolean options for " + temperatureKeys.join(", "));
  }
  const disk_history = config.disk_history === undefined ? defaultDiskHistory : config.disk_history;
  if (typeof disk_history !== "string" || !Object.hasOwn(diskHistoryDays, disk_history)) {
    throw new Error("disk_history must be day, week or month.");
  }
  const load_history = config.load_history === undefined ? "raw" : config.load_history;
  if (typeof load_history !== "string" || !Object.hasOwn(loadHistoryMinutes, load_history)) {
    throw new Error("load_history must be " + Object.keys(loadHistoryMinutes).join(", ") + ".");
  }
  const temperature_view = config.temperature_view === undefined ? "list" : config.temperature_view;
  if (!["list", "chart"].includes(temperature_view)) throw new Error("temperature_view must be list or chart.");
  return { ...config, entities, charts, disk_history, load_history, temperature_view };
}

function numeric(state, unit) {
  if (!state || typeof state.state !== "string" || !state.state.trim()) return null;
  const value = Number(state.state);
  if (!Number.isFinite(value) || state.attributes?.unit_of_measurement !== unit) return null;
  return value;
}

function percent(state) {
  const value = numeric(state, "%");
  return value !== null && value >= 0 && value <= 100 ? value : null;
}

function temperature(state) {
  const celsius = numeric(state, "°C");
  if (celsius !== null) return celsius;
  const fahrenheit = numeric(state, "°F");
  return fahrenheit === null ? null : (fahrenheit - 32) * 5 / 9;
}

function fanReading(state) {
  const unit = state?.attributes?.unit_of_measurement;
  if (typeof unit !== "string" || !unit.trim()) return null;
  const value = numeric(state, unit);
  return value !== null && value >= 0 ? { value, unit } : null;
}

function display(value, locale, digits = 1) {
  return finite(value) ? value.toLocaleString(locale, { maximumFractionDigits: digits }) : "—";
}

function uptime(timestamp, now, locale, t) {
  const time = Date.parse(timestamp);
  if (!Number.isFinite(time) || time > now) return t("serverNoData");
  const minutes = Math.floor((now - time) / 60000);
  const days = Math.floor(minutes / 1440), hours = Math.floor(minutes % 1440 / 60);
  const format = (value, unit) => new Intl.NumberFormat(locale, { style: "unit", unit }).format(value);
  return days ? `${format(days, "day")} ${format(hours, "hour")}`
    : hours ? `${format(hours, "hour")} ${format(minutes % 60, "minute")}` : format(minutes, "minute");
}

function powerStatus(state) {
  if (!state || !["on", "off"].includes(state.state)) return { label: "serverNoData", kind: "unknown" };
  const deviceClass = state.attributes?.device_class;
  if (deviceClass === "problem") return state.state === "on"
    ? { label: "serverProblem", kind: "bad" } : { label: "OK", kind: "good" };
  if (deviceClass === "power") return state.state === "on"
    ? { label: "OK", kind: "good" } : { label: "serverNoPower", kind: "bad" };
  return { label: state.state === "on" ? "on" : "off", kind: "unknown" };
}

function diskStatus(value) {
  if (value === null) return { label: "serverNoData", kind: "unknown" };
  if (value >= 95) return { label: "serverCriticalDisk", kind: "bad" };
  if (value >= 90) return { label: "serverLowDisk", kind: "warning" };
  return { label: "serverDiskSpace", kind: "good" };
}

function parseHistory(groups, metrics, start, end) {
  if (!Array.isArray(groups) || groups.some((group) => !Array.isArray(group))) {
    throw new Error("Invalid Home Assistant history response.");
  }
  const ids = [...new Set(metrics.map(([, id]) => id))];
  const byId = Object.fromEntries(ids.map((id) => [id, []]));
  for (const group of groups) {
    for (const item of group) {
      if (!item || !Object.hasOwn(byId, item.entity_id)) continue;
      const time = Date.parse(item.last_updated || item.last_changed);
      if (!Number.isFinite(time)) throw new Error(`Invalid history timestamp for ${item.entity_id}.`);
      byId[item.entity_id].push({ time, state: item });
    }
  }
  for (const id of ids) {
    const points = byId[id].sort((a, b) => a.time - b.time);
    const initial = points.filter((point) => point.time <= start).at(-1);
    const visible = points.filter((point) => point.time > start && point.time <= end);
    if (initial) visible.unshift({ ...initial, time: start });
    if (visible.length) visible.push({ ...visible[visible.length - 1], time: end });
    byId[id] = visible;
  }
  return Object.fromEntries(metrics.map(([key, id, read]) => [key,
    byId[id].map(({ time, state }) => ({ time, value: read(state) })),
  ]));
}

function peakHistory(points, start, end, minutes) {
  const interval = minutes * 60000;
  const lastBucket = Math.max(0, Math.ceil((end - start) / interval) - 1);
  const simplified = [];
  if (lastBucket === 0) {
    const maximum = points.reduce((top, point) => Math.max(top, point.value ?? -Infinity), -Infinity);
    let first = null;
    for (const point of points) {
      if (point.value === null) {
        if (first !== null) simplified.push({time: first, value: maximum}, {time: point.time, value: maximum});
        simplified.push(point);
        first = null;
      } else {
        first ??= point.time;
      }
    }
    if (first !== null) simplified.push({time: first, value: maximum}, {time: end, value: maximum});
    return simplified;
  }
  let bucket = -1, peak = null, previous = null;
  for (const point of points) {
    const nextBucket = Math.min(lastBucket, Math.floor((point.time - start) / interval));
    if (previous?.value != null) {
      // Recorder records state changes. Carry a known value into intervals it spans.
      for (let index = bucket + 1; index <= nextBucket; index++) {
        const boundary = start + index * interval;
        if (boundary === point.time) break;
        if (peak) simplified.push(peak);
        peak = {time: boundary, value: previous.value};
        bucket = index;
      }
    }
    if (point.value === null) {
      if (peak) simplified.push(peak);
      simplified.push(point);
      peak = null;
    } else if (!peak || nextBucket !== bucket) {
      if (peak) simplified.push(peak);
      peak = point;
    } else if (point.value > peak.value) {
      peak = point;
    }
    bucket = nextBucket;
    previous = point;
  }
  if (peak) {
    simplified.push(peak);
    if (previous.time === end && peak.time < end) simplified.push({time: end, value: peak.value});
  }
  return simplified;
}

function chartPath(points, start, end, verticalPosition, width = 200) {
  let path = "", open = false;
  for (const point of points) {
    if (point.value === null) { open = false; continue; }
    const x = (point.time - start) / Math.max(1, end - start) * width;
    const y = verticalPosition(point.value);
    path += `${open ? "L" : "M"}${x.toFixed(2)},${y.toFixed(2)}`;
    open = true;
  }
  return path;
}

class ServerUsage extends LitElement {
  static get properties() { return { hass: {}, config: {}, history: {}, loading: {}, error: {}, now: {}, temperatureRange: {state: true} }; }
  constructor() {
    super();
    this.history = null;
    this.loading = false;
    this.error = false;
    this.now = Date.now();
    this.temperatureRange = "1h";
    this._requestedTemperatureRange = null;
    this._request = 0;
    this._key = "";
    this._nextRefresh = 0;
  }
  setConfig(config) {
    this.config = normalizeConfig(config);
    this._key = "";
    this.refresh();
  }
  static getStubConfig() { return {}; }
  getCardSize() { return 7; }
  getGridOptions() { return { columns: 12, min_columns: 6, rows: "auto" }; }
  connectedCallback() {
    super.connectedCallback();
    this._timer = window.setInterval(() => { this.now = Date.now(); this.refresh(); }, 60000);
    this.refresh();
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    window.clearInterval(this._timer);
    this._request++;
    this._key = "";
    this.loading = false;
  }
  updated(changed) {
    super.updated(changed);
    if (changed.has("hass") || changed.has("config")) this.refresh();
  }
  selectTemperatureRange(range) {
    if (this.temperatureRange === range) return;
    this.temperatureRange = range;
    return this.refresh();
  }
  async refresh(force = false) {
    if (!this.isConnected || !this.hass || !this.config) return;
    const { entities, charts, disk_history, load_history, temperature_view } = this.config;
    const loadKeys = [...LOADS.map(({key}) => key), "disk"].filter((key) => entities[key]);
    const keys = [...loadKeys, ...temperatureKeys.filter((key) =>
      entities[key] && (charts[key] || (temperature_view === "chart" && this.hass.states?.[entities[key]])),
    )];
    const metrics = keys.map((key) => [key, entities[key], temperatureKeys.includes(key) ? temperature : percent]);
    const key = JSON.stringify([metrics.map(([metric, id]) => [metric, id]), disk_history, load_history]);
    const sourcesChanged = key !== this._key;
    const rangeChanged = this.temperatureRange !== this._requestedTemperatureRange;
    const temperaturesOnly = rangeChanged && !sourcesChanged &&
      loadKeys.every((metric) => this.history?.[metric]);
    if (sourcesChanged) {
      this._key = key;
      this._request++;
      this.history = null;
      this.error = false;
      this.loading = false;
      this._nextRefresh = 0;
    }
    if (!rangeChanged && (this.loading || (!force && Date.now() < this._nextRefresh))) return;
    this._requestedTemperatureRange = this.temperatureRange;
    const temperatureWindow = TEMPERATURE_RANGES[this.temperatureRange].duration;
    const existing = temperaturesOnly
      ? Object.fromEntries(Object.entries(this.history).filter(([metric]) => !temperatureKeys.includes(metric)))
      : {};
    if (rangeChanged && !sourcesChanged) this.history = existing;
    const request = ++this._request, end = Date.now();
    this.loading = true;
    this.error = false;
    if (!temperaturesOnly) this._nextRefresh = end + REFRESH_INTERVAL;
    const diskWindow = diskHistoryDays[disk_history] * HISTORY_WINDOW;
    const loadMinutes = loadHistoryMinutes[load_history];
    const groups = new Map();
    for (const metric of metrics) {
      const [key] = metric;
      const isTemperature = temperatureKeys.includes(key);
      if (temperaturesOnly && !isTemperature) continue;
      const window = isTemperature ? temperatureWindow : key === "disk" ? diskWindow : HISTORY_WINDOW;
      if (!groups.has(window)) groups.set(window, []);
      groups.get(window).push(metric);
    }
    const results = await Promise.allSettled(Array.from(groups, async ([window, group]) => {
      const start = end - window;
      const ids = [...new Set(group.map(([, id]) => id))];
      const path = `history/period/${encodeURIComponent(new Date(start).toISOString())}` +
        `?filter_entity_id=${encodeURIComponent(ids.join(","))}` +
        `&end_time=${encodeURIComponent(new Date(end).toISOString())}&significant_changes_only=0`;
      const response = await this.hass.callApi("GET", path);
      return Object.entries(parseHistory(response, group, start, end))
        .map(([metric, points]) => [metric, {
          points: loadMinutes && (metric === "cpu" || metric === "memory")
            ? peakHistory(points, start, end, loadMinutes) : points,
          start, end,
        }]);
    }));
    if (request !== this._request) return;
    this.history = {...existing, ...Object.fromEntries(results.flatMap((result) =>
      result.status === "fulfilled" ? result.value : []))};
    this.error = results.some((result) => result.status === "rejected");
    this.loading = false;
  }
  chart(key, label, t) {
    const { points = [], start, end } = this.history?.[key] || {};
    const period = temperatureKeys.includes(key) ? t(TEMPERATURE_RANGES[this.temperatureRange].label)
      : key === "disk" && this.config.disk_history !== "day" ? t("serverHistory_" + this.config.disk_history)
      : t("serverHistory");
    const aggregation = (key === "cpu" || key === "memory") && this.config.load_history !== "raw"
      ? " · " + t("serverLoad_" + this.config.load_history) : "";
    if (!points.some((point) => point.value !== null)) return null;
    const verticalPosition = temperatureKeys.includes(key)
      ? (value) => 44 - value / 100 * 42 : (value) => 46 - value / 100 * 46;
    return html`<svg class="chart-background" viewBox="0 0 200 46"
      preserveAspectRatio="none" role="img" aria-label="${label} · ${period}${aggregation}">
      <path d="${chartPath(points, start, end, verticalPosition)}" fill="none" stroke="var(--server-chart, #2bac97)"
        stroke-width="1.5" vector-effect="non-scaling-stroke"></path></svg>`;
  }
  loadExtremes(key, format) {
    let min = Infinity, max = -Infinity;
    for (const {value} of this.history?.[key]?.points ?? []) {
      if (!finite(value)) continue;
      min = Math.min(min, value);
      max = Math.max(max, value);
    }
    if (!finite(min)) return null;
    return html`<span class="load-extreme load-max">max ${format(max)}%</span>
      <span class="load-extreme load-min">min ${format(min)}%</span>`;
  }
  temperatureChart(temperatures, value, t) {
    let low = Infinity, high = -Infinity;
    for (const item of temperatures) {
      for (const {value: reading} of this.history?.[item.key]?.points || []) {
        if (reading === null) continue;
        low = Math.min(low, reading);
        high = Math.max(high, reading);
      }
      if (item.current !== null) {
        low = Math.min(low, item.current);
        high = Math.max(high, item.current);
      }
    }
    const hasReadings = Number.isFinite(low);
    if (hasReadings) {
      low = Math.floor((low - 1) / 5) * 5;
      high = Math.ceil((high + 1) / 5) * 5;
    }
    const y = (reading) => 79 - (reading - low) / (high - low) * 74;
    return html`<div class="rows temperature-chart">
      ${hasReadings ? html`<div class="temperature-plot">
        <div class="temperature-scale"><span>${value(high)}°</span><span>${value(low)}°</span></div>
        <svg viewBox="0 0 300 84" preserveAspectRatio="none" role="img"
          aria-label="${t("serverTemperatures")} · ${t(TEMPERATURE_RANGES[this.temperatureRange].label)}">
          <path class="temperature-grid" d="M0,5H300 M0,42H300 M0,79H300" vector-effect="non-scaling-stroke"></path>
          ${temperatures.map((item) => {
            const {points = [], start, end} = this.history?.[item.key] || {};
            return svg`<path d="${chartPath(points, start, end, y, 292)}" fill="none" stroke="${item.color}"
              stroke-width="1.5" vector-effect="non-scaling-stroke"></path>
              ${item.current === null ? null : svg`<path class="temperature-marker" d="M294,${y(item.current)}h6"
                stroke="${item.color}" vector-effect="non-scaling-stroke"></path>`}`;
          })}
        </svg>
      </div>` : null}
      <ul class="temperature-legend">${temperatures.map((item) => html`<li>
        <i style="background: ${item.color}" aria-hidden="true"></i><span>${item.label}</span>
        <strong>${value(item.current)} °C</strong></li>`)}</ul>
    </div>`;
  }
  render() {
    if (!this.config || !this.hass) return html``;
    const { entities: e, charts, temperature_view } = this.config, states = this.hass.states || {};
    const locale = resolveLanguage(this.hass.locale?.language || this.hass.language);
    const t = (key) => translate(key, locale);
    const value = (reading) => display(reading, locale);
    const mode = this.config.theme_mode || "auto";
    const dark = mode === "dark" || (mode === "auto" && this.hass.themes?.darkMode === true);
    const themeClass = `${dark ? "dark" : ""} ${mode === "auto" ? "" : `forced-${mode}`}`;
    const disk = percent(states[e.disk]), diskInfo = diskStatus(disk);
    const power = states[e.power_status];
    const supply = powerStatus(power);
    const powerUptime = !e.last_boot && e.power_status && power?.attributes?.device_class !== "problem";
    const bootTime = e.last_boot ? states[e.last_boot]?.state :
      powerUptime && power?.state === "on" ? power.last_changed ?? power.last_updated : undefined;
    const showPower = e.power_status && !powerUptime;
    const loads = LOADS.filter(({key}) => e[key]);
    const showHistory = Boolean(e.disk || loads.length || temperatureKeys.some((key) =>
      e[key] && (charts[key] || (temperature_view === "chart" && states[e[key]]))));
    const fan = fanReading(states[e.fan]);
    const fanSeconds = fan?.value > 0
      ? Math.min(3, Math.max(.45, fan.unit.toLowerCase() === "rpm" ? 600 / fan.value : 120 / fan.value))
      : 0;
    const supplyLabel = `${t("serverPower")}: ${t(supply.label)}`;
    const temperatures = [
      { label: "CPU", icon: "mdi:chip", key: "cpu_temperature" },
      { label: t("serverDisk"), icon: "mdi:harddisk", key: "disk_temperature" },
      { label: t("serverBoard"), icon: "mdi:developer-board", key: "pi_temperature" },
    ].map((item, index) => ({...item, color: TEMPERATURE_COLORS[index], current: temperature(states[e[item.key]])}))
      .filter((item) => e[item.key] && states[e[item.key]]);
    return html`<ha-card class="${themeClass}">
      <header><ha-icon icon="mdi:server-network-outline"></ha-icon><div><h2>${this.config.name?.trim() || this.config.title || t("serverTitle")}</h2>
        ${e.last_boot || powerUptime ? html`<span>${t("serverUptime")}: ${powerUptime && power?.state === "off"
          ? t("off") : uptime(bootTime, this.now, locale, t)}</span>` : null}</div>
        ${showPower || states[e.fan] ? html`<div class="header-status">
          ${showPower ? html`<ha-icon class="power-indicator ${supply.kind}" role="img"
            aria-label="${supplyLabel}" title="${supplyLabel}" icon="${supply.kind === "bad" ? "mdi:power-plug-off" : "mdi:power"}"></ha-icon>` : null}
          ${states[e.fan] ? html`<div class="fan-indicator" role="group" aria-label="${t("serverFan")}" title="${t("serverFan")}">
            <ha-icon icon="mdi:fan" aria-hidden="true" class="${fanSeconds ? "spinning" : ""}"
              style="--fan-period: ${fanSeconds}s"></ha-icon>
            <span>${value(fan?.value)} ${fan?.unit || ""}</span>
          </div>` : null}
        </div>` : null}
      </header>
      ${e.disk ? html`<div class="disk ${diskInfo.kind}" title="${e.disk}">
        ${this.chart("disk", t("serverDiskUsage"), t)}
        <ha-icon icon="mdi:database-outline"></ha-icon><div class="disk-label"><strong>${t("serverDiskUsage")}</strong><small>${t(diskInfo.label)}</small></div>
        <div class="disk-value">${value(disk)}<small> %</small></div>
        ${disk === null ? html`<div class="track" role="progressbar" aria-label="${t("serverDiskUsage")}" aria-valuetext="${t("serverNoData")}"></div>` :
          html`<div class="track" role="progressbar" aria-label="${t("serverDiskUsage")}" aria-valuemin="0" aria-valuemax="100"
            aria-valuenow="${disk}" aria-valuetext="${value(disk)}%"><div class="fill" style="width: ${disk}%"></div></div>`}
      </div>` : null}
      ${loads.length ? html`<h3><ha-icon icon="mdi:chart-bar"></ha-icon>${t("serverLoad")}</h3>
      <div class="loads">${loads.map((item) => html`
        <div class="load" title="${e[item.key]}">${this.chart(item.key, item.label, t)}
          <div class="load-title"><ha-icon icon="${item.icon}"></ha-icon><strong>${item.label}</strong></div>
          <div class="load-value">${value(percent(states[e[item.key]]))}<small> %</small></div>
          ${this.loadExtremes(item.key, value)}</div>`)}</div>` : null}
      ${showHistory ? html`<div class="history-note">${this.error ? html`<span class="error" role="alert">${t("serverHistoryError")}</span>` :
        html`<span>${t("serverHistory")}${loads.length && this.config.load_history !== "raw" ? html` · CPU/RAM: ${t("serverLoad_" + this.config.load_history)}` : ""}${e.disk && this.config.disk_history !== "day" ? html` · ${t("serverDisk")} — ${t("serverHistory_" + this.config.disk_history)}` : ""}</span>`}
        <button @click="${() => this.refresh(true)}" ?disabled="${this.loading}" aria-label="${t("serverRefresh")}" title="${t("serverRefresh")}"><ha-icon icon="mdi:refresh"></ha-icon></button></div>` : null}
      ${temperatures.length ? html`<h3><ha-icon icon="mdi:thermometer"></ha-icon>${t("serverTemperatures")}
        ${temperature_view === "chart" || temperatures.some(({key}) => charts[key])
          ? html`<span class="temperature-ranges" role="group" aria-label="${t("serverTemperatureRange")}">
            ${Object.entries(TEMPERATURE_RANGES).map(([range, {label}]) => html`<button type="button"
              aria-pressed="${range === this.temperatureRange}" aria-label="${t(label)}"
              @click="${() => this.selectTemperatureRange(range)}">${range}</button>`)}
          </span>` : null}</h3>
        ${temperature_view === "chart" ? this.temperatureChart(temperatures, value, t) :
          html`<div class="rows">${temperatures.map((item) => html`<div class="row" title="${e[item.key]}">
            ${charts[item.key] ? this.chart(item.key, item.label, t) : null}
            <ha-icon icon="${item.icon}"></ha-icon><span>${item.label}</span>
            <strong>${value(item.current)} <small>°C</small></strong></div>`)}</div>`}
      ` : null}
    </ha-card>`;
  }
  static get styles() {
    return css`
      :host { display: block; } * { box-sizing: border-box; }
      ha-card { --server-chart: #2bac97; --server-disk-temperature: #b35c16; --server-board-temperature: #6752bb;
        display: block; padding: 14px; color: var(--primary-text-color, #222329);
        background: var(--ha-card-background, var(--card-background-color, #fcf5ef)); line-height: 1.2; }
      ha-card.forced-light { color-scheme: light; --primary-text-color: #222329; --secondary-text-color: #606668;
        --ha-card-background: #fcf5ef; --card-background-color: #fcf5ef; --divider-color: #e0dfdd; --error-color: #a32129; }
      ha-card.forced-dark { color-scheme: dark; --primary-text-color: #e9f1ef; --secondary-text-color: #b7c8c4;
        --ha-card-background: #1c2926; --card-background-color: #1c2926; --divider-color: #465a54; --error-color: #ff9a9f; }
      ha-card.dark { --server-chart: #54d1b4; --server-icon: #65cfb6; --server-panel: #263733;
        --server-disk-temperature: #f3ac64; --server-board-temperature: #c1a8ff;
        --server-disk-bg: #59401a; --server-disk-text: #ffd18a; --server-track: #765426; --server-disk-fill: #f2a22c; }
      header { display: flex; gap: 12px; align-items: flex-start; margin: 0 8px 14px; }
      header ha-icon { --mdc-icon-size: 30px; } h2 { font-size: 26px; line-height: 1.1; margin: 0; }
      header > div { min-width: 0; overflow-wrap: anywhere; }
      .header-status { margin-left: auto; display: flex; align-items: flex-start; gap: 8px; flex: none; }
      header .power-indicator { --mdc-icon-size: 19px; color: var(--secondary-text-color, #606668); opacity: .7; }
      header .power-indicator.bad { color: var(--error-color, #b72332); opacity: 1; }
      header span, .history-note { color: var(--secondary-text-color, #606668); font-size: 12px; }
      ha-icon { color: var(--server-icon, #288d81); --mdc-icon-size: 22px; flex-shrink: 0; }
      .disk { border-radius: 12px; padding: 14px; display: grid; align-items: center; grid-template-columns: 32px minmax(0, 1fr) auto; gap: 5px 10px;
        background: var(--server-disk-bg, #ffebca); color: var(--server-disk-text, #9b5500); }
      .disk > ha-icon { --mdc-icon-size: 28px; color: inherit; }.disk-label strong, .disk-label small { display: block; }
      .disk-label { overflow-wrap: anywhere; }
      .disk-label strong { color: var(--primary-text-color, #222329); font-size: 16px; }
      .disk-label small { font-size: 11px; }.disk-value { color: var(--primary-text-color, #222329); font-size: 31px; font-weight: 700; }
      .disk-value small { font-size: 17px; }.track { grid-column: 1 / -1; height: 9px; border-radius: 8px; background: var(--server-track, #ffdaa1); overflow: hidden; margin-top: 6px; }
      .fill { height: 100%; background: var(--server-disk-fill, #ed9000); border-radius: inherit; }
      .disk.good { --server-disk-bg: #e7f5ef; --server-disk-text: #11683e; --server-track: #c9e8d8; --server-disk-fill: #288d81; }
      .disk.bad { --server-disk-bg: #ffedef; --server-disk-text: #ae2130; --server-track: #f9cbd0; --server-disk-fill: #c63242; }
      .disk.unknown { --server-disk-bg: #edf2f0; --server-disk-text: #536e69; --server-track: #d7e0dc; }
      .dark .disk.good { --server-disk-bg: #234b36; --server-disk-text: #a4e9bc; --server-track: #39684f; --server-disk-fill: #54d1b4; }
      .dark .disk.bad { --server-disk-bg: #5a292f; --server-disk-text: #ffadb4; --server-track: #7b3b44; --server-disk-fill: #ff808d; }
      .dark .disk.unknown { --server-disk-bg: #34443f; --server-disk-text: #c4d2cd; --server-track: #465a54; }
      h3 { display: flex; align-items: center; gap: 9px; font-size: 17px; margin: 16px 4px 8px; }
      .load:only-child { grid-column: 1 / -1; }
      .loads { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
      .load, .rows { min-width: 0; border: 1px solid var(--divider-color, #e0dfdd); border-radius: 9px; background: var(--server-panel, var(--card-background-color, #fff)); }
      .load { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: baseline;
        column-gap: 4px; padding: 8px 9px; }
      .load-title { grid-area: 1 / 1; display: flex; align-items: center; gap: 9px; font-size: 14px; }
      .load-value { grid-area: 2 / 1; font-size: 27px; font-weight: 700; }.load-value small { font-size: 15px; }
      .load-extreme { justify-self: end; align-self: center; color: var(--secondary-text-color, #606668);
        font-size: 10px; white-space: nowrap; font-variant-numeric: tabular-nums; }
      .load-max { grid-area: 1 / 2; }.load-min { grid-area: 2 / 2; align-self: end; }
      .disk, .row, .load { position: relative; isolation: isolate; overflow: hidden; }
      .chart-background { position: absolute; inset: 0; width: 100%; height: 100%; z-index: -1;
        opacity: .38; pointer-events: none; }
      .history-note { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 28px; line-height: 1.4; }
      .history-note button { border: 0; border-radius: 6px; background: transparent; padding: 4px; cursor: pointer; }
      .history-note button:disabled { opacity: .5; cursor: not-allowed; }.history-note button:focus-visible { outline: 2px solid var(--server-icon, #288d81); }
      .history-note ha-icon { --mdc-icon-size: 17px; }.error { color: var(--error-color, #a32129); overflow-wrap: anywhere; }
      .rows { padding: 0 8px; }.row { display: grid; grid-template-columns: 25px minmax(0, 1fr) auto; gap: 9px; align-items: center;
        padding: 8px 5px; border-bottom: 1px solid var(--divider-color, #e0dfdd); font-size: 13px; }
      .row span { overflow-wrap: anywhere; }
      .row:last-child { border-bottom: 0; }.row strong { text-align: right; overflow-wrap: anywhere; font-size: 16px; }
      .row small { font-size: 12px; font-weight: 400; }
      .fan-indicator { display: grid; justify-items: center; gap: 2px; min-width: 24px; }
      .fan-indicator ha-icon { display: block; --mdc-icon-size: 19px; width: 19px; height: 19px; }
      .fan-indicator span { font-size: 10px; white-space: nowrap; font-variant-numeric: tabular-nums; }
      .fan-indicator .spinning { animation: fan-spin var(--fan-period) linear infinite; }
      @keyframes fan-spin { to { transform: rotate(1turn); } }
      @media (prefers-reduced-motion: reduce) { .fan-indicator .spinning { animation: none; } }
      .temperature-ranges { margin-inline-start: auto; display: inline-flex; gap: 2px; padding: 2px;
        border: 1px solid var(--divider-color, #e0dfdd); border-radius: 8px; }
      .temperature-ranges button { border: 0; border-radius: 5px; background: transparent; padding: 4px 8px;
        color: var(--secondary-text-color, #606668); font: inherit; font-size: 11px; cursor: pointer; }
      .temperature-ranges button[aria-pressed="true"] { background: var(--server-chart-active, #e7f5ef);
        color: var(--server-chart-active-text, #155d51); }
      .dark .temperature-ranges { --server-chart-active: #234b36; --server-chart-active-text: #a4e9bc; }
      .temperature-ranges button:focus-visible { outline: 2px solid var(--server-icon, #288d81); }
      .temperature-chart { padding: 8px 10px; }
      .temperature-plot { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 6px; align-items: stretch; }
      .temperature-plot svg { width: 100%; height: 84px; overflow: visible; }
      .temperature-scale { display: flex; flex-direction: column; justify-content: space-between;
        color: var(--secondary-text-color, #606668); font-size: 11px; }
      .temperature-grid { stroke: var(--divider-color, #e0dfdd); fill: none; }
      .temperature-marker { stroke-width: 4; stroke-linecap: round; }
      .temperature-legend { display: flex; flex-wrap: wrap; gap: 5px 12px; margin: 6px 0 0; padding: 0; }
      .temperature-legend li { display: inline-flex; gap: 4px; align-items: center; font-size: 11px; }
      .temperature-legend i { width: 7px; height: 7px; border-radius: 50%; }
    `;
  }
}

if (!customElements.get("server-usage")) {
  customElements.define("server-usage", ServerUsage);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "server-usage", name: "Server usage", description: "Server load, temperatures and hardware status." });
}
