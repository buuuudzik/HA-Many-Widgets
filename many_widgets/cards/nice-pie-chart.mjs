import {
  LitElement,
  html,
  css,
  svg,
} from "lit";

import {resolveLanguage,translate} from "../web/locale.mjs";

import {isSwitchedLoad, pieUnit, powerUnits} from "../web/pie-config.mjs";

const CARD_VERSION = "1.5.0";
const COLORS = ["#27935c", "#327fbd", "#df8a16", "#c64f70", "#8d62b4", "#008d88"];

// Measure in SVG units so the same layout scales with the card.
const font = "600 10.5px system-ui, sans-serif";
let context;
function fitName(name, width) {
  context ??= globalThis.document?.createElement("canvas").getContext("2d");
  if (context) context.font = font;
  const measure = text => context ? context.measureText(text).width : text.length * 6;
  const chars = Array.from(name.trim());
  let text = chars.join("");
  if (measure(text) > width) {
    // Preserve the distinguishing suffix in names like "Listwa Biuro" / "Listwa Salon".
    const words = text.split(/\s+/);
    const short = words.length > 1 ? words[0][0] + ". " + words.slice(1).join(" ") : "";
    if (short && measure(short) <= width) text = short;
    else {
      while (chars.length && measure(text) > width) {
        chars.pop();
        text = chars.join("").trimEnd() + "…";
      }
    }
  }
  return {text, width:measure(text)};
}

function labels(slices) {
  const placed = [];
  const largest = slices.filter(s => s.share >= 4).sort((a,b) => b.share - a.share).slice(0,5);
  // Prefer a short leader to a nearby corner. A broad slice can reach
  // several corners, so reserve the closest matches before using the centre.
  const assigned = new Map();
  const corners = new Set([12.5,37.5,62.5,87.5]);
  const options = largest.flatMap(slice => [...corners].map(corner => {
    const reach = Math.max(0, slice.length/2 - 1.5);
    const anchor = Math.max(slice.midpoint-reach, Math.min(slice.midpoint+reach, corner));
    return {slice,corner,anchor,distance:Math.abs(anchor-corner)};
  })).sort((a,b) => a.distance-b.distance || Math.abs(a.slice.midpoint-a.corner)-Math.abs(b.slice.midpoint-b.corner));
  for (const option of options) {
    if (option.distance > 10 || assigned.has(option.slice) || !corners.delete(option.corner)) continue;
    assigned.set(option.slice,option);
  }
  for (const slice of largest) {
    const {item,midpoint,color} = slice;
    if (assigned.has(slice)) {
      const {corner,anchor} = assigned.get(slice);
      const side = corner < 50 ? 1 : -1;
      const end = corner > 25 && corner < 75 ? 1 : -1;
      const angle = anchor * Math.PI / 50;
      const x = 68*Math.sin(angle), y = -68*Math.cos(angle);
      const {text} = fitName(item.name,76);
      placed.push({text,color,x:side*80,y:end*81,align:side>0?"end":"start",
        line:`M${72+x} ${72+y} L${72+side*Math.max(44,Math.abs(x)+6)} ${72+end*73} H${72+side*79}`});
      continue;
    }
    // A fifth slice or several on the same side can still use the centre.
    const angle = midpoint * Math.PI / 50;
    const dx = Math.sin(angle), dy = -Math.cos(angle);
    // Try nearby rows first. Don't move a label across the chart to make it fit.
    const rows = [0,-11,11,-22,22].sort((a,b) => Math.abs(a-22*dy)-Math.abs(b-22*dy));
    for (const y of rows) {
      if (Math.abs(y-22*dy) > 14 || placed.some(p => p.y === y)) continue;
      const half = Math.sqrt(38**2 - (Math.abs(y)+6)**2);
      const {text,width} = fitName(item.name, 2*half);
      if (!text || text === "…") continue;
      const x = dx * (half-width/2);
      placed.push({x,y,text,color,align:"middle",rotation:midpoint*3.6});
      break;
    }
  }
  return placed;
}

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

  getNumber(entityId, watts) {
    const entity = this.hass?.states?.[entityId];
    if (!entity?.state?.trim()) return null;
    const target = this.config.unit?.trim();
    if (isSwitchedLoad(entityId)) {
      if (entity.state === "off") return 0;
      if (entity.state !== "on" || !Number.isFinite(watts)) return null;
      return watts / powerUnits[target];
    }
    const value = Number(entity.state);
    if (!Number.isFinite(value) || value < 0) return null;
    const source = entity.attributes?.unit_of_measurement;
    if (!source || !target || source === target) return value;
    for (const units of [powerUnits,{Wh:1,kWh:1000,MWh:1e6}]) {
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

    const groups = new Map();
    const pieElements = [];
    let allKnownValue = 0;
    for (const item of entities) {
      const value = this.getNumber(item.entity, item.power_w);
      const name = item.name || this.hass?.states?.[item.entity]?.attributes?.friendly_name || item.entity;
      const group = item.group?.trim();
      allKnownValue += value ?? 0;
      if (!group) {
        pieElements.push({name, value});
        continue;
      }
      if (!groups.has(group)) {
        const slice = {name: group, value: null, parts: []};
        groups.set(group, slice);
        pieElements.push(slice);
      }
      const slice = groups.get(group);
      if (value === 0) continue;
      if (value !== null) slice.value = (slice.value ?? 0) + value;
      slice.parts.push(name + " " + this.formatValue(value));
    }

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
    for (const slice of groups.values()) {
      if (!slice.parts.length) slice.value = 0;
    }

    let offset = 0;
    // Keep a circle mounted even at zero so it can animate into or out of view.
    const slices = [...pieElements,remainder].map((item,index) => {
      const length = item.value > 0 && total > 0 ? item.value / total * 100 : 0;
      const gap = length >= 100 ? 0 : Math.min(.9,length / 3);
      const slice = {item,share:length,midpoint:offset+length/2,color:COLORS[index % COLORS.length],length:length-gap,start:offset+gap/2};
      offset += length;
      return slice;
    });
    const legend = slices.filter(({item}) => item.value !== 0);

    return html`
      <ha-card>
        <section class="card ${this.catalogPreview ? "preview" : ""}">
          <h2>${title}</h2>
          <div class="distribution">
            <svg class="chart" viewBox="-10 -17 164 178" role="img" aria-label="${title}">
              <circle class="track" cx="72" cy="72" r="57" fill="none" stroke-width="22"></circle>
              ${slices.map(({item,color,length,start}) => svg`
                <circle class="slice" cx="72" cy="72" r="57" fill="none" pathLength="100" stroke-width="22"
                  stroke="${color}" stroke-dasharray="${length} ${100-length}"
                  stroke-dashoffset="${-start}" transform="rotate(-90 72 72)">
                  ${item.value === 0 ? "" : svg`<title>${item.name}: ${this.formatValue(item.value)}</title>`}
                </circle>`)}
              ${labels(slices).map(({x,y,text,color,rotation,line,align}) => svg`
                <g class="callout" aria-hidden="true">
                  ${line ? svg`<path d="${line}" stroke="${color}" stroke-width="1.5" fill="none" stroke-linecap="round"/>`
                    : svg`<path fill="${color}" transform="rotate(${rotation} 72 72)" d="M72 23 l-4 8 h8 Z"/>`}
                  <text fill="color-mix(in srgb, currentColor 55%, ${color})" x="${72+x}" y="${72+y}" text-anchor="${align}" dominant-baseline="central">${text}</text>
                </g>`)}
            </svg>

            <ul class="legend">
              ${legend.map(({item,color}) => html`
                <li class="legend-row ${item.value > 0 ? "" : "inactive"}">
                  <span class="dot" style="background:${color}" aria-hidden="true"></span>
                  <span class="legend-name">${item.name}${item.parts
                    ? html` <small class="parts">(${item.parts.join(", ")})</small>` : ""}</span>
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
    if (config.entities.some(item=>item.group!==undefined && typeof item.group!=="string"))
      throw new Error("group must be a string.");
    if (config.unit!==undefined && typeof config.unit!=="string") throw new Error("unit must be a string.");
    if (config.decimal_places!==undefined &&
        (!Number.isInteger(config.decimal_places) || config.decimal_places<0 || config.decimal_places>100)) {
      throw new Error("decimal_places must be an integer from 0 to 100.");
    }

    try {
      const unit = pieUnit(config.entities, config.unit);
      const smallLoad = config.entities.some(item => isSwitchedLoad(item.entity));
      const precision = smallLoad ? ({kW:4, MW:7}[unit.trim()] ?? 1) : 0;
      this.config = {decimal_places:precision, ...config, unit};
    } catch (error) {
      throw new Error(translate(error.message, resolveLanguage(this.hass?.language)));
    }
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
      .chart { display:block; width:min(66%,172px); height:auto; margin-inline:auto; }
      .callout { pointer-events:none; fill:currentColor; font:600 10.5px system-ui, sans-serif; }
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
      .parts { color:var(--secondary-text-color,#566267); font-size:.92em; }
      .legend-value,.sum strong { font-variant-numeric:tabular-nums; }
      .legend-value { text-align:end; font-weight:600; }
      .sum { display:flex; flex-wrap:wrap; align-items:baseline; justify-content:space-between;
        gap:3px 8px; padding-top:10px; border-top:1px solid var(--divider-color,#e4e9e7);
        color:var(--secondary-text-color,#566267); font-size:12px; }
      .sum strong { color:var(--primary-text-color,#20252a); font-size:16px; }
      @container (min-width:420px) {
        .distribution { grid-template-columns:minmax(120px,38%) minmax(0,1fr); gap:16px; }
        .chart { width:min(100%,172px); }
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
