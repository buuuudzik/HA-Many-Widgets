import {LitElement,html,css,svg} from 'lit'
import {resolveLanguage,translate} from '../web/locale.mjs'
import {exampleGate,presenceHouseConfig,presenceHouseLocations} from '../web/presence-house-config.mjs'

const CARD_VERSION = "1.0.8";
const OUTDOOR_POSITIONS = ["front", "back", "garden"];
const MAX_FLOOR = 4;
const FLOOR_HEIGHT = 76;
const MEZZANINE_HEIGHT = 64;
const MIN_ZONE_HEIGHT = 56;
const STAIR_BAY_WIDTH = 50;
const HOUSE_X = 160;
const HOUSE_WIDTH = 240;
const ROOF_HEIGHT = 58;
const OUTDOOR_HEIGHT = 64;
const GATED_FRONT_HEIGHT = 116;

function isMezzanine(floor) {
  return typeof floor === "string" && floor.includes("-");
}

function stairPath(x, top, bottom, width, steps) {
  const verticalStep = (bottom - top) / steps;
  const horizontalStep = width / steps;
  const path = [`M ${x} ${bottom}`];
  for (let step = 1; step <= steps; step += 1) {
    path.push(`H ${x + horizontalStep * step}`);
    path.push(`V ${bottom - verticalStep * step}`);
  }
  return path.join(" ");
}

function mezzanineTopPath(x, top, width, height) {
  const landingY = top + height / 2;
  return `M ${x} ${landingY - 4} H ${x + width} V ${landingY + 4} H ${x} Z`;
}

function normalizeFloor(value) {
  if (value === "basement" || value === "cellar") return "basement";
  if (value === "ground") return 0;
  if (typeof value === "string" && /^\d+-\d+$/.test(value)) {
    const [lowerFloor, upperFloor] = value.split("-").map(Number);
    if (lowerFloor >= 0 && upperFloor <= MAX_FLOOR && upperFloor === lowerFloor + 1) {
      return `${lowerFloor}-${upperFloor}`;
    }
    return null;
  }
  if (typeof value === "string" && /^\d+$/.test(value)) value = Number(value);
  if (Number.isInteger(value) && value >= 0 && value <= MAX_FLOOR) return value;
  return null;
}

function floorPosition(floor) {
  if (floor === "basement") return -1;
  if (typeof floor === "string") {
    const [lowerFloor, upperFloor] = floor.split("-").map(Number);
    return (lowerFloor + upperFloor) / 2;
  }
  return floor;
}

function normalizeZones(zones) {
  if (!Array.isArray(zones) || zones.length === 0) {
    throw new Error("presence-house requires a non-empty zones list.");
  }

  const floors = new Set();
  const outdoorPositions = new Set();
  return zones.map((zone, index) => {
    if (!zone || typeof zone !== "object" || Array.isArray(zone)) {
      throw new Error(`Zone ${index + 1} must be a mapping.`);
    }

    const name = typeof zone.name === "string" && zone.name.trim()
      ? zone.name.trim()
      : typeof zone.label === "string" && zone.label.trim()
        ? zone.label.trim()
        : "";
    if (!name) throw new Error(`Zone ${index + 1} requires a name.`);

    const entityIds = Array.isArray(zone.entities) ? zone.entities : [zone.entity];
    const entities = [...new Set(entityIds.filter((entity) =>
      typeof entity === "string" && entity.trim()).map((entity) => entity.trim()))];
    if (!entities.length) throw new Error(`Zone "${name}" requires an entity or a non-empty entities list.`);
    const activeState = zone.active_state ?? "on";
    if (typeof activeState !== "string" || !activeState.trim() ||
      ["unknown", "unavailable"].includes(activeState.trim().toLowerCase())) {
      throw new Error(`Zone "${name}" requires a valid active_state.`);
    }

    const type = zone.type || (zone.position ? "outdoor" : "indoor");
    if (type === "outdoor") {
      if (!OUTDOOR_POSITIONS.includes(zone.position)) {
        throw new Error(`Outdoor zone "${name}" requires position: front, back or garden.`);
      }
      if (outdoorPositions.has(zone.position)) {
        throw new Error(`Outdoor position "${zone.position}" may appear only once.`);
      }
      outdoorPositions.add(zone.position);
      const gateEntity = typeof zone.gate_entity === "string" ? zone.gate_entity.trim() : "";
      if (zone.gate_entity != null && !gateEntity) {
        throw new Error(`Outdoor zone "${name}" has an invalid gate_entity.`);
      }
      if (gateEntity && zone.position !== "front") {
        throw new Error(`gate_entity can only be used in the front zone.`);
      }
      if (zone.gate_inverted != null && typeof zone.gate_inverted !== "boolean") {
        throw new Error(`Outdoor zone "${name}" requires gate_inverted to be true or false.`);
      }
      return {
        name,
        entities,
        activeState,
        type,
        position: zone.position,
        gateEntity,
        gateInverted: zone.gate_inverted ?? false,
      };
    }

    if (type !== "indoor") throw new Error(`Unknown zone type "${type}" in "${name}".`);
    const floor = normalizeFloor(zone.floor);
    if (floor === null) {
      throw new Error(`Zone "${name}" requires floor: basement, a number from 0 to ${MAX_FLOOR}, or a mezzanine such as "0-1".`);
    }
    if (floors.has(floor)) throw new Error(`Floor "${floor}" may appear only once.`);
    floors.add(floor);

    return { name, entities, activeState, type, floor };
  });
}

class PresenceHouse extends LitElement {
  static get properties() {
    return {
      hass: {},
      config: {},
    };
  }

  setConfig(config) {
    if (!config || typeof config !== "object" || Array.isArray(config)) {
      throw new Error("presence-house requires a card configuration.");
    }
    this.config = {
      title: typeof config.title === "string" ? config.title : undefined,
      zones: normalizeZones(config.zones),
    };
    this.requestUpdate();
  }

  t(key) {
    return translate(key,resolveLanguage(this.hass?.locale?.language || this.hass?.language));
  }

  getCardSize() {
    return 3;
  }

  get floors() {
    const floors = this.config.zones
      .filter((zone) => zone.type === "indoor")
      .map((zone) => zone.floor);
    return floors.sort((a, b) => floorPosition(b) - floorPosition(a));
  }

  presenceState(zone) {
    const states = zone.entities.map((entity) => this.hass?.states?.[entity]);
    if (states.some((state) => state?.state === zone.activeState)) return "present";
    if (states.some((state) => !state || typeof state.state !== "string" || !state.state.trim() ||
      ["unknown", "unavailable"].includes(state.state))) return "unknown";
    return "absent";
  }

  entityIssues() {
    const checkEntity = (zone, entity, description = "") => {
      const state = this.hass?.states?.[entity];
      if (!state) return [{ zone: `${zone.name}${description}`, entity, message: this.t("presenceMissingEntity") }];
      if (state.state === "unknown" || state.state === "unavailable") {
        return [{ zone: `${zone.name}${description}`, entity, message: `${this.t("presenceEntityState")} ${state.state}` }];
      }
      if (typeof state.state !== "string" || !state.state.trim()) {
        return [{ zone: `${zone.name}${description}`, entity, message: this.t("serverNoData") }];
      }
      return [];
    };
    return this.config.zones.flatMap((zone) => {
      const issues = zone.entities.flatMap((entity) => checkEntity(zone, entity));
      if (zone.gateEntity) {
        const gateIssues = checkEntity(zone, zone.gateEntity, ` · ${this.t("presenceGate")}`);
        if (gateIssues.length) return [...issues, ...gateIssues];
        const gateValue = this.hass?.states?.[zone.gateEntity]?.state;
        if (gateValue !== "on" && gateValue !== "off") {
          issues.push({
            zone: `${zone.name} · ${this.t("presenceGate")}`,
            entity: zone.gateEntity,
            message: `${this.t("presenceInvalidGate")} (${gateValue})`,
          });
        }
      }
      return issues;
    });
  }

  gateState(zone) {
    if (!zone.gateEntity) return null;
    const state = this.hass?.states?.[zone.gateEntity]?.state;
    if (state !== "on" && state !== "off") return "unknown";
    const isClosed = (state === "on") !== zone.gateInverted;
    return isClosed ? "closed" : "open";
  }

  renderZone(zone, x, y, width, height, className = "") {
    const state = this.presenceState(zone);
    const entities = zone.entities.join(", ");
    const stateLabel = this.t(state === "present" ? "presencePresent" : state === "absent" ? "presenceAbsent" : "serverNoData");
    const compactZone = className.includes("mezzanine-zone");
    const indoorZone = className.includes("indoor-zone");
    const hasGate = zone.type === "outdoor" && zone.position === "front" && zone.gateEntity;
    const zoneNameY = y + 17;
    const gateState = hasGate ? this.gateState(zone) : null;
    const gateLabel = this.t(gateState === "closed" ? "presenceGateClosed" : gateState === "open" ? "presenceGateOpen" : "serverNoData");
    const gateWidth = Math.min(64, width * 0.38);
    const gateHeight = 16;
    const gateX = x + width / 2 - gateWidth / 2;
    const gateY = y + height - 35;
    const drivewayTop = y + 27;
    return svg`
      <g class=${`presence-zone ${state} ${className}`} role="img" aria-label=${`${zone.name}: ${stateLabel}`}>
        <title>${zone.name}: ${stateLabel} · ${entities}</title>
        <rect x=${x} y=${y} width=${width} height=${height} rx="10"></rect>
        ${hasGate ? svg`
          <g class="front-access" role="img"
            aria-label=${`${this.t("presenceGate")}: ${gateLabel}`}>
            <path class="driveway" d=${`M ${x + width / 2 - 13} ${drivewayTop} L ${gateX - 6} ${gateY} H ${gateX + gateWidth + 6} L ${x + width / 2 + 13} ${drivewayTop} Z`}></path>
            <path class="driveway-edge" d=${`M ${x + width / 2 - 13} ${drivewayTop} L ${gateX - 6} ${gateY} M ${x + width / 2 + 13} ${drivewayTop} L ${gateX + gateWidth + 6} ${gateY}`}></path>
            <g class=${`gate gate-${gateState}`}>
              <title>${gateLabel} · ${zone.gateEntity}</title>
              <path class="gate-post" d=${`M ${gateX} ${gateY + gateHeight} V ${gateY} M ${gateX + gateWidth} ${gateY + gateHeight} V ${gateY}`}></path>
              ${gateState === "open" ? svg`
                <path class="gate-leaf" d=${`M ${gateX} ${gateY} L ${gateX + 9} ${gateY - 5} V ${gateY + gateHeight - 5} L ${gateX} ${gateY + gateHeight} Z`}></path>
                <path class="gate-leaf" d=${`M ${gateX + gateWidth} ${gateY} L ${gateX + gateWidth - 9} ${gateY - 5} V ${gateY + gateHeight - 5} L ${gateX + gateWidth} ${gateY + gateHeight} Z`}></path>
              ` : svg`
                <path class="gate-leaf" d=${`M ${gateX} ${gateY} H ${gateX + gateWidth} V ${gateY + gateHeight} H ${gateX} Z`}></path>
                <path class="gate-bars" d=${`M ${gateX + gateWidth / 6} ${gateY} V ${gateY + gateHeight} M ${gateX + gateWidth / 3} ${gateY} V ${gateY + gateHeight} M ${gateX + gateWidth / 2} ${gateY} V ${gateY + gateHeight} M ${gateX + gateWidth * 2 / 3} ${gateY} V ${gateY + gateHeight} M ${gateX + gateWidth * 5 / 6} ${gateY} V ${gateY + gateHeight}`}></path>
              `}
            </g>
          </g>
        ` : ""}
        <text class="zone-name" x=${indoorZone ? x + 12 : x + width / 2}
          y=${zoneNameY} text-anchor=${indoorZone ? "start" : "middle"}>${zone.name}</text>
        ${state === "present" && !hasGate ? svg`
          <g class="person-icon" transform=${compactZone
            ? `translate(${x + width - 25} ${y + height / 2 - 16}) scale(1.05)`
            : `translate(${x + width / 2 - 12} ${y + height / 2 - 18}) scale(1.15)`}>
            <circle cx="13" cy="5" r="4"></circle>
            <path class="person-body" d="M 7 10 C 4 10 2 12.5 2 16 V 24 C 2 27 6 27 6 24 V 17 H 7 V 25 H 9 V 35 C 9 39 13 39 13 35 V 26 H 15 V 35 C 15 39 19 39 19 35 V 17 H 20 V 24 C 20 27 24 27 24 24 V 16 C 24 12.5 22 10 19 10 Z"></path>
          </g>
        ` : ""}
      </g>
    `;
  }

  renderHouse() {
    const floors = this.floors;
    const outdoorZones = this.config.zones.filter((zone) => zone.type === "outdoor")
      .sort((a, b) => OUTDOOR_POSITIONS.indexOf(a.position) - OUTDOOR_POSITIONS.indexOf(b.position));
    const houseTop = ROOF_HEIGHT + 22;
    let floorOffset = 0;
    const floorRows = floors.map((floor) => {
      const row = {
        floor,
        top: houseTop + floorOffset,
        height: isMezzanine(floor) ? MEZZANINE_HEIGHT : FLOOR_HEIGHT,
      };
      floorOffset += row.height;
      return row;
    });
    const houseHeight = floorOffset;
    const basementRow = floorRows.find((row) => row.floor === "basement");
    const groundY = basementRow?.top ?? houseTop + houseHeight;
    const frontZone = outdoorZones.find((zone) => zone.position === "front");
    const hasFrontAccess = Boolean(frontZone?.gateEntity);
    const outdoorTop = houseTop + houseHeight + 20;
    const outdoorHeight = hasFrontAccess ? GATED_FRONT_HEIGHT : OUTDOOR_HEIGHT;
    const outdoorRowHeight = outdoorZones.length ? outdoorHeight + 20 : 0;
    const width = 560;
    const height = outdoorTop + outdoorRowHeight + 12;

    return svg`
      <svg class="house-drawing" viewBox=${`0 0 ${width} ${height}`}
        role="group" aria-label=${this.t("presenceDrawing")}>
        ${floors.length ? svg`<g class="building">
          <path class="roof" d=${`M ${HOUSE_X - 20} ${houseTop} L ${HOUSE_X + HOUSE_WIDTH / 2} 18 L ${HOUSE_X + HOUSE_WIDTH + 20} ${houseTop} Z`}></path>
          <path class="chimney" d=${`M ${HOUSE_X + HOUSE_WIDTH - 48} ${houseTop - 30} V ${houseTop - 4} H ${HOUSE_X + HOUSE_WIDTH - 24} V ${houseTop - 38} Z`}></path>
          <rect class="house-body" x=${HOUSE_X} y=${houseTop} width=${HOUSE_WIDTH} height=${houseHeight}></rect>
          <path class="foundation" d=${`M ${HOUSE_X - 5} ${houseTop + houseHeight} H ${HOUSE_X + HOUSE_WIDTH + 5}`}></path>
          ${floorRows.map((row, index) => {
            const { floor, top, height: rowHeight } = row;
            const zone = this.config.zones.find((item) => item.type === "indoor" && item.floor === floor);
            const mezzanine = isMezzanine(floor);
            const zoneHeight = mezzanine ? MIN_ZONE_HEIGHT : 60;
            const zoneWidth = mezzanine ? 110 : 180;
            const zoneX = mezzanine
              ? HOUSE_X + HOUSE_WIDTH - STAIR_BAY_WIDTH - zoneWidth
              : HOUSE_X + 10;
            const zoneY = top + (rowHeight - zoneHeight) / 2;
            return svg`
              <g class="floor-level">
                ${index > 0 ? svg`<line class="floor-divider" x1=${HOUSE_X} y1=${top} x2=${HOUSE_X + HOUSE_WIDTH} y2=${top}></line>` : ""}
                ${zone ? this.renderZone(zone, zoneX, zoneY, zoneWidth, zoneHeight,
                  `${floor === "basement" ? "basement-zone " : ""}indoor-zone${mezzanine ? " mezzanine-zone" : ""}`) : ""}
              </g>
            `;
          })}
          ${floorRows.filter((row) => isMezzanine(row.floor)).map((row) => svg`
            <path class="mezzanine-landing" d=${mezzanineTopPath(
              HOUSE_X + HOUSE_WIDTH - STAIR_BAY_WIDTH,
              row.top,
              STAIR_BAY_WIDTH,
              row.height,
            )}></path>
          `)}
          ${floorRows.slice(0, -1).map((row, index) => {
            const nextRow = floorRows[index + 1];
            const top = row.top + row.height / 2;
            const bottom = nextRow.top + nextRow.height / 2;
            const x = HOUSE_X + HOUSE_WIDTH - STAIR_BAY_WIDTH;
            return svg`
              <g class="staircase" aria-label=${this.t("presenceStairs")}>
                <path class="stair-stringer" d=${`M ${x + 2} ${bottom - 2} L ${x + 43} ${top + 2} M ${x + 8} ${bottom - 2} L ${x + 49} ${top + 2}`}></path>
                <path class="stair-treads" d=${stairPath(x + 7, top + 5, bottom - 5, STAIR_BAY_WIDTH - 14, 6)}></path>
              </g>
            `;
          })}
          ${svg`<path class="ground-line" d=${`M 20 ${groundY} H ${HOUSE_X} M ${HOUSE_X + HOUSE_WIDTH} ${groundY} H ${width - 20}`}></path>`}
        </g>` : ""}
        ${outdoorZones.map((zone, index) => {
          const gap = 12;
          const cardWidth = (width - 40 - gap * (outdoorZones.length - 1)) / outdoorZones.length;
          return this.renderZone(zone, 20 + index * (cardWidth + gap), outdoorTop, cardWidth, outdoorHeight, "outdoor-zone");
        })}
      </svg>
    `;
  }

  render() {
    if (!this.config) return html``;
    const issues = this.hass ? this.entityIssues() : [];
    return html`
      <ha-card>
        <div class="card">
          <h2>${this.config.title ?? this.t("presence-house")}</h2>
          ${this.hass ? this.renderHouse() : html`<p class="loading" role="status">${this.t("presenceLoading")}</p>`}
          ${issues.length ? html`
            <section class="issues" aria-label=${this.t("presenceIssues")} role="alert">
              <ul>${issues.map((issue) => html`<li><strong>${issue.zone}</strong> · <code>${issue.entity}</code>: ${issue.message}</li>`)}</ul>
              <div class="legend" aria-label=${this.t("presenceLegend")}>
                <span class="present"><i class="person-mark">●</i> ${this.t("presencePresent")}</span>
                <span class="absent"><i>●</i> ${this.t("presenceAbsent")}</span>
                <span class="unknown"><i>!</i> ${this.t("serverNoData")}</span>
              </div>
            </section>
          ` : ""}
        </div>
      </ha-card>
    `;
  }

  static get styles() {
    return css`
      :host { display: block; }
      .card { padding: 16px; }
      h2 { margin: 0 0 12px; color: var(--primary-text-color); font-size: 1.2em; }
      .house-drawing { display: block; width: 100%; height: auto; overflow: visible; }
      .roof { fill: var(--secondary-background-color, #e8e8e8); stroke: var(--divider-color, #888); stroke-width: 2; stroke-linejoin: round; }
      .chimney { fill: var(--secondary-background-color, #d7d7d7); stroke: var(--divider-color, #888); stroke-width: 2; stroke-linejoin: round; }
      .house-body { fill: color-mix(in srgb, var(--secondary-background-color, #fff) 48%, var(--card-background-color, #fff)); stroke: var(--divider-color, #888); stroke-width: 2; }
      .floor-divider, .ground-line, .foundation { fill: none; stroke: var(--divider-color, #888); stroke-width: 2; }
      .foundation { stroke-width: 3; stroke-linecap: round; }
      .stair-stringer { fill: none; stroke: var(--divider-color, #999); stroke-width: 2; stroke-linecap: round; }
      .stair-treads { fill: none; stroke: var(--divider-color, #777); stroke-width: 1.6; stroke-linecap: square; stroke-linejoin: round; }
      .mezzanine-landing { fill: color-mix(in srgb, var(--secondary-background-color, #888) 50%, var(--card-background-color, #fff)); stroke: var(--divider-color, #999); stroke-width: 1.5; }
      .front-access .driveway { fill: color-mix(in srgb, var(--secondary-background-color, #888) 32%, var(--card-background-color, #fff)); stroke: none; }
      .front-access .driveway-edge { fill: none; stroke: var(--divider-color, #aaa); stroke-width: 1.25; stroke-dasharray: 3 3; }
      .front-access .gate-post { fill: none; stroke: var(--primary-text-color, #444); stroke-width: 3.5; stroke-linecap: round; }
      .front-access .gate-leaf { fill: var(--secondary-background-color, #ddd); stroke: var(--divider-color, #777); stroke-width: 2; stroke-linejoin: round; }
      .front-access .gate-bars { fill: none; stroke: var(--divider-color, #777); stroke-width: 1.5; }
      .gate-open .gate-leaf { fill: color-mix(in srgb, var(--success-color, #188038) 24%, var(--card-background-color, #fff)); }
      .gate-unknown .gate-leaf { fill: color-mix(in srgb, var(--warning-color, #b77900) 30%, var(--card-background-color, #fff)); stroke: var(--warning-color, #b77900); stroke-dasharray: 4 3; }
      .gate-unknown .gate-bars { stroke: var(--warning-color, #b77900); stroke-dasharray: 3 2; }
      .presence-zone rect { fill: var(--secondary-background-color, #f3f3f3); stroke: var(--divider-color, #999); stroke-width: 1.5; }
      .presence-zone .zone-name { fill: var(--primary-text-color, #222); font-size: 14px; font-weight: 650; letter-spacing: .15px; }
      .presence-zone .person-icon { fill: var(--success-color, #188038); stroke: var(--success-color, #188038); stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
      .presence-zone .person-icon circle { fill: var(--success-color, #188038); stroke: none; }
      .presence-zone .person-icon .person-body { fill: var(--success-color, #188038); stroke: none; }
      .presence-zone.present rect { fill: color-mix(in srgb, var(--success-color, #188038) 12%, var(--card-background-color, #fff)); stroke: var(--success-color, #188038); }
      .presence-zone.absent rect { opacity: .68; }
      .presence-zone.unknown rect { fill: color-mix(in srgb, var(--warning-color, #b77900) 12%, var(--card-background-color, #fff)); stroke: var(--warning-color, #b77900); }
      .basement-zone rect { fill: color-mix(in srgb, var(--secondary-background-color, #888) 20%, var(--card-background-color, #fff)); }
      .mezzanine-zone rect { fill: color-mix(in srgb, var(--secondary-background-color, #888) 24%, var(--card-background-color, #fff)); stroke: var(--divider-color, #999); }
      .issues { margin-top: 8px; padding: 8px 10px; border-radius: 8px; background: color-mix(in srgb, var(--warning-color, #b77900) 10%, var(--card-background-color, #fff)); color: var(--primary-text-color); font-size: .8em; }
      .issues ul { margin: 0; padding-left: 18px; }
      .issues li + li { margin-top: 4px; }
      .issues code { overflow-wrap: anywhere; }
      .legend { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 8px; color: var(--secondary-text-color, #666); }
      .legend span { display: inline-flex; align-items: center; gap: 4px; }
      .legend i { color: var(--secondary-text-color, #888); font-style: normal; font-weight: 700; }
      .legend .present i { color: var(--success-color, #188038); }
      .legend .unknown i { color: var(--warning-color, #b77900); }
      .loading { margin: 8px 0; color: var(--secondary-text-color, #666); font-size: .85em; }
    `;
  }

  static getStubConfig() {
    return presenceHouseConfig([...presenceHouseLocations.map(({entity}) => entity),exampleGate],"en");
  }
}

if (!customElements.get("presence-house")) customElements.define("presence-house",PresenceHouse);
window.customCards ??= [];
if (!window.customCards.some(card => card.type === "presence-house")) {
  window.customCards.push({
    type:"presence-house",
    name:"Presence House",
    description:"Show live presence across floors and outdoor zones.",
  });
}
console.info(`%cPresenceHouse v${CARD_VERSION} loaded`,"color: #03a9f4; font-weight: bold;");
