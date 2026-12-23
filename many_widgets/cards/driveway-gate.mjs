import { LitElement, html, svg, css } from 'lit'
import { resolveLanguage, translate } from '../web/locale.mjs'
import { gateCommand } from '../web/gate-config.mjs'

/*! Static gate artwork adapted from AutoEntry.
MIT License

Copyright (c) 2026 slawomir.budzynski

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
function landscape() {
  const tree = (x, y, k) =>
    svg`<g transform="translate(${x} ${y}) scale(${k})"><path d="M0 0v-37" stroke="#688981" stroke-width="3"/><path d="M0-65C-5-65-17-20-9-13Q0-6 9-13C17-20 5-65 0-65" fill="#70b6a4"/><path d="M0-60V-10Q15-9 10-29Z" fill="#49988b"/></g>`;
  return svg`<path fill="#def2f6" d="M0 0h320v132H0z"/><circle cx="247" cy="27" r="15" fill="#ffda91"/>
    <path fill="#fff" opacity=".8" d="M41 25a8 8 0 0 1 8-7 12 12 0 0 1 22 2 7 7 0 0 1 8 5Zm136-8a6 6 0 0 1 6-5 9 9 0 0 1 16 2q6-1 7 3Z"/>
    <path fill="#b9dfe0" d="M0 60Q50 20 130 52T320 33V110H0Z"/><path fill="#96cec0" d="M0 50Q105 80 192 48T320 66V110H0Z"/>
    <path fill="#c1dfc5" d="M0 74h320v58H0Z"/><path fill="#f3f0e5" d="M147 74h26l75 58H72Z"/>
    ${tree(13, 96, 1.12)}${tree(30, 91, 0.76)}${tree(302, 93, 1.22)}${tree(281, 91, 0.67)}
    <path fill="#6ab39a" d="M0 105V78q10-14 22-4 14-16 31 1 22-8 26 15v15Zm320 0V70q-12-10-24 0-17-9-25 7-25-3-27 21v7Z"/>`;
}

function gateScene() {
      const leaf = svg`<path d="M46 57Q100 36 158 35V109H46Z" fill="#c1e6e9" fill-opacity=".72"/>
      ${Array.from({ length: 10 }, (_, i) => svg`<path d="M${55 + i * 10.4} ${35 + 19 * (1 - i / 10) ** 2}V106" stroke="#1b7c82" stroke-width="5"/>`)}
      <path d="M46 57Q100 36 158 35V109H46ZM46 99H158" stroke="#203f4b" fill="none" stroke-width="4" stroke-linejoin="round"/>`;
  return html`<svg class="scene" aria-hidden="true" viewBox="0 0 320 132">
    ${landscape()}
    <ellipse cx="160" cy="113" rx="142" ry="5" fill="#244d55" opacity=".13"/>
    ${[36,284].map(x => svg`<g transform="translate(${x} 0)"><rect x="-9" y="36" width="18" height="77" rx="1" fill="#405867"/><path fill="#293d4b" d="M3 36h6v77H3z"/><rect x="-11" y="32" width="22" height="6" rx="2" fill="#243d4a"/><rect x="-6" y="43" width="11" height="4" rx="2" fill="#ffcd75"/></g>`)}
    ${leaf}<g transform="translate(320 0) scale(-1 1)">${leaf}</g>
  </svg>`
}

const scene = gateScene()
export class DrivewayGate extends LitElement {
  static properties = { hass: {}, config: {}, pending: {state:true}, notice: {state:true} }

  setConfig(config) {
    gateCommand(config.entity)
    this.config = config
    this.notice = ''
  }

  getCardSize() { return 5 }

  get available() {
    const state = this.hass?.states?.[this.config.entity]
    // A button that has never been pressed may have the state "unknown".
    return !!state && state.state !== 'unavailable' && typeof this.hass.callService === 'function'
  }

  async pulse() {
    if (this.pending || !this.available) return
    const {entity} = this.config
    const {domain, service} = gateCommand(entity)
    this.pending = true
    this.notice = ''
    clearTimeout(this.timer)
    try {
      await this.hass.callService(domain, service, {entity_id:entity})
      if (this.config.entity === entity) this.notice = this.hass.gateDemo ? 'gateSimulated' : 'jura_sent'
    } catch {
      if (this.config.entity === entity) this.notice = 'kettleError'
    } finally {
      this.pending = false
      this.timer = setTimeout(() => { this.notice = '' }, 2200)
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback()
    clearTimeout(this.timer)
    this.notice = ''
  }

  render() {
    if (!this.config) return html``
    const lang = resolveLanguage(this.hass?.locale?.language || this.hass?.language)
    const t = key => translate(key,lang)
    const label = t('gateStep')
    return html`<ha-card>
      <h2><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M2 21V5h3v16m14 0V5h3v16M5 9h14M5 18h14M9 10v8m3-8v8m3-8v8"/></svg>
        ${this.config.title || this.config.name || t('driveway-gate')}</h2>
      <div class=${this.config.grayscale === false ? "color" : "muted"}>${scene}</div>
      <button type="button" aria-label=${label} ?disabled=${!this.available || this.pending} @click=${this.pulse}>
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M2 12h5l3-8 4 16 3-8h5"/></svg>
        <span aria-live="polite">${!this.available ? t('gateUnavailable') : this.pending ? '…' : label}</span>
      </button>
      ${this.notice ? html`<small role="status">${t(this.notice)}</small>` : ''}
    </ha-card>`
  }

  static styles = css`
    :host {display:block}
    ha-card {display:grid;gap:12px;padding:17px;color:var(--primary-text-color,#193544);
      background:var(--ha-card-background,var(--card-background-color,#fff));
      border-radius:var(--ha-card-border-radius,14px);font:14px/1.4 system-ui}
    h2,button {display:flex;align-items:center;gap:7px;overflow-wrap:anywhere}
    h2 {margin:0;font:700 17px/1.25 system-ui;letter-spacing:-.3px}
    h2 svg {color:#079b88}
    h2 svg,button svg {width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8;flex:none;stroke-linecap:round;stroke-linejoin:round}
    .muted .scene {filter:grayscale(1);opacity:.74}
    .scene {display:block;width:100%;max-height:164px;border-radius:14px;background:#def2f6}
    button {border:0;border-radius:12px;min-height:44px;padding:10px 7px;justify-content:center;
      color:white;background:#007769;font:650 13px/1.4 system-ui;cursor:pointer}
    button:enabled:hover {filter:brightness(.93)}
    button:enabled:active {transform:scale(.985)}
    button:disabled {opacity:.65;cursor:default}
    small {text-align:center}
  `
}

if (!customElements.get('driveway-gate')) customElements.define('driveway-gate',DrivewayGate)
