import {
  LitElement,
  html,
  css,
  svg,
} from "lit";

import {resolveLanguage,translate} from "../web/locale.mjs";

const CARD_VERSION = "1.0.2";
const COLORS = ["#27935c", "#327fbd", "#df8a16", "#c64f70", "#8d62b4", "#008d88"];

class NicePieChart extends LitElement {
  static get properties() {
    return {
      hass: {},
      config: {},
    };
  }

  formatValue(value) {
    if (!Number.isFinite(value)) return "—";
    const unit = this.config.unit || "";
    return (value.toFixed(this.config.decimal_places || 0)+unit).trim();
  }

  getNumber(entityId) {
    const entity = this.hass?.states?.[entityId];
    if (!entity?.state?.trim()) return null;
    const value = Number(entity.state);
    if (!Number.isFinite(value) || value < 0) return null;
    const source = entity.attributes?.unit_of_measurement;
    const target = this.config.unit?.trim();
    if (!source || !target || source === target) return value;
    for (const units of [{mW:.001,W:1,kW:1000,MW:1e6},{Wh:1,kWh:1000,MWh:1e6}]) {
      if (Object.hasOwn(units,source) && Object.hasOwn(units,target)) return value*units[source]/units[target];
    }
    return null;
  }

  render() {
    if (!this.config) return html``;
    const { entities, sum } = this.config;
    const language = resolveLanguage(this.hass?.locale?.language || this.hass?.language);
    const title = this.config.title || translate("nice-pie-chart", language);
    const sumTitle = this.config.sumTitle || translate("total", language);

    let allKnownValue = 0;
    const pieElements = entities.map((item) => {
      const value = this.getNumber(item.entity);
      if (value > 0) {
        allKnownValue += value;
      }
      return { name: item.name || this.hass?.states?.[item.entity]?.attributes?.friendly_name || item.entity, value, entity: item.entity };
    });

    let total;

    if (typeof sum === "number") {
      total = sum;
    } else if (typeof sum === "string") {
      total = this.getNumber(sum) ?? allKnownValue;
    } else {
      total = allKnownValue;
    }

    total = Math.max(total, allKnownValue);
    const remainder = {
      name: this.config.unknownTitle || translate("other", language),
      value: Math.max(0, total - allKnownValue),
    };
    const legend = remainder.value > 0 ? [...pieElements,remainder] : pieElements;

    let offset = 0;
    // Keep a circle mounted even at zero so it can animate into or out of view.
    const slices = [...pieElements,remainder].map((item,index) => {
      const length = item.value > 0 && total > 0 ? item.value / total * 100 : 0;
      const gap = length >= 100 ? 0 : Math.min(.9,length / 3);
      const slice = {item,color:COLORS[index % COLORS.length],length:length-gap,start:offset+gap/2};
      offset += length;
      return slice;
    });

    return html`
      <ha-card>
        <section class="card ${this.catalogPreview ? "preview" : ""}">
          <h2>${title}</h2>
          <div class="distribution">
            <svg class="chart" viewBox="0 0 144 144" role="img" aria-label="${title}">
              <circle class="track" cx="72" cy="72" r="57" fill="none" stroke-width="22"></circle>
              ${slices.map(({item,color,length,start}) => svg`
                <circle class="slice" cx="72" cy="72" r="57" fill="none" pathLength="100" stroke-width="22"
                  stroke="${color}" stroke-dasharray="${length} ${100-length}"
                  stroke-dashoffset="${-start}" transform="rotate(-90 72 72)">
                  <title>${item.name}: ${this.formatValue(item.value)}</title>
                </circle>`)}
            </svg>

            <ul class="legend">
              ${legend.map((item,index) => html`
                <li class="legend-row ${item.value > 0 ? "" : "inactive"}">
                  <span class="dot" style="background:${COLORS[index % COLORS.length]}" aria-hidden="true"></span>
                  <span class="legend-name">${item.name}</span>
                  <strong class="legend-value">${this.formatValue(item.value)}</strong>
                </li>`)}
            </ul>
          </div>

          <footer class="sum"><span>${sumTitle}</span><strong>${this.formatValue(total)}</strong></footer>
        </section>
      </ha-card>
    `;
  }

  setConfig(config) {
    if (!Array.isArray(config.entities) || !config.entities.length ||
        config.entities.some(item=>typeof item?.entity!=="string" || !item.entity ||
          (item.name!==undefined && typeof item.name!=="string"))) {
      throw new Error("Provide an entities list with an entity ID and optional name in each item.");
    }
    if (config.unit!==undefined && typeof config.unit!=="string") throw new Error("unit must be a string.");
    if (config.decimal_places!==undefined &&
        (!Number.isInteger(config.decimal_places) || config.decimal_places<0 || config.decimal_places>100)) {
      throw new Error("decimal_places must be an integer from 0 to 100.");
    }

    this.config = config;
  }

  static getStubConfig() { return {entities:[{entity:"sensor.kitchen_energy"},{entity:"sensor.office_energy"}]}; }

  getCardSize() {
    return 2;
  }

  static get styles() {
    return css`
      :host { display:block; container-type:inline-size; }
      .card {
        display:grid; gap:12px; padding:clamp(10px,4cqi,18px);
        font-family:var(--primary-font-family,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif);
        color:var(--primary-text-color,#20252a); line-height:1.35;
      }
      h2 { margin:0; font-size:clamp(14px,5cqi,18px); font-weight:650; overflow-wrap:anywhere; }
      .distribution { display:grid; gap:10px; align-items:center; min-width:0; }
      .chart { display:block; width:min(66%,152px); height:auto; margin-inline:auto; }
      .track { stroke:var(--divider-color,#e4e9e7); }
      .slice { transition:stroke-dasharray 420ms ease,stroke-dashoffset 420ms ease; }
      @media (prefers-reduced-motion: reduce) { .slice { transition:none; } }
      .preview .chart { width:min(60%,106px); }
      .legend { display:grid; gap:5px; list-style:none; margin:0; padding:0; min-width:0; }
      .legend-row { display:grid; grid-template-columns:8px minmax(0,1fr) fit-content(45%); gap:7px;
        align-items:baseline; min-width:0; padding-block:2px; font-size:clamp(11px,4cqi,13px); }
      .dot { width:8px; height:8px; border-radius:50%; align-self:start; margin-top:.4em; }
      .inactive { color:var(--secondary-text-color,#566267); }
      .inactive .dot { opacity:.65; }
      .legend-name,.legend-value,.sum { overflow-wrap:anywhere; }
      .legend-value,.sum strong { font-variant-numeric:tabular-nums; }
      .legend-value { text-align:end; font-weight:600; }
      .sum { display:flex; flex-wrap:wrap; align-items:baseline; justify-content:space-between;
        gap:3px 8px; padding-top:10px; border-top:1px solid var(--divider-color,#e4e9e7);
        color:var(--secondary-text-color,#566267); font-size:12px; }
      .sum strong { color:var(--primary-text-color,#20252a); font-size:16px; }
      @container (min-width:420px) {
        .distribution { grid-template-columns:minmax(108px,34%) minmax(0,1fr); gap:16px; }
        .chart { width:min(100%,152px); }
        .preview .chart { width:min(100%,106px); }
      }
    `;
  }
}

// Rejestracja karty, musi być przed rejestracją metadanych
if (!customElements.get("nice-pie-chart")) customElements.define("nice-pie-chart", NicePieChart);

window.customCards ??= [];
if (!window.customCards.some(card=>card.type==="nice-pie-chart")) {
  window.customCards.push({type:"nice-pie-chart",name:"Nice Pie Chart",description:"Compare numeric entities in a pie chart."});
}

console.info(
  `%cNicePieChart v${CARD_VERSION} loaded`,
  "color: lime; font-weight: bold;",
);
