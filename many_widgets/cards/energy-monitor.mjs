import { LitElement, html, css, svg } from "lit";

const VERSION = "1.0.9";
const REFRESH_INTERVAL = 300000;
const PREFIX = "sensor.meter_";
const PHASE_KEYS = ["voltage", "current", "power_factor", "power_active", "power_reactive",
  "power_apparent", "total_forward_active_energy", "total_forward_reactive_energy"];
const MUTED_ZERO_KEYS = new Set(["current", "power_active", "power_reactive", "power_apparent"]);
const DEFAULT_ENTITIES = {
  power: "sensor.home_power",
  energy: "sensor.home_energy",
  temperature: "sensor.meter_temperature",
  total_energy: `${PREFIX}total_forward_active_energy`,
  phases: [1, 2, 3].map((phase) => Object.fromEntries(PHASE_KEYS.map((key) =>
    [key, `${PREFIX}${key}_phase_${phase}`]))),
};
const SERIES = [
  { label: "Suma faz", color: "var(--energy-line-total, #007c63)", dash: "" },
  { label: "L1", color: "var(--energy-line-l1, #1755bd)", dash: "" },
  { label: "L2", color: "var(--energy-line-l2, #ae5700)", dash: "5 3" },
  { label: "L3", color: "var(--energy-line-l3, #ca2980)", dash: "2 3" },
];
const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const number = (value) => typeof value === "number" && Number.isFinite(value);

function normalizeConfig(config) {
  if (!isObject(config)) throw new Error("Podaj konfigurację karty energy-monitor.");
  if (config.title !== undefined && typeof config.title !== "string") throw new Error("title musi być tekstem.");
  if (config.theme_mode !== undefined && !["auto", "light", "dark"].includes(config.theme_mode)) {
    throw new Error("theme_mode musi mieć wartość auto, light lub dark.");
  }
  if (config.entities !== undefined && !isObject(config.entities)) throw new Error("entities musi być obiektem.");
  const overrides = config.entities || {};
  const allowed = Object.keys(DEFAULT_ENTITIES);
  if (Object.keys(overrides).some((key) => !allowed.includes(key))) throw new Error("Nieznany klucz w entities.");
  if (overrides.phases !== undefined && (!Array.isArray(overrides.phases) || overrides.phases.length !== 3 ||
      overrides.phases.some((phase) => !isObject(phase) || Object.keys(phase).some((key) => !PHASE_KEYS.includes(key))))) {
    throw new Error("entities.phases musi zawierać trzy obiekty faz L1, L2 i L3.");
  }
  const entities = { ...DEFAULT_ENTITIES, ...overrides, phases: DEFAULT_ENTITIES.phases.map((phase, index) =>
    ({ ...phase, ...(overrides.phases?.[index] || {}) })) };
  for (const id of [entities.power, entities.energy, entities.temperature, entities.total_energy,
    ...entities.phases.flatMap((phase) => Object.values(phase))]) {
    if (typeof id !== "string" || !/^sensor\.[a-z0-9_]+$/.test(id)) throw new Error(`Nieprawidłowa encja sensora: ${id}`);
  }
  return { ...config, entities };
}

function convert(value, unit, target) {
  if (!number(value)) return null;
  const factors = {
    kW: { W: 0.001, kW: 1 },
    kvar: { var: 0.001, kvar: 1 },
    kVA: { VA: 0.001, kVA: 1 },
    kWh: { Wh: 0.001, kWh: 1, MWh: 1000 },
    kvarh: { varh: 0.001, kvarh: 1 },
    V: { V: 1 }, A: { A: 1 }, "°C": { "°C": 1 }, "": { "": 1, "%": 0.01 },
  };
  const factor = factors[target]?.[unit ?? ""];
  return number(factor) ? value * factor : null;
}

function reading(state, target) {
  if (!state || typeof state.state !== "string" || !state.state.trim()) return null;
  return convert(Number(state.state), state.attributes?.unit_of_measurement, target);
}

function format(value, digits = 2) {
  return number(value) ? value.toLocaleString("pl-PL", { minimumFractionDigits: digits, maximumFractionDigits: digits }) : "—";
}

function displayPower(value) {
  if (!number(value)) return { value: "—", unit: "kW" };
  if (Math.abs(value) < 1) {
    return { value: format(value * 1000, 0), unit: "W" };
  }
  return { value: format(value), unit: "kW" };
}

function displayedZero(value, digits = 2) {
  return number(value) && format(Math.abs(value), digits) === format(0, digits);
}

function powerFactor(value) {
  if (!number(value) || value < 0 || value > 1) return { kind: "missing", label: "Brak danych" };
  if (value >= 0.95) return { kind: "good", label: "W normie" };
  if (value >= 0.9) return { kind: "warning", label: "Uwaga" };
  return { kind: "bad", label: "Niski cos φ" };
}

function parts(time, timeZone) {
  return Object.fromEntries(new Intl.DateTimeFormat("en-GB", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(time)).filter((part) => part.type !== "literal").map((part) => [part.type, Number(part.value)]));
}

function midnight(year, month, day, timeZone) {
  const target = Date.UTC(year, month, day);
  let time = target;
  for (let i = 0; i < 8; i++) {
    const p = parts(time, timeZone);
    const actual = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    if (actual === target) return time;
    time += target - actual;
  }
  throw new Error("Nie można wyznaczyć początku okresu w strefie czasowej HA.");
}

function monthRange(now, offset, timeZone) {
  const p = parts(now, timeZone);
  const date = new Date(Date.UTC(p.year, p.month - 1 + offset, 1));
  const year = date.getUTCFullYear(), month = date.getUTCMonth();
  return { start: midnight(year, month, 1, timeZone), end: midnight(year, month + 1, 1, timeZone) };
}

function parseHistory(groups, ids) {
  if (!Array.isArray(groups) || groups.some((group) => !Array.isArray(group))) throw new Error("Nieprawidłowa odpowiedź historii HA.");
  const result = Object.fromEntries(ids.map((id) => [id, []]));
  for (const group of groups) {
    for (const item of group) {
      if (!item || !Object.hasOwn(result, item.entity_id)) continue;
      const time = Date.parse(item.last_updated || item.last_changed);
      if (!number(time)) throw new Error(`Nieprawidłowy czas historii ${item.entity_id}.`);
      result[item.entity_id].push({ time, value: reading(item, "kW") });
    }
  }
  for (const points of Object.values(result)) points.sort((a, b) => a.time - b.time);
  return result;
}

function parseStatistics(response, ids, states) {
  if (!isObject(response)) throw new Error("Nieprawidłowa odpowiedź statystyk HA.");
  return ids.map((id) => {
    if (response[id] !== undefined && !Array.isArray(response[id])) throw new Error(`Nieprawidłowe statystyki ${id}.`);
    const unit = states[id]?.attributes?.unit_of_measurement;
    return (response[id] || []).map((item) => {
      const time = typeof item.start === "number" ? item.start : Date.parse(item.start);
      if (!number(time)) throw new Error(`Nieprawidłowy czas statystyk ${id}.`);
      return { time, value: convert(1, unit, "kWh") === null ? null : convert(item.change, "kWh", "kWh") };
    }).sort((a, b) => a.time - b.time);
  });
}

function chartPath(points, x, y) {
  let path = "", open = false;
  for (const point of points) {
    if (!number(point.value)) { open = false; continue; }
    path += `${open ? "L" : "M"}${x(point.time).toFixed(2)},${y(point.value).toFixed(2)}`;
    open = true;
  }
  return path;
}

class EnergyMonitor extends LitElement {
  static get properties() {
    return { hass: {}, config: {}, catalogPreview: {}, page: {}, period: {}, chartType: {}, powerHistory: {}, energyHistory: {},
      powerError: {}, energyError: {}, loadingPower: {}, loadingEnergy: {} };
  }
  constructor() {
    super();
    this.page = "overview";
    this.period = "current";
    this.chartType = "line";
    this.powerHistory = null;
    this.energyHistory = null;
    this.powerError = "";
    this.energyError = "";
    this._request = 0;
    this._nextRefresh = 0;
  }
  setConfig(config) { this.config = normalizeConfig(config); this._key = ""; this.refresh(true); }
  static getStubConfig() { return {}; }
  getCardSize() { return 9; }
  getGridOptions() { return { columns: "full", min_columns: 6, rows: "auto" }; }
  connectedCallback() {
    super.connectedCallback();
    if (!this.catalogPreview) this._timer = window.setInterval(() => this.refresh(), 60000);
    this.refresh();
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    window.clearInterval(this._timer);
    this._request++;
    this._key = "";
    this.loadingPower = false;
    this.loadingEnergy = false;
  }
  updated(changed) {
    super.updated(changed);
    if (["hass", "config", "period"].some((key) => changed.has(key))) this.refresh();
  }
  get timeZone() {
    const zone = this.hass?.config?.time_zone;
    if (!zone) throw new Error("Brak strefy czasowej HA.");
    return zone;
  }
  async refresh(force = false) {
    if (!this.isConnected || !this.hass || !this.config) return;
    let range;
    try { range = monthRange(Date.now(), this.period === "previous" ? -1 : 0, this.timeZone); }
    catch (error) {
      this._request++;
      this.powerHistory = this.energyHistory = null;
      this.loadingPower = this.loadingEnergy = false;
      this.powerError = this.energyError = error.message || String(error);
      return;
    }
    const entities = this.config.entities;
    const powerIds = [entities.power, ...entities.phases.map((phase) => phase.power_active)];
    const energyIds = [entities.total_energy, ...entities.phases.map((phase) => phase.total_forward_active_energy)];
    const key = JSON.stringify([powerIds, energyIds, range.start, range.end, this.timeZone]);
    if (key !== this._key) {
      this._request++;
      this._key = key;
      this.powerHistory = this.energyHistory = null;
      this.powerError = this.energyError = "";
      this.loadingPower = this.loadingEnergy = false;
      this._nextRefresh = 0;
    }
    if (this.loadingPower || this.loadingEnergy || (!force && Date.now() < this._nextRefresh)) return;
    const request = ++this._request, now = Date.now(), states = this.hass.states;
    this._nextRefresh = now + REFRESH_INTERVAL;
    this.loadingPower = true;
    this.loadingEnergy = !this.catalogPreview;
    this.powerError = this.energyError = "";
    const from = now - 4 * 3600000;
    const path = `history/period/${encodeURIComponent(new Date(from).toISOString())}` +
      `?filter_entity_id=${encodeURIComponent(powerIds.join(","))}` +
      `&end_time=${encodeURIComponent(new Date(now).toISOString())}&significant_changes_only=0`;
    const power = (async () => {
      try {
        const result = parseHistory(await this.hass.callApi("GET", path), powerIds);
        const series = powerIds.map((id) => {
          const points = result[id], initial = points.filter((point) => point.time <= from).at(-1);
          const visible = points.filter((point) => point.time > from && point.time <= now);
          if (initial) visible.unshift({ ...initial, time: from });
          if (visible.length) visible.push({ ...visible[visible.length - 1], time: now });
          return visible;
        });
        if (request === this._request) this.powerHistory = { start: from, end: now, series };
      } catch (error) {
        if (request === this._request) { this.powerHistory = null; this.powerError = `Nie udało się pobrać historii mocy: ${error.message || String(error)}`; }
      } finally { if (request === this._request) this.loadingPower = false; }
    })();
    const energy = this.catalogPreview ? Promise.resolve() : (async () => {
      try {
        const response = await this.hass.callWS({
          type: "recorder/statistics_during_period", start_time: new Date(range.start).toISOString(),
          end_time: new Date(Math.min(range.end, now)).toISOString(), statistic_ids: energyIds,
          period: "day", types: ["change"], units: { energy: "kWh" },
        });
        const series = parseStatistics(response, energyIds, states);
        if (request === this._request) this.energyHistory = { ...range, series };
      } catch (error) {
        if (request === this._request) { this.energyHistory = null; this.energyError = `Nie udało się pobrać statystyk energii: ${error.message || String(error)}`; }
      } finally { if (request === this._request) this.loadingEnergy = false; }
    })();
    await Promise.all([power, energy]);
  }
  value(id, unit) { return reading(this.hass?.states?.[id], unit); }
  factorBadge(id, compact = false, phaseLabel = "") {
    const value = this.value(id, ""), status = powerFactor(value);
    return html`<div class="factor ${status.kind} ${compact ? "compact" : ""}">
      ${compact ? "" : html`<span class="factor-phase">${phaseLabel}</span>`}
      <strong>${format(value)}</strong><small>${status.label}</small></div>`;
  }
  legend() {
    return html`<div class="legend">${SERIES.map((item) => html`<span><svg width="16" height="8" aria-hidden="true">
      <line x1="0" y1="4" x2="16" y2="4" stroke="${item.color}" stroke-width="2" stroke-dasharray="${item.dash}"></line></svg>${item.label}</span>`)}</div>`;
  }
  chart(data, mode, timeZone, type = "line") {
    if (!data || !data.series.some((series) => series.some((point) => number(point.value)))) {
      return html`<div class="empty">Brak danych dla wykresu.</div>`;
    }
    const left = 34, right = 496, top = 10, bottom = 106;
    const visibleEnd = mode === "energy" ? Math.min(data.end, Date.now()) : data.end;
    const duration = Math.max(1, visibleEnd - data.start);
    const x = (time) => left + Math.max(0, Math.min(1, (time - data.start) / duration)) * (right - left);
    const values = data.series.flatMap((series) => series.filter((p) => p.time >= data.start && p.time <= visibleEnd && number(p.value)).map((p) => p.value));
    if (!values.length) return html`<div class="empty">Brak danych dla wykresu.</div>`;
    const min = values.reduce((a, b) => Math.min(a, b), 0);
    const max = values.reduce((a, b) => Math.max(a, b), 0), span = max - min || 1;
    const y = (value) => bottom - (value - min) / span * (bottom - top);
    const ticks = mode === "energy" ? 5 : 4;
    const label = (time) => new Intl.DateTimeFormat("pl-PL", mode === "energy"
      ? { timeZone, day: "numeric", month: "numeric" }
      : { timeZone, hour: "2-digit", minute: "2-digit" }).format(new Date(time));
    return html`<svg class="chart" viewBox="0 0 510 130" role="img" aria-label="${mode === "energy" ? "Dzienne zużycie energii" : "Historia mocy chwilowej"}">
      ${[0, 0.5, 1].map((fraction) => svg`<line class="grid" x1="${left}" x2="${right}" y1="${top + fraction * (bottom - top)}" y2="${top + fraction * (bottom - top)}"></line>
        <text class="axis" x="${left - 5}" y="${top + fraction * (bottom - top) + 3}" text-anchor="end">${format(max - fraction * span, 1)}</text>`)}
      ${Array.from({ length: ticks + 1 }, (_, index) => {
        const t = data.start + duration * index / ticks;
        return svg`<text class="axis" x="${x(t)}" y="125" text-anchor="${index === 0 ? "start" : index === ticks ? "end" : "middle"}">${label(t)}</text>`;
      })}
      ${data.series.map((series, index) => {
        let points = series.filter((p) => p.time >= data.start && p.time <= visibleEnd);
        if (mode === "energy" && type === "bars") {
          const width = Math.max(1, Math.min(8, (right - left) / Math.max(1, duration / 86400000) / 5));
          return points.filter((p) => number(p.value)).map((p) => svg`<rect x="${x(p.time) + index * width}" y="${Math.min(y(p.value), y(0))}"
            width="${width}" height="${Math.abs(y(p.value) - y(0))}" fill="${SERIES[index].color}"></rect>`);
        }
        if (mode === "energy") {
          const withGaps = [];
          let previousDay = null;
          for (const point of points) {
            const date = parts(point.time, timeZone);
            const day = Date.UTC(date.year, date.month - 1, date.day);
            if (previousDay !== null && day - previousDay > 86400000) withGaps.push({ value: null });
            withGaps.push(point);
            previousDay = day;
          }
          points = withGaps;
        }
        return svg`<path d="${chartPath(points, x, y)}" fill="none" stroke="${SERIES[index].color}" stroke-width="${index === 0 ? 2.5 : 1.5}"
          stroke-dasharray="${SERIES[index].dash}" vector-effect="non-scaling-stroke"></path>`;
      })}
    </svg>`;
  }
  table(title, rows) {
    return html`<section><h3>${title}</h3><div class="table-wrap"><table>
      <thead><tr><th>Pomiar</th><th>L1</th><th>L2</th><th>L3</th></tr></thead>
      <tbody>${rows.map((row) => html`<tr><th>${row.label}<small>${row.unit}</small></th>
        ${this.config.entities.phases.map((phase) => {
          const value = this.value(phase[row.key], row.unit), digits = row.digits ?? 2;
          return html`<td class="${MUTED_ZERO_KEYS.has(row.key) && displayedZero(value, digits) ? "zero" : ""}" title="${phase[row.key]}">${row.key === "power_factor"
            ? this.factorBadge(phase[row.key], true) : format(value, digits)}</td>`;
        })}</tr>`)}</tbody>
    </table></div></section>`;
  }
  render() {
    if (!this.config || !this.hass) return html``;
    const e = this.config.entities;
    const power = displayPower(this.value(e.power, "kW"));
    const mode = this.config.theme_mode || "auto";
    const dark = mode === "dark" || (mode === "auto" && this.hass.themes?.darkMode === true);
    const themeClass = `${dark ? "dark" : ""} ${mode === "auto" ? "" : `forced-${mode}`}`;
    let zone;
    try { zone = this.timeZone; new Intl.DateTimeFormat("pl-PL", { timeZone: zone }).format(); }
    catch (error) { return html`<ha-card class="${themeClass}"><section class="error">${error.message || String(error)}</section></ha-card>`; }
    if (this.catalogPreview) return html`<ha-card class="${themeClass} catalog-preview">
      <header><div class="title"><ha-icon icon="mdi:lightning-bolt-outline"></ha-icon>
        <strong>${this.config.title || "Monitor energii"}</strong></div></header>
      <section>
        <div class="hero"><span>Moc chwilowa · suma faz</span><div><strong>${power.value}</strong> ${power.unit}</div></div>
        <div class="summary"><div><span>Licznik energii</span><strong>${format(this.value(e.energy, "kWh"), 1)} <small>kWh</small></strong></div>
          <div><span>Temperatura</span><strong>${format(this.value(e.temperature, "°C"), 1)} <small>°C</small></strong></div></div>
        ${this.powerHistory ? this.chart(this.powerHistory, "power", zone) : ""}
      </section>
    </ha-card>`;
    const periodLabel = this.energyHistory ? new Intl.DateTimeFormat("pl-PL", { timeZone: zone, month: "long", year: "numeric" })
      .format(new Date(this.energyHistory.start)) : "";
    return html`<ha-card class="${themeClass}">
      <header><div class="title"><ha-icon icon="mdi:lightning-bolt-outline"></ha-icon><strong>${this.config.title || "Monitor energii"}</strong></div>
        <button class="refresh" @click="${() => this.refresh(true)}" aria-label="Odśwież wykresy" title="Odśwież wykresy"><ha-icon icon="mdi:refresh"></ha-icon></button></header>
      <nav aria-label="Widok monitora energii">
        <button aria-pressed="${this.page === "overview"}" @click="${() => { this.page = "overview"; }}">Statystyki ogólne</button>
        <button aria-pressed="${this.page === "phases"}" @click="${() => { this.page = "phases"; }}">Parametry faz</button>
      </nav>
      ${this.page === "overview" ? html`
        <section>
          <div class="hero"><span>Moc chwilowa · suma faz</span><div><strong>${power.value}</strong> ${power.unit}</div></div>
          <div class="summary"><div><span>Licznik energii</span><strong>${format(this.value(e.energy, "kWh"), 1)} <small>kWh</small></strong></div>
            <div><span>Temperatura</span><strong>${format(this.value(e.temperature, "°C"), 1)} <small>°C</small></strong></div></div>
        </section>
        <section><h3>Moc czynna chwilowa <span>kW</span></h3>${this.legend()}
          ${this.powerError ? html`<p class="error">${this.powerError}</p>` : ""}
          ${this.loadingPower && !this.powerHistory ? html`<p class="notice">Ładowanie historii mocy…</p>` : this.chart(this.powerHistory, "power", zone)}
          <p class="notice">Ostatnie 4 godziny · dane Recorder</p>
        </section>
        <section>
          <div class="section-heading"><h3>Zużycie energii czynnej <span>kWh</span></h3>
            <label>Okres <select .value="${this.period}" @change="${(event) => { this.period = event.target.value; }}">
              <option value="current">Ten miesiąc</option><option value="previous">Poprzedni miesiąc</option></select></label></div>
          <label class="chart-select">Typ wykresu <select .value="${this.chartType}" @change="${(event) => { this.chartType = event.target.value; }}">
            <option value="line">Linie</option><option value="bars">Słupki</option></select></label>
          ${this.legend()}
          ${this.energyError ? html`<p class="error">${this.energyError}</p>` : ""}
          ${this.loadingEnergy && !this.energyHistory ? html`<p class="notice">Ładowanie statystyk energii…</p>` : this.chart(this.energyHistory, "energy", zone, this.chartType)}
          ${this.energyHistory ? html`<p class="notice">${periodLabel} · ${this.energyHistory.series.map((series, index) => {
            const values = series.map((item) => item.value).filter(number);
            return `${SERIES[index].label}: ${values.length ? format(values.reduce((sum, value) => sum + value, 0)) + " kWh" : "—"}`;
          }).join(" · ")}</p>` : ""}
          <p class="notice">Dzienne statystyki HA; brakujące dni nie są uwzględniane w sumie.</p>
        </section>` : html`
        <section><h3>cos φ dla każdej fazy</h3><div class="factors">${e.phases.map((phase, index) => this.factorBadge(phase.power_factor, false, `L${index + 1}`))}</div></section>
        ${this.table("Parametry elektryczne", [
          { key: "voltage", label: "Napięcie", unit: "V", digits: 1 },
          { key: "current", label: "Prąd", unit: "A", digits: 1 },
          { key: "power_factor", label: "cos φ", unit: "" },
        ])}
        ${this.table("Moc faz", [
          { key: "power_active", label: "Czynna", unit: "kW" },
          { key: "power_reactive", label: "Bierna", unit: "kvar" },
          { key: "power_apparent", label: "Pozorna", unit: "kVA" },
        ])}
        ${this.table("Energia faz", [
          { key: "total_forward_active_energy", label: "Czynna", unit: "kWh", digits: 1 },
          { key: "total_forward_reactive_energy", label: "Bierna", unit: "kvarh", digits: 1 },
        ])}
        <section><p class="notice">Progi orientacyjne cos φ: ≥ 0,95 w normie, ≥ 0,90 uwaga, poniżej 0,90 niski.</p></section>`}
    </ha-card>`;
  }
  static get styles() {
    return css`
      :host { display: block; } * { box-sizing: border-box; }
      ha-card { overflow: hidden; color: var(--primary-text-color, #172e2e); background: var(--ha-card-background, var(--card-background-color, white)); line-height: 1.2; }
      ha-card.forced-light {
        color-scheme: light; --primary-text-color: #172e2e; --secondary-text-color: #536e69;
        --ha-card-background: #fff; --card-background-color: #fff;
        --secondary-background-color: #eff4f1; --divider-color: #dce8e4; --error-color: #b22130;
      }
      ha-card.forced-dark {
        color-scheme: dark; --primary-text-color: #e4efec; --secondary-text-color: #b1c6c0;
        --ha-card-background: #1c2926; --card-background-color: #1c2926;
        --secondary-background-color: #2b3c37; --divider-color: #465a54; --error-color: #ff9a9f;
      }
      ha-card.dark {
        --energy-line-total: #50d8af; --energy-line-l1: #80aeff;
        --energy-line-l2: #ffc078; --energy-line-l3: #ff8cc4;
      }
      header { display: flex; justify-content: space-between; align-items: center; padding: 18px 22px 10px; }
      .catalog-preview header, .catalog-preview section { padding:10px 12px; }
      .title { display: flex; align-items: center; gap: 7px; font-size: 15px; }
      .title ha-icon { color: #007c63; --mdc-icon-size: 20px; }
      button, select { font: inherit; color: inherit; cursor: pointer; }
      button:focus-visible, select:focus-visible { outline: 2px solid #007c63; outline-offset: 2px; }
      .refresh { border: 0; background: transparent; padding: 3px; color: var(--secondary-text-color, #536e69); }
      .refresh ha-icon { --mdc-icon-size: 20px; }
      nav { display: flex; gap: 5px; padding: 0 22px 14px; border-bottom: 1px solid var(--divider-color, #dce8e4); }
      nav button { flex: 1; min-height: 36px; border: 0; border-radius: 8px; padding: 9px 5px; background: var(--secondary-background-color, #f1f5f3); font-size: 12px; }
      nav button[aria-pressed="true"] { background: #e4f4eb; color: #006a50; font-weight: 700; }
      section { padding: 16px 22px; border-bottom: 1px solid var(--divider-color, #dce8e4); }
      section:last-child { border-bottom: 0; }
      h3 { margin: 0 0 10px; font-size: 13px; font-weight: 700; }
      h3 span, .summary span, .notice, label { color: var(--secondary-text-color, #536e69); font-weight: 400; }
      .hero { border-radius: 11px; background: #e6f5ec; color: #00765c; padding: 16px; }
      .hero span { font-size: 13px; }.hero div { font-size: 24px; }.hero strong { font-size: 40px; line-height: 1.25; }
      .summary { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 16px; }
      .summary span, .summary strong { display: block; }.summary span { font-size: 12px; margin-bottom: 4px; }
      .summary strong { font-size: 24px; }.summary small { font-size: 14px; font-weight: 500; }
      .factors { display: grid; grid-template-columns: repeat(3, 1fr); gap: 7px; }
      .factor { display: flex; flex-direction: column; border-radius: 7px; padding: 10px 9px; gap: 4px; line-height: 1.2; }
      .factor strong { font-size: 20px; }.factor small { font-size: 11px; }.factor-phase { font-size: 12px; color: #536e69; }
      .good { color: #11683e; background: #e8f5eb; }.warning { color: #854b00; background: #fff2d9; }
      .bad { color: #ae2130; background: #ffedef; }.missing { color: #536e69; background: #edf2f0; }
      .dark .title ha-icon { color: #50d8af; }
      .dark button:focus-visible, .dark select:focus-visible { outline-color: #50d8af; }
      .dark nav button[aria-pressed="true"], .dark .hero { color: #91e8c9; background: #204b3c; }
      .dark .factor-phase { color: #bed0ca; }
      .dark .good { color: #a4e9bc; background: #234b36; }
      .dark .warning { color: #ffd18a; background: #59401a; }
      .dark .bad { color: #ffadb4; background: #5a292f; }
      .dark .missing { color: #c4d2cd; background: #34443f; }
      .compact { padding: 5px; text-align: center; gap: 0; line-height: 1.15; }.compact strong { font-size: 14px; }
      .section-heading { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
      label { font-size: 12px; } select { border: 1px solid var(--divider-color, #dce8e4); background: var(--card-background-color, white); border-radius: 6px; padding: 6px; margin-left: 4px; }
      .chart-select { display: block; margin: 4px 0 10px; }.legend { display: flex; flex-wrap: wrap; gap: 12px; font-size: 11px; margin-bottom: 4px; }
      .legend span { display: flex; align-items: center; gap: 4px; }.chart { display: block; width: 100%; }
      .grid { stroke: var(--divider-color, #dce8e4); stroke-width: 1; }.axis { fill: var(--secondary-text-color, #536e69); font: 10px sans-serif; }
      .empty { display: grid; place-items: center; min-height: 110px; color: var(--secondary-text-color, #536e69); font-size: 12px; }
      .notice, .error { margin: 7px 0 0; font-size: 11px; line-height: 1.5; }.error { color: var(--error-color, #b22130); }
      .table-wrap { container-type: inline-size; } table { width: 100%; table-layout: fixed; border-collapse: collapse; font-size: 13px; line-height: 1.2; font-variant-numeric: tabular-nums; }
      th, td { width: 25%; padding: 6px 4px; border-bottom: 1px solid var(--divider-color, #dce8e4); text-align: center; overflow-wrap: anywhere; }
      .zero { color: var(--secondary-text-color, #71827e); }
      thead { background: var(--secondary-background-color, #eff4f1); color: var(--secondary-text-color, #536e69); }
      th:first-child { text-align: left; } tbody th { font-weight: 500; } tbody th small { display: block; color: var(--secondary-text-color, #536e69); font-size: 10px; }
      tbody tr:last-child th, tbody tr:last-child td { border-bottom: 0; }
      @container (max-width: 360px) {
        th, td { width: 27%; }
        th:first-child { width: 19%; }
      }
      @container (max-width: 280px) {
        th, td { padding-left: 2px; padding-right: 2px; }
        .compact { padding-left: 2px; padding-right: 2px; }
      }
    `;
  }
}

if (!customElements.get("energy-monitor")) customElements.define("energy-monitor", EnergyMonitor);
window.customCards = window.customCards || [];
if (!window.customCards.some(card=>card.type==="energy-monitor")) window.customCards.push({ type: "energy-monitor", name: "Monitor energii", description: "Statystyki energii i parametry trzech faz." });
console.info(`%cEnergyMonitor v${VERSION} loaded`, "color: #007c63; font-weight: bold;");
