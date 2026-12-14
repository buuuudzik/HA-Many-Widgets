import { LitElement, html, css } from "lit";
import { resolveLanguage, translate } from "../web/locale.mjs";

const LOCK_LABELS = {
  locked: "doorLocked",
  unlocked: "doorUnlocked",
  locking: "doorLocking",
  unlocking: "doorUnlocking",
  jammed: "doorJammed",
  open: "doorLatch",
  opening: "doorOpening",
};

function lockLabel(state) {
  return Object.hasOwn(LOCK_LABELS, state) ? LOCK_LABELS[state] : "doorMissing";
}

function doorStatus(contact, lock, t) {
  if (lock === "jammed") {
    return { level: "danger", message: contact === "on"
      ? t("doorJamOpen")
      : t("doorJam") };
  }
  if (contact === "on") return { level: "danger", message: t("doorCheck") };
  if (contact !== "off") return { level: "attention", message: t("doorVerify") };
  if (lock === "locked") return { level: "secure", message: t("doorSecure") };
  if (lock === "unlocked") return { level: "attention", message: t("doorLeave") };
  if (lock === "locking") return { level: "attention", message: t("doorWait") };
  return { level: "attention", message: t("doorInspect") };
}

class EntranceDoor extends LitElement {
  static get properties() {
    return {
      hass: {},
      config: {},
      settingsOpen: { type: Boolean },
      pending: {},
      feedback: {},
    };
  }

  connectedCallback() {
    super.connectedCallback();
    this.refreshInterval = window.setInterval(() => {
      if (this.entity("autocloseAt") && this.entity("lock")?.state === "unlocked") this.requestUpdate();
    }, 1000);
  }

  disconnectedCallback() {
    window.clearInterval(this.refreshInterval);
    super.disconnectedCallback();
  }

  t(key) {
    return translate(key, resolveLanguage(this.hass?.locale?.language || this.hass?.language));
  }

  setConfig(config) {
    const domains = {lock:"lock", contact:"binary_sensor", autocloseEnabled:"input_boolean",
      autocloseDuration:"input_number", autocloseAt:"input_number"};
    for (const [key, domain] of Object.entries(domains)) {
      const id = config.entities?.[key];
      if (id === undefined && key.startsWith("autoclose")) continue;
      if (typeof id !== "string" || !id.startsWith(domain + ".") || !/^[a-z_]+\.[a-z0-9_]+$/.test(id)) {
        throw new Error(this.t("invalidEntity") + " " + key);
      }
    }
    this.config = {
      ...config,
      entities: { ...config.entities },
    };
    this.feedback = null;
  }

  getCardSize() {
    return 2;
  }

  entity(name) {
    return this.hass?.states[this.config?.entities[name]];
  }

  async callService(name, domain, service, data, errorMessage) {
    if (!this.hass?.callService || this.pending) return;
    this.pending = name;
    this.feedback = null;
    try {
      await this.hass.callService(domain, service, {
        entity_id: this.config.entities[name],
        ...data,
      });
    } catch (error) {
      this.feedback = error?.message ? `${errorMessage} ${error.message}` : errorMessage;
    } finally {
      this.pending = null;
    }
  }

  canSetLock(shouldLock) {
    if (!this.hass?.callService || this.pending) return false;
    const state = this.entity("lock")?.state;
    if (lockLabel(state) === "doorMissing") return true;
    return shouldLock
      ? (state === "unlocked" || state === "jammed") && this.entity("contact")?.state === "off"
      : state === "locked" || state === "jammed";
  }

  setLock(shouldLock) {
    if (!this.canSetLock(shouldLock)) return;
    return this.callService("lock", "lock", shouldLock ? "lock" : "unlock", {},
      this.t("doorFail"));
  }

  setAutocloseEnabled() {
    const state = this.entity("autocloseEnabled")?.state;
    if (state !== "on" && state !== "off") return;
    return this.callService("autocloseEnabled", "input_boolean",
      state === "on" ? "turn_off" : "turn_on", {},
      this.t("doorSaveFail"));
  }

  async saveDuration(event) {
    event.preventDefault();
    const input = event.currentTarget.elements.duration;
    const value = input.valueAsNumber;
    if (input.disabled || !input.reportValidity() || !Number.isFinite(value)) return;
    await this.callService("autocloseDuration", "input_number", "set_value", { value },
      this.t("doorSaveFail"));
  }

  formatDuration(seconds) {
    if (seconds >= 3600 && seconds % 3600 === 0) return `${seconds / 3600}h`;
    const minutes = Math.floor(seconds / 60);
    const rest = seconds % 60;
    if (!minutes) return `${rest}s`;
    return rest ? `${minutes}min ${rest}s` : `${minutes}min`;
  }

  renderAutocloseStatus(lock) {
    if (this.entity("autocloseEnabled")?.state !== "on") return "";
    const closeAt = Number(this.entity("autocloseAt")?.state);
    const remaining = Math.ceil(closeAt - Date.now() / 1000);
    const counting = lock === "unlocked" && Number.isFinite(remaining) && remaining > 0;
    const duration = this.entity("autocloseDuration");
    const unit = duration?.attributes?.unit_of_measurement || "s";
    const time = Number(duration?.state);
    let label = `${this.t("doorAuto")} · ${this.t("doorMissing")}`;
    if (counting) {
      label = `${this.t("doorIn")} ${this.formatDuration(remaining)}`;
    } else if (duration?.state?.trim() && Number.isFinite(time) && time >= 0) {
      const formatted = unit === "s" ? this.formatDuration(time) : `${duration.state} ${unit}`;
      label = `${this.t("doorAfter")} ${formatted}`;
    }
    return html`<span class="autoclose-chip${counting && remaining <= 10 ? " warning" : ""}">
      <ha-icon icon="mdi:timer-outline" aria-hidden="true"></ha-icon>
      ${label}
    </span>`;
  }

  renderSettings() {
    const enabled = this.entity("autocloseEnabled")?.state;
    const duration = this.entity("autocloseDuration");
    const value = Number(duration?.state);
    const available = Boolean(duration?.state?.trim()) && Number.isFinite(value);
    const { min, max, step = "any" } = duration?.attributes ?? {};
    const unit = duration?.attributes?.unit_of_measurement || "s";

    return html`
      <section id="door-settings" aria-label=${this.t("doorAuto")}>
        <div class="row">
          <span>${this.t("doorAuto")}</span>
          <button type="button" aria-pressed=${enabled === "on"}
            ?disabled=${!this.hass.callService || !!this.pending || !["on", "off"].includes(enabled)}
            @click=${this.setAutocloseEnabled}>
            ${enabled === "on" ? this.t("on") : enabled === "off" ? this.t("off") : this.t("doorMissing")}
          </button>
        </div>
        <form @submit=${this.saveDuration}>
          <label for="door-duration">${this.t("doorDuration")} (${unit})</label>
          <div class="row">
            <input id="door-duration" name="duration" type="number" required
              min=${min ?? ""} max=${max ?? ""} step=${step}
              .value=${available ? duration.state : ""}
              placeholder=${available ? "" : this.t("doorMissing")}
              ?disabled=${!this.hass.callService || !!this.pending || !available}>
            <button type="submit" ?disabled=${!this.hass.callService || !!this.pending || !available}>${this.t("doorSave")}</button>
          </div>
        </form>

        <small class="secondary">ManyWidgets 0.1.36 · ${this.config.entities.lock} · ${this.entity("lock")?.state ?? "—"}</small>
      </section>
    `;
  }

  render() {
    if (!this.config || !this.hass) return html``;
    const contact = this.entity("contact")?.state;
    const lock = this.entity("lock")?.state;
    const status = doorStatus(contact, lock, key => this.t(key));
    const doorLabel = contact === "on" ? this.t("doorOpen") :
      contact === "off" ? this.t("doorClosed") : this.t("doorUnknown");
    const icon = contact === "on" ? "mdi:door-open" :
      contact === "off" ? "mdi:door-closed" : "mdi:help-circle-outline";

    return html`
      <ha-card>
        <div class="card">
          ${this.config.entities.autocloseEnabled || this.config.entities.autocloseDuration ? html`<button type="button" class="settings${this.settingsOpen ? " active" : ""}"
            title=${this.t("settings")} aria-label=${this.t("settings")}
            aria-expanded=${Boolean(this.settingsOpen)}
            @click=${() => { this.settingsOpen = !this.settingsOpen; }}>
            <ha-icon icon="mdi:cog"></ha-icon>
          </button>` : ""}
          <h2>${this.config.title ?? this.t("entrance-door")}</h2>
          <div class="status ${status.level}" role="status">
            <div class="door-symbol" aria-hidden="true">
              <ha-icon class="door-icon" icon=${icon}></ha-icon>
              <span class="lock-badge">
                <ha-icon icon=${lock === "locked" ? "mdi:lock" :
                  lock === "unlocked" || lock === "open" ? "mdi:lock-open-variant" : "mdi:lock-outline"}></ha-icon>
              </span>
            </div>
            <div>
              <strong class="status-message">${status.message}</strong>
              <div>${doorLabel}</div>
              <div class="secondary">${this.t("doorLock")} · ${this.t(lockLabel(lock))}</div>
            </div>
          </div>
          ${this.renderAutocloseStatus(lock)}
          <div class="actions">
            <button type="button" ?disabled=${!this.canSetLock(true)}
              @click=${() => this.setLock(true)}><ha-icon icon="mdi:lock" aria-hidden="true"></ha-icon>${this.t("doorBolt")}</button>
            <button type="button" ?disabled=${!this.canSetLock(false)}
              @click=${() => this.setLock(false)}><ha-icon icon="mdi:lock-open-variant" aria-hidden="true"></ha-icon>${this.t("doorUnbolt")}</button>
          </div>
          ${this.settingsOpen ? this.renderSettings() : ""}
          ${this.feedback ? html`<div class="error" role="alert">${this.feedback}</div>` : ""}
        </div>
      </ha-card>
    `;
  }

  static get styles() {
    return css`
      :host, ha-card { display: block; }
      ha-icon:not(:defined) { font-size: var(--mdc-icon-size, 22px); line-height: 1; }
      ha-icon:not(:defined)::before { content: "🔒"; }
      ha-icon[icon="mdi:door-closed"]:not(:defined)::before,
      ha-icon[icon="mdi:door-open"]:not(:defined)::before { content: "🚪"; }
      ha-icon[icon="mdi:cog"]:not(:defined)::before { content: "⚙"; }
      ha-icon[icon="mdi:timer-outline"]:not(:defined)::before { content: "⏱"; }
      ha-icon[icon="mdi:lock-open-variant"]:not(:defined)::before { content: "🔓"; }
      ha-icon[icon="mdi:help-circle-outline"]:not(:defined)::before,
      ha-icon[icon="mdi:lock-outline"]:not(:defined)::before { content: "?"; }
      .card {
        position: relative;
        padding: 12px;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 12px;
      }
      h2 { padding-inline: 32px; text-align: center; font-size: 1.2em; font-weight: bold; margin: 0; }
      .row, .status, .actions { display: flex; align-items: center; gap: 12px; }
      .row { justify-content: space-between; }
      .status.secure { --door-status-color: var(--success-color, #2e7d32); }
      .status.attention { --door-status-color: var(--warning-color, #b85c00); }
      .status.danger { --door-status-color: var(--error-color, #d32f2f); }
      .status-message, .door-icon { color: var(--door-status-color); }
      .door-icon { --mdc-icon-size: 72px; flex: none; }
      .door-symbol { position: relative; display: grid; flex: none; place-items: center; }
      .lock-badge {
        position: absolute;
        inset: 50% auto auto 50%;
        transform: translate(-50%, -50%);
        display: grid;
        place-items: center;
        width: 30px;
        height: 30px;
        border-radius: 50%;
        background: var(--ha-card-background, var(--card-background-color, white));
        color: var(--door-status-color);
      }
      .lock-badge ha-icon { --mdc-icon-size: 22px; }
      .autoclose-chip {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 2px 10px 2px 6px;
        border-radius: 12px;
        font-size: 0.85em;
        background: #4caf50;
        color: white;
      }
      .autoclose-chip ha-icon { --mdc-icon-size: 16px; }
      .autoclose-chip.warning { background: #e53935; }
      @media (prefers-reduced-motion: no-preference) {
        .autoclose-chip.warning { animation: autoclose-blink 1s steps(2, start) infinite; }
      }
      @keyframes autoclose-blink { 50% { opacity: 0.25; } }
      .actions button { display: flex; align-items: center; gap: 6px; }
      .actions ha-icon { --mdc-icon-size: 18px; flex: none; }
      .secondary { color: var(--secondary-text-color); font-size: 0.9rem; }
      .actions { flex-wrap: wrap; justify-content: center; }
      button, input {
        box-sizing: border-box;
        min-height: 40px;
        border: 1px solid var(--divider-color);
        border-radius: 8px;
        background: var(--secondary-background-color);
        color: var(--primary-text-color);
        font: inherit;
        padding: 6px 12px;
      }
      button { cursor: pointer; }
      button:disabled, input:disabled { opacity: 0.55; cursor: default; }
      button:focus-visible, input:focus-visible { outline: 2px solid var(--primary-color); }
      .settings {
        position: absolute;
        top: 8px;
        right: 8px;
        min-width: 0;
        min-height: 0;
        padding: 4px;
        border: 1px solid grey;
        border-radius: 5px;
        display: flex;
        align-items: center;
        background: ButtonFace;
        color: ButtonText;
      }
      .settings.active { background-color: #eaea38; color: black; }
      section {
        width: 100%;
        max-width: 320px;
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding-top: 12px;
        border-top: 1px solid var(--divider-color, #ccc);
      }
      form .row { margin-top: 6px; justify-content: flex-start; }
      input { width: 10em; min-width: 0; }
      .error { color: var(--error-color, #db4437); }
    `;
  }
}

if (!customElements.get("entrance-door")) customElements.define("entrance-door", EntranceDoor);
