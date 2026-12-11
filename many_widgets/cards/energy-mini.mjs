import { LitElement, html, css } from "lit";
import { guard } from "lit/directives/guard.js";
import { chartExtremes, chartPath, parseHistory } from "./shared/history.mjs";
import { resolveLanguage, translate } from "../web/locale.mjs";

const VERSION = "1.1.3";
const REFRESH_INTERVAL = 300000;
const POWER_WINDOW = 24 * 60 * 60 * 1000;
const PHASE_KEYS = ["voltage", "current", "power_factor"];
const DEFAULT_ENTITIES = {
  voltage: "sensor.line_voltage",
  current: "sensor.line_current",
  power: "sensor.home_power",
  energy: "sensor.home_energy",
};
const object = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

function normalizeConfig(config) {
  if (!object(config)) throw new Error("Podaj konfigurację karty energy-mini.");
  if (config.title !== undefined && typeof config.title !== "string") throw new Error("title musi być tekstem.");
  if (config.theme_mode !== undefined && !["auto", "light", "dark"].includes(config.theme_mode)) {
    throw new Error("theme_mode musi mieć wartość auto, light lub dark.");
  }
  if (config.optimized !== undefined && typeof config.optimized !== "boolean") {
    throw new Error("optimized musi być wartością logiczną.");
  }
  if (config.entities !== undefined && !object(config.entities)) throw new Error("entities musi być obiektem.");
  const overrides = config.entities || {};
  if (Object.keys(overrides).some((key) => !Object.hasOwn(DEFAULT_ENTITIES, key))) throw new Error("Nieznany klucz w entities.");
  const entities = { ...DEFAULT_ENTITIES, ...overrides };
  for (const [key, id] of Object.entries(entities)) {
    if (typeof id !== "string" || !/^sensor\.[a-z0-9_]+$/.test(id)) throw new Error(`Nieprawidłowa encja entities.${key}.`);
  }
  if (config.phases !== undefined) {
    if (!Array.isArray(config.phases) || config.phases.length !== 3 ||
        config.phases.some((phase) => !object(phase) ||
          Object.keys(phase).some((key) => !PHASE_KEYS.includes(key)) ||
          Object.values(phase).some((id) => typeof id !== "string" || !/^sensor\.[a-z0-9_]+$/.test(id)))) {
      throw new Error("phases musi zawierać trzy obiekty faz L1, L2 i L3 z encjami sensor.");
    }
  }
  if ((config.price_per_kwh === undefined) !== (config.currency === undefined)) {
    throw new Error("price_per_kwh i currency należy podać razem.");
  }
  if (config.price_per_kwh !== undefined &&
      (typeof config.price_per_kwh !== "number" || !Number.isFinite(config.price_per_kwh) || config.price_per_kwh < 0)) {
    throw new Error("price_per_kwh musi być nieujemną liczbą.");
  }
  if (config.currency !== undefined && (typeof config.currency !== "string" || !config.currency.trim())) {
    throw new Error("currency musi być niepustym tekstem.");
  }
  return { ...config, entities };
}

function reading(state, target) {
  if (!state || typeof state.state !== "string" || !state.state.trim()) return null;
  const value = Number(state.state);
  if (!Number.isFinite(value)) return null;
  const factors = {
    V: { V: 1 }, A: { A: 1, mA: 0.001 },
    W: { W: 1, kW: 1000 },
    kWh: { Wh: 0.001, kWh: 1, MWh: 1000 },
    factor: { "": 1, "%": 0.01 },
  };
  const unit = target === "factor" ? state.attributes?.unit_of_measurement ?? "" : state.attributes?.unit_of_measurement;
  const factor = factors[target]?.[unit];
  return typeof factor === "number" ? value * factor : null;
}

function phaseFactor(state) {
  const value = reading(state, "factor");
  return value !== null && value >= 0 && value <= 1 ? value : null;
}

function format(value, digits) {
  return Number.isFinite(value) ? value.toLocaleString("pl-PL", { minimumFractionDigits: digits, maximumFractionDigits: digits }) : "—";
}

function factorStatus(value) {
  if (value === null) return { kind: "missing", label: "Brak danych" };
  if (value >= 0.95) return { kind: "good", label: "W normie" };
  if (value >= 0.9) return { kind: "warning", label: "Uwaga" };
  return { kind: "bad", label: "Niski cos φ" };
}

function displayedZero(value, digits) {
  return Number.isFinite(value) && format(Math.abs(value), digits) === format(0, digits);
}

function powerDisplay(value) {
  return value !== null && Math.abs(value) >= 1000
    ? { value: format(value / 1000, 2), unit: "kW" }
    : { value: format(value, 0), unit: "W" };
}

function simplifyPowerHistory(points, {min,max}, tolerance) {
  const result = [];
  let anchor, previous;
  let keepMin = true, keepMax = true;
  for (const point of points) {
    if (point.value === null) {
      // Retain the last reading before a gap so the line ends at the original time.
      if (previous && previous !== anchor) result.push(previous);
      if (result.at(-1)?.value !== null) result.push(point);
      anchor = previous = undefined;
      continue;
    }
    const isMin = keepMin && point.value === min;
    const isMax = keepMax && point.value === max;
    if (!anchor || isMin || isMax || Math.abs(point.value - anchor.value) > tolerance) {
      // Keep the reading before a significant change so the line does not ramp through a plateau.
      if (previous && previous !== anchor) result.push(previous);
      result.push(point);
      anchor = point;
      if (isMin) keepMin = false;
      if (isMax) keepMax = false;
    }
    previous = point;
  }
  if (previous && previous !== anchor) result.push(previous);
  return result;
}

function dayRange(now, timeZone) {
  if (typeof timeZone !== "string" || !timeZone) throw new Error("Brak strefy czasowej Home Assistant.");
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  });
  const parts = (time) => Object.fromEntries(formatter.formatToParts(new Date(time))
    .filter((part) => part.type !== "literal").map((part) => [part.type, Number(part.value)]));
  const local = parts(now);
  const target = Date.UTC(local.year, local.month - 1, local.day);
  let start = target;
  for (let attempt = 0; attempt < 8; attempt++) {
    const p = parts(start);
    const actual = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    if (actual === target) return { start };
    start += target - actual;
  }
  throw new Error("Nie można wyznaczyć początku dnia w strefie Home Assistant.");
}

function dailyChange(response, id, start) {
  if (!object(response)) throw new Error("Nieprawidłowa odpowiedź statystyk HA.");
  const rows = response[id];
  if (rows === undefined || (Array.isArray(rows) && rows.length === 0)) return null;
  if (!Array.isArray(rows) || rows.length !== 1 || !object(rows[0])) {
    throw new Error("Nieprawidłowe dzienne statystyki licznika.");
  }
  const time = typeof rows[0].start === "number" ? rows[0].start : Date.parse(rows[0].start);
  if (!Number.isFinite(time) || time !== start) throw new Error("Statystyki licznika dotyczą innego dnia.");
  if (rows[0].change === null || rows[0].change === undefined) return null;
  if (typeof rows[0].change !== "number" || !Number.isFinite(rows[0].change) || rows[0].change < 0) {
    throw new Error("Nieprawidłowy dzienny przyrost licznika.");
  }
  return rows[0].change;
}

class EnergyMini extends LitElement {
  static get properties() { return { hass: {}, config: {}, today: {}, dailyError: {}, dailyLoading: {}, powerHistory: {} }; }
  constructor() {
    super();
    this.today = null;
    this.dailyError = "";
    this.dailyLoading = false;
    this._dailyKey = "";
    this._request = 0;
    this._nextRefresh = 0;
    this._nextPowerRefresh = 0;
  }
  setConfig(config) { this.config = normalizeConfig(config); this.refresh(); }
  static getStubConfig() { return {}; }
  getCardSize() { return 3; }
  getGridOptions() { return { columns: 12, min_columns: 6, rows: "auto" }; }
  connectedCallback() {
    super.connectedCallback();
    this._timer = window.setInterval(() => this.refresh(), 60000);
    this.refresh();
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    window.clearInterval(this._timer);
    this._request++;
    this._dailyKey = "";
    this._powerRequest = null;
    this._powerEntity = null;
    this.dailyLoading = false;
  }
  updated(changed) {
    super.updated(changed);
    if (changed.has("hass") || changed.has("config")) this.refresh();
  }
  refresh() {
    if (!this.isConnected || !this.hass || !this.config) return;
    void this.refreshPowerHistory();
    void this.refreshDaily();
  }
  async refreshPowerHistory() {
    const id = this.config.entities.power;
    if (this._powerEntity !== id) {
      this._powerEntity = id;
      this._powerRequest = null;
      this._nextPowerRefresh = 0;
      this.powerHistory = null;
    }
    const end = Date.now();
    if (this._powerRequest || end < this._nextPowerRefresh || typeof this.hass.callApi !== "function") return;
    const start = end - POWER_WINDOW;
    const params = new URLSearchParams({
      filter_entity_id: id, end_time: new Date(end).toISOString(), significant_changes_only: "0",
    });
    const request = Symbol();
    this._powerRequest = request;
    this._nextPowerRefresh = end + REFRESH_INTERVAL;
    try {
      const response = await this.hass.callApi("GET", `history/period/${encodeURIComponent(new Date(start).toISOString())}?${params}`);
      const points = parseHistory(response, [["power", id, (state) => reading(state, "W")]], start, end).power;
      if (request === this._powerRequest) this.powerHistory = { points, start, end };
    } catch {
      if (request === this._powerRequest) this.powerHistory = null;
    } finally {
      if (request === this._powerRequest) this._powerRequest = null;
    }
  }
  async refreshDaily() {
    const id = this.config.entities.energy, zone = this.hass.config?.time_zone;
    let start;
    try { start = dayRange(Date.now(), zone).start; }
    catch (error) {
      this._request++;
      this._dailyKey = "";
      this.today = null;
      this.dailyLoading = false;
      this.dailyError = `Nie można pobrać dziennego zużycia: ${error.message || String(error)}`;
      return;
    }
    const unit = this.hass.states?.[id]?.attributes?.unit_of_measurement;
    const key = JSON.stringify([id, zone, start, unit]);
    if (key !== this._dailyKey) {
      this._dailyKey = key;
      this._request++;
      this._nextRefresh = 0;
      this.today = null;
      this.dailyError = "";
      this.dailyLoading = false;
    }
    if (this.dailyLoading || Date.now() < this._nextRefresh) return;
    if (!["Wh", "kWh", "MWh"].includes(unit)) {
      this.today = null;
      this.dailyError = "Dzienne zużycie: brak encji licznika lub nieobsługiwana jednostka energii.";
      this._nextRefresh = Date.now() + REFRESH_INTERVAL;
      return;
    }
    const request = ++this._request;
    const now = Date.now();
    this.dailyLoading = true;
    this.dailyError = "";
    this._nextRefresh = now + REFRESH_INTERVAL;
    try {
      const response = await this.hass.callWS({
        type: "recorder/statistics_during_period",
        start_time: new Date(start).toISOString(),
        end_time: new Date(now).toISOString(),
        statistic_ids: [id], period: "day", types: ["change"], units: { energy: "kWh" },
      });
      const value = dailyChange(response, id, start);
      if (request === this._request) this.today = value;
    } catch (error) {
      if (request === this._request) {
        this.today = null;
        this.dailyError = `Nie udało się pobrać dziennego zużycia: ${error.message || String(error)}`;
      }
    } finally {
      if (request === this._request) this.dailyLoading = false;
    }
  }
  renderPowerHistory(locale) {
    if (!this.powerHistory) return null;
    const {points,start,end} = this.powerHistory;
    const bounds = chartExtremes(points);
    if (!bounds) return null;
    const low = Math.min(0,bounds.min);
    const high = Math.max(0,bounds.max);
    const span = high - low;
    const visible = this.config.optimized ? simplifyPowerHistory(points,bounds,span / 50) : points;
    const maxPower = powerDisplay(bounds.max);
    const minPower = powerDisplay(bounds.min);
    return html`<svg class="power-history" viewBox="0 0 200 46" preserveAspectRatio="none" role="img"
      aria-label="${translate("powerSensor",locale)} · ${translate("stabilityDay",locale)}">
      <path d="${chartPath(visible,start,end,(value) => 44 - (value - low) / (span || 1) * 42)}"
        fill="none" stroke="currentColor" stroke-width="1.5" vector-effect="non-scaling-stroke"></path>
    </svg>
    <span class="power-extreme power-max">max ${maxPower.value} ${maxPower.unit}</span>
    <span class="power-extreme power-min">min ${minPower.value} ${minPower.unit}</span>`;
  }
  render() {
    if (!this.config || !this.hass) return html``;
    const e = this.config.entities;
    const mode = this.config.theme_mode || "auto";
    const dark = mode === "dark" || (mode === "auto" && this.hass.themes?.darkMode === true);
    const themeClass = `${dark ? "dark" : ""} ${mode === "auto" ? "" : `forced-${mode}`}`;
    const states = this.hass.states || {};
    const powerWatts = reading(states[e.power], "W");
    const power = powerDisplay(powerWatts);
    const locale = resolveLanguage(this.hass.locale?.language || this.hass.language);
    const metrics = [
      { key: "voltage", label: "Napięcie", icon: "mdi:sine-wave", unit: "V", digits: 1 },
      { key: "current", label: "Prąd", icon: "mdi:current-ac", unit: "A", digits: 2 },
      ...(this.config.phases ? [{ key: "power_factor", label: "cos φ", icon: "mdi:cosine-wave", unit: "", digits: 2 }] : []),
    ];
    const currency = this.config.currency?.trim();
    const cost = this.today === null || this.config.price_per_kwh === undefined ? null : this.today * this.config.price_per_kwh;
    const hourlyCost = powerWatts === null || powerWatts < 0 || this.config.price_per_kwh === undefined
      ? null : powerWatts / 1000 * this.config.price_per_kwh;
    return html`<ha-card class="${themeClass}">
      <header><ha-icon icon="mdi:lightning-bolt-outline"></ha-icon><strong>${this.config.title || "Miernik energii"}</strong></header>
      <div class="hero" title="${e.power}">
        ${guard([this.powerHistory,this.config.optimized,locale],() => this.renderPowerHistory(locale))}
        <span class="power-label">Moc chwilowa</span><div class="power-reading"><strong>${power.value}</strong> ${power.unit}</div>
        ${currency ? html`<small class="power-cost">Przy tej mocy przez 1 h: ok. ${format(hourlyCost, 2)} ${currency}</small>` : ""}</div>
      <div class="metrics">
        ${this.config.phases ? html`<div class="phase-head"><span></span>${["L1", "L2", "L3"].map((phase) => html`<span>${phase}</span>`)}</div>` : ""}
        ${metrics.map((item) => this.config.phases
          ? html`<div class="phase-row"><span class="phase-label">${item.label}<small>${item.unit}</small></span>
            ${this.config.phases.map((phase) => {
              const id = phase[item.key];
              const value = item.key === "power_factor" ? phaseFactor(states[id]) : reading(states[id], item.unit);
              if (item.key === "power_factor") {
                const status = factorStatus(value);
                return html`<strong class="factor ${status.kind}" title="${id || "Brak skonfigurowanej encji"}"
                  aria-label="cos φ: ${format(value, item.digits)} — ${status.label}">${format(value, item.digits)}<small>${status.label}</small></strong>`;
              }
              return html`<strong class="${item.key === "current" && displayedZero(value, item.digits) ? "zero" : ""}"
                title="${id || "Brak skonfigurowanej encji"}">${format(value, item.digits)}</strong>`;
            })}</div>`
          : (() => {
            const value = reading(states[e[item.key]], item.unit);
            return html`<div class="metric" title="${e[item.key]}"><ha-icon icon="${item.icon}"></ha-icon><span>${item.label}</span>
              <strong class="${item.key === "current" && displayedZero(value, item.digits) ? "zero" : ""}">${format(value, item.digits)} <small>${item.unit}</small></strong></div>`;
          })())}
        <div class="metric energy" title="${e.energy}"><ha-icon icon="mdi:counter"></ha-icon><span>Licznik energii</span>
          <strong>${format(reading(states[e.energy], "kWh"), 2)} <small>kWh</small></strong></div>
        <div class="today">Dzisiaj: ${format(this.today, 2)} kWh${currency ? html` · ok. ${format(cost, 2)} ${currency}` : ""}
          ${this.dailyLoading ? html`<span> · aktualizacja…</span>` : !this.dailyError && this.today === null
            ? html`<span> · brak statystyk</span>` : ""}</div>
        ${this.dailyError ? html`<div class="error" role="alert">${this.dailyError}</div>` : ""}
      </div>
    </ha-card>`;
  }
  static get styles() {
    return css`
      :host { display: block; } * { box-sizing: border-box; }
      ha-card { display: block; padding: 18px; color: var(--primary-text-color, #172e2e);
        background: var(--ha-card-background, var(--card-background-color, white)); line-height: 1.2; }
      ha-card.forced-light { color-scheme: light; --primary-text-color: #172e2e; --secondary-text-color: #536e69;
        --ha-card-background: white; --card-background-color: white; --divider-color: #dce8e4; }
      ha-card.forced-dark { color-scheme: dark; --primary-text-color: #e4efec; --secondary-text-color: #b1c6c0;
        --ha-card-background: #1c2926; --card-background-color: #1c2926; --divider-color: #465a54; }
      header { display: flex; align-items: center; gap: 8px; margin-bottom: 14px; font-size: 15px; }
      ha-icon { color: #007c63; --mdc-icon-size: 20px; flex-shrink: 0; }
      .hero { position: relative; isolation: isolate; overflow: hidden; display: grid;
        grid-template-columns: minmax(0, 1fr) auto; align-items: baseline; column-gap: 4px;
        border-radius: 10px; padding: 14px; color: #00765c; background: #e6f5ec; }
      .power-history { position: absolute; inset: 0; width: 100%; height: 100%; z-index: -1;
        opacity: .30; pointer-events: none; }
      .power-label { grid-area: 1 / 1; font-size: 12px; }
      .power-reading { grid-area: 2 / 1; font-size: 19px; }.power-reading strong { font-size: 34px; }
      .power-cost { grid-column: 1 / -1; }
      .power-extreme { justify-self: end; white-space: nowrap; font-size: 10px; font-variant-numeric: tabular-nums; }
      .power-max { grid-area: 1 / 2; }.power-min { grid-area: 2 / 2; align-self: end; }
      .metrics { margin-top: 12px; }
      .metric { display: grid; grid-template-columns: 22px minmax(0, 1fr) auto; gap: 8px; align-items: center;
        padding: 10px 0; border-bottom: 1px solid var(--divider-color, #dce8e4); font-size: 13px; }
      .metric:last-child { border-bottom: 0; padding-bottom: 0; }
      .metric span { color: var(--secondary-text-color, #536e69); }.metric strong { text-align: right; overflow-wrap: anywhere; }
      .metric small { font-size: 11px; font-weight: 400; }
      .phase-head, .phase-row { display: grid; grid-template-columns: minmax(52px, 1fr) repeat(3, minmax(0, 1fr)); gap: 3px; align-items: center; }
      .phase-head { color: var(--secondary-text-color, #536e69); text-align: center; font-size: 11px; }
      .phase-row { padding: 8px 0; border-bottom: 1px solid var(--divider-color, #dce8e4); font-size: 13px; }
      .phase-row strong { text-align: center; overflow-wrap: anywhere; min-width: 0; }
      .zero { color: var(--secondary-text-color, #71827e); }
      .factor { display: block; padding: 5px 2px; border-radius: 6px; line-height: 1.15; }
      .factor small { display: block; font-size: 10px; font-weight: 400; }
      .good { color: #11683e; background: #e8f5eb; }.warning { color: #854b00; background: #fff2d9; }
      .bad { color: #ae2130; background: #ffedef; }.missing { color: #536e69; background: #edf2f0; }
      .dark .good { color: #a4e9bc; background: #234b36; }
      .dark .warning { color: #ffd18a; background: #59401a; }
      .dark .bad { color: #ffadb4; background: #5a292f; }
      .dark .missing { color: #c4d2cd; background: #34443f; }
      .phase-label { color: var(--secondary-text-color, #536e69); overflow-wrap: anywhere; }
      .phase-label small { display: block; font-size: 10px; }
      .energy { border-bottom: 0; padding-bottom: 4px; }
      .today { margin-left: 30px; color: var(--secondary-text-color, #536e69); font-size: 11px; line-height: 1.4; overflow-wrap: anywhere; }
      .error { margin: 6px 0 0 30px; color: var(--error-color, #b22130); font-size: 11px; line-height: 1.4; overflow-wrap: anywhere; }
      .dark .hero { color: #91e8c9; background: #204b3c; }.dark ha-icon { color: #50d8af; }
      .forced-dark .error { color: #ff9a9f; }
    `;
  }
}

if (!customElements.get("energy-mini")) customElements.define("energy-mini", EnergyMini);
window.customCards = window.customCards || [];
if (!window.customCards.some(card=>card.type==="energy-mini")) window.customCards.push({ type: "energy-mini", name: "Miernik energii mini", description: "Bieżące parametry i licznik energii." });
console.info(`%cEnergyMini v${VERSION} loaded`, "color: #007c63; font-weight: bold;");
