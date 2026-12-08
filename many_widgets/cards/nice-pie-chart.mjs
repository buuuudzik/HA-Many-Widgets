import {
  LitElement,
  html,
  css,
  svg,
} from "lit";

import {resolveLanguage,translate} from "../web/locale.mjs";

const CARD_VERSION = "1.0.1";

// główna karta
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

  polarToCartesian(cx, cy, r, angleDeg) {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return {
      x: cx + r * Math.cos(rad),
      y: cy + r * Math.sin(rad),
    };
  }

  describeArc(cx, cy, r, startAngle, endAngle) {
    if (endAngle-startAngle >= 360) return `M ${cx} ${cy-r} a ${r} ${r} 0 1 1 0 ${2*r} a ${r} ${r} 0 1 1 0 ${-2*r} Z`;
    const start = this.polarToCartesian(cx, cy, r, endAngle);
    const end = this.polarToCartesian(cx, cy, r, startAngle);

    const largeArcFlag = endAngle - startAngle <= 180 ? "0" : "1";

    return `
    M ${cx} ${cy}
    L ${start.x} ${start.y}
    A ${r} ${r} 0 ${largeArcFlag} 0 ${end.x} ${end.y}
    Z
  `;
  }

  getLabelPosition(cx, cy, r, startAngle, endAngle) {
    const midAngle = (startAngle + endAngle) / 2;
    const rad = ((midAngle - 90) * Math.PI) / 180;

    return {
      x: cx + r * 0.6 * Math.cos(rad),
      y: cy + r * 0.6 * Math.sin(rad),
    };
  }

  shortLabel(text, max = 10) {
    if (!text) return "";
    return text.length > max ? text.slice(0, max - 1) + "…" : text;
  }

  render() {
    const { entities = [], sum, unit = "" } = this.config;
    const language=resolveLanguage(this.hass?.locale?.language || this.hass?.language);
    const sumTitle=this.config.sumTitle || translate('total',language);

    let currentAngle = 0;

    const size = 160;
    const center = size / 2;
    const radius = center - 4;

    const colors = [
      "#4caf50",
      "#2196f3",
      "#ff9800",
      "#e91e63",
      "#9c27b0",
      "#009688",
    ];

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
    const unknownValue = Math.max(0, total - allKnownValue);
    if (unknownValue > 0) {
      pieElements.push({
        name: this.config.unknownTitle || translate('other',language),
        value: unknownValue,
        entity: "unknown",
      });
    }

    return html`
      <ha-card>
        <div class="card">
          <div class="title">${this.config.title || "Nice Pie Chart"}</div>

          <svg width="${this.catalogPreview ? 106 : size}" height="${this.catalogPreview ? 106 : size}" viewBox="0 0 ${size} ${size}">
            ${pieElements.map((item, index) => {
              const { value } = item;
              if (value <= 0 || total <= 0) return null;

              const angle = (value / total) * 360;
              const startAngle = currentAngle;
              const endAngle = currentAngle + angle;

              currentAngle += angle;

              const labelPos = this.getLabelPosition(
                center,
                center,
                radius,
                startAngle,
                endAngle,
              );

              return svg`
              <path
                d="${this.describeArc(
                  center,
                  center,
                  radius,
                  startAngle,
                  endAngle,
                )}"
                fill="${colors[index % colors.length]}"
              >
                <title>${item.name || item.entity}: ${value}${unit}</title>
              </path>

              ${
                value / total > 0.05
                  ? svg`
      <text
        x="${labelPos.x}"
        y="${labelPos.y}"
        text-anchor="middle"
        dominant-baseline="middle"
        fill="#fff"
        font-weight="bold"
        style="pointer-events:none;"
      >
        <tspan
          x="${labelPos.x}"
          dy="-2"
          font-size="11"
        >
          ${this.formatValue(value)}
        </tspan>

        <tspan
          x="${labelPos.x}"
          dy="12"
          font-size="9"
          opacity="0.85"
          font-weight="normal"
        >
          ${this.shortLabel(item.name)}
        </tspan>
      </text>
    `
                  : null
              }
            `;
            })}
          </svg>

          <div class="legend">
            ${pieElements.map((item, index) => {
              const value = item.value;
              return html`
                <div class="legend-row">
                  <span
                    class="dot"
                    style="background:${colors[index % colors.length]}"
                  ></span>
                  <span>
                    ${item.name || item.entity}: ${this.formatValue(value)}
                  </span>
                </div>
              `;
            })}
          </div>

          <div class="sum">${sumTitle}: ${this.formatValue(total)}</div>
        </div>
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
      .card {
        padding: 12px;
        text-align: center;
      }

      .title {
        font-weight: bold;
        margin-bottom: 8px;
      }

      svg {
        margin: 8px auto;
        display: block;
      }

      .legend {
        text-align: left;
        margin-top: 8px;
      }

      .legend-row {
        display: flex;
        align-items: center;
        font-size: 12px;
        margin-bottom: 4px;
      }

      .dot {
        width: 10px;
        height: 10px;
        border-radius: 50%;
        margin-right: 6px;
        flex-shrink: 0;
      }

      .sum {
        margin-top: 6px;
        font-weight: bold;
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
