import {html, css} from "lit";

export function formatDuration(seconds) {
  if (seconds >= 3600 && seconds % 3600 === 0) return `${seconds / 3600}h`;
  if (seconds < 60) return `${seconds}s`;
  const rest = seconds % 60;
  return `${Math.floor(seconds / 60)}min${rest ? " " + rest + "s" : ""}`;
}

export function durationInfo(card) {
  const entity = card.entity("autocloseDuration");
  const attr = entity?.attributes ?? {};
  const unit = attr.unit_of_measurement || "s";
  const scale = {s:1, min:60, h:3600}[unit];
  const min = Number(attr.min ?? (scale === 1 ? 30 : 0));
  const max = Number(attr.max ?? 3600 / (scale || 1));
  const step = Number(attr.step ?? 1);
  const value = Number(entity?.state);
  const available = !!entity?.state?.trim() && Number.isFinite(value) && max > min && step > 0;
  const aligned = n => Math.abs(n - Math.round(n)) < 1e-6;
  const valid = n => available && Number.isFinite(n) && n >= min && n <= max &&
    aligned((n - min) / step);
  const format = n => unit === "s" ? formatDuration(n) : `${n} ${unit}`;
  return {min, max, step, value, available, valid, format, scale};
}

export function renderAutoclose(card) {
  const state = card.entity("autocloseEnabled")?.state;
  const known = ["on","off"].includes(state);
  const on = state === "on";
  const disabled = !card.hass.callService || !!card.pending;
  const {min,max,step,value,available,valid,format,scale} = durationInfo(card);
  const selected = card.durationDraft ?? value;
  const presets = [30,60,300,900].map(n => n / scale).filter(valid);
  const title = card.t("doorDuration");
  return html`
    ${card.config.entities.autocloseEnabled ? html`
      <button type="button" class="auto-switch ${on ? "toggle-on" : "toggle-off"}"
        aria-pressed=${on} ?disabled=${disabled || !known} @click=${() => card.setAutocloseEnabled()}>
        <ha-icon icon="mdi:timer-outline"></ha-icon>
        ${card.t("doorAuto")}: ${known ? card.t(on ? "on" : "off").toLowerCase() : card.t("doorMissing")}
      </button>` : ""}
    ${card.config.entities.autocloseDuration ? html`
      <div class="auto-time">
        <label for="auto-range">${title}: <output>${available ? format(selected) : card.t("doorMissing")}</output></label>
        ${available ? html`
          <div class="auto-presets">${presets.map(n => html`
            <button type="button" aria-pressed=${n === selected} ?disabled=${disabled}
              @click=${() => card.setAutocloseDuration(n)}>${format(n)}</button>`)}</div>
          <input type="range" id="auto-range" min=${min} max=${max} step=${step}
            .value=${String(selected)} ?disabled=${disabled} aria-valuetext=${format(selected)}
            @input=${e => { card.durationDraft = e.target.valueAsNumber; }}
            @change=${async e => {
              try { await card.setAutocloseDuration(e.target.valueAsNumber); }
              finally { card.durationDraft = undefined; }
            }}>
          <div class="auto-limits"><span>${format(min)}</span><span>${format(max)}</span></div>` : ""}
      </div>` : ""}`;
}

export const autocloseStyles = css`
  button.auto-switch, .auto-presets button {
    display:flex; flex-direction:row; align-items:center; justify-content:center;
    border:1px solid grey; border-radius:5px; padding:8px; gap:5px; min-width:0;
    min-height:0; font: 13.33px Arial, sans-serif; background:ButtonFace; color:ButtonText;
  }
  button.auto-switch { width:100%; min-height:42px; }
  button.auto-switch.toggle-on { background:#4caf50; border-color:#4caf50; color:white; }
  button.auto-switch.toggle-off { background:#9e9e9e33; color:var(--secondary-text-color,grey); }
  .auto-time { display:grid; gap:6px; text-align:center; margin-top:4px; }
  .auto-presets { display:flex; gap:8px; flex-wrap:wrap; justify-content:center; }
  .auto-presets button[aria-pressed=true] { background:#eaea38; color:black; }
  .auto-time input[type=range] { width:100%; min-height:0; margin:2px 0; padding:0; border:0; background:none; }
  .auto-limits { display:flex; justify-content:space-between; color:var(--secondary-text-color,grey); font-size:.8em; }
`;
