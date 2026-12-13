import {LitElement,css,html,nothing} from 'lit'
import {ref} from 'lit/directives/ref.js'
import qrcode from 'qrcode-generator'
import {resolveLanguage,translate} from '../web/locale.mjs'
import {wifiExample,wifiShareConfig} from '../web/wifi-share-config.mjs'

const escapeWifi = value => value.replace(/[\\;,:"]/g,character => '\\'+character)

export function wifiPayload({ssid,password}) {
  return `WIFI:T:${password?'WPA':'nopass'};S:${escapeWifi(ssid)};${password?'P:'+escapeWifi(password)+';':''};`
}

export function wifiQr(config) {
  const qr = qrcode(0,'M')
  const original = qrcode.stringToBytes
  try {
    qrcode.stringToBytes = value => new TextEncoder().encode(value)
    qr.addData(wifiPayload(config),'Byte')
  } finally { qrcode.stringToBytes = original }
  qr.make()
  return qr
}

class WifiShare extends LitElement {
  static properties = {hass:{},config:{state:true},revealed:{state:true},qr:{state:true},status:{state:true}}

  static getStubConfig() { return {...wifiExample} }
  getCardSize() { return 2 }
  getGridOptions() { return {columns:6,rows:2,min_columns:3,min_rows:2} }

  setConfig(config) {
    const next = wifiShareConfig(config)
    this.renderRoot?.querySelector('dialog')?.close()
    this.clearDetails()
    this.config = next
  }

  disconnectedCallback() {
    this.renderRoot?.querySelector('dialog')?.close()
    this.clearDetails()
    super.disconnectedCallback()
  }

  clearDetails() {
    this.revealed = false
    this.qr = undefined
    this.status = ''
  }

  text(key) {
    return translate(key,resolveLanguage(this.hass?.locale?.language || this.hass?.language))
  }

  async showDetails() {
    if (this.revealed || !this.config) return
    this.revealed = true
    if (this.config.show_qr) {
      try { this.qr = wifiQr(this.config) }
      catch { this.qr = null }
    }
    await this.updateComplete
    const dialog = this.renderRoot.querySelector('dialog')
    if (this.isConnected && this.revealed && !dialog.open) dialog.showModal()
  }

  closeDetails() {
    this.renderRoot.querySelector('dialog').close()
    this.clearDetails()
  }

  drawQr(canvas) {
    if (!canvas || !this.qr) return
    const modules = this.qr.getModuleCount()
    const scale = 5
    const margin = 4
    canvas.width = canvas.height = (modules+2*margin)*scale
    const context = canvas.getContext('2d')
    context.fillStyle = '#fff'
    context.fillRect(0,0,canvas.width,canvas.height)
    context.fillStyle = '#000'
    for (let row=0; row<modules; row++) {
      for (let column=0; column<modules; column++) {
        if (this.qr.isDark(row,column)) context.fillRect((column+margin)*scale,(row+margin)*scale,scale,scale)
      }
    }
  }

  async copy(kind) {
    const config = this.config
    const {ssid,password,notes} = config
    const text = kind === 'all' ? [
      this.text('wifiSsid')+': '+ssid,
      this.text('wifiPassword')+': '+(password || this.text('wifiOpen')),
      ...(notes ? [this.text('wifiNotes')+': '+notes] : []),
    ].join('\n') : config[kind]
    const field = this.renderRoot.querySelector('.manual-copy')
    field.hidden = true
    field.value = ''
    try {
      if (!navigator.clipboard?.writeText) throw new Error()
      await navigator.clipboard.writeText(text)
      if (this.config === config && this.revealed) this.status = this.text('wifiCopied')
    } catch {
      if (this.config !== config || !this.revealed) return
      field.hidden = false
      field.value = text
      field.focus()
      field.select()
      let copied = false
      try { copied = document.execCommand?.('copy') } catch {}
      if (copied) {
        field.value = ''
        field.hidden = true
        this.renderRoot.querySelector('[data-copy="'+kind+'"]').focus()
        this.status = this.text('wifiCopied')
      } else {
        this.status = this.text('wifiManualCopy')
      }
    }
  }

  render() {
    if (!this.config) return nothing
    const {ssid,password,notes,name} = this.config
    const t = key => this.text(key)
    return html`<ha-card>
      <button class="network" type="button" aria-haspopup="dialog" @click=${this.showDetails}>
        <ha-icon icon="mdi:wifi" aria-hidden="true"></ha-icon>
        <span><strong>${name || ssid}</strong>
          <small>${name ? ssid : t('wifiShow')}</small></span>
        <span class="chevron" aria-hidden="true">›</span>
      </button>
    </ha-card>
    <dialog aria-labelledby="wifi-title" @cancel=${event => {event.preventDefault();this.closeDetails()}}>
      ${this.revealed ? html`
        <header><h2 id="wifi-title">${name || t('wifi-share')}</h2>
          <button type="button" class="close" autofocus aria-label=${t('close')} @click=${this.closeDetails}>×</button></header>
        <div class="details">
          <div class="credentials">
            <section><h3>${t('wifiSsid')}</h3><div class="value">${ssid}</div>
              <button type="button" data-copy="ssid" @click=${()=>this.copy('ssid')}>${t('wifiCopySsid')}</button></section>
            <section><h3>${t('wifiPassword')}</h3><div class="value">${password || t('wifiOpen')}</div>
              ${password ? html`<button type="button" data-copy="password" @click=${()=>this.copy('password')}>${t('wifiCopyPassword')}</button>` : nothing}</section>
            ${notes ? html`<section><h3>${t('wifiNotes')}</h3><div class="notes">${notes}</div></section>` : nothing}
          </div>
          ${this.qr ? html`<figure><canvas role="img" aria-label=${t('wifiQr')} ${ref(this.drawQr)}></canvas><figcaption>${t('wifiScan')}</figcaption></figure>` :
            this.qr === null ? html`<p>${t('wifiQrError')}</p>` : nothing}
        </div>
        <footer><button type="button" class="primary" data-copy="all" @click=${()=>this.copy('all')}>${t('wifiCopyAll')}</button>
          <span role="status">${this.status}</span></footer>
        <textarea class="manual-copy" hidden readonly aria-label=${t('wifiManualCopy')}></textarea>` : nothing}
    </dialog>`
  }

  static styles = css`
    :host { display:block; height:100%; }
    ha-card { display:block; box-sizing:border-box; height:100%; }
    button,textarea { font:inherit; }
    button { cursor:pointer; color:inherit; border:1px solid var(--divider-color,#d7dde4); background:transparent;
      border-radius:10px; padding:8px 12px; }
    button:focus-visible { outline:2px solid var(--primary-color,#1565c0); outline-offset:2px; }
    .network { width:100%; height:100%; min-height:72px; border:0; display:grid; grid-template-columns:auto minmax(0,1fr) auto;
      align-items:center; gap:12px; padding:12px 16px; text-align:start; }
    .network:focus-visible { outline-offset:-3px; }
    ha-icon { color:var(--primary-color,#1565c0); padding:9px; border-radius:50%;
      background:color-mix(in srgb,var(--primary-color,#1565c0) 12%,transparent); }
    strong,small { display:block; overflow-wrap:anywhere; }
    small,figcaption { color:var(--secondary-text-color,#59636e); }
    .chevron,.close { font-size:24px; }
    dialog { box-sizing:border-box; width:min(660px,calc(100% - 24px)); max-height:calc(100% - 24px);
      border:1px solid var(--divider-color,#d7dde4); border-radius:18px; padding:clamp(16px,4vw,28px);
      color:var(--primary-text-color,#17212b); background:var(--card-background-color,#fff); }
    dialog::backdrop { background:#09121cb8; }
    header,footer { display:flex; align-items:center; gap:12px; flex-wrap:wrap; }
    header { justify-content:space-between; margin-bottom:16px; }
    h2 { font-size:22px; margin:0; overflow-wrap:anywhere; min-width:0; }
    .close { line-height:1; }
    .details { display:flex; flex-wrap:wrap; gap:16px 24px; }
    .credentials { flex:1 1 240px; min-width:0; display:grid; gap:14px; }
    section { padding:12px; border:1px solid var(--divider-color,#d7dde4); border-radius:10px; }
    h3 { font-size:13px; margin:0 0 6px; color:var(--secondary-text-color,#59636e); }
    .value,.notes { overflow-wrap:anywhere; white-space:pre-wrap; unicode-bidi:plaintext; }
    .value { font-family:monospace; font-size:17px; }
    section button { margin-top:10px; }
    figure { flex:1 1 180px; margin:0; align-self:center; text-align:center; }
    canvas { display:block; max-width:100%; height:auto; margin:0 auto 8px; image-rendering:pixelated; }
    footer { margin-top:18px; }
    .primary { background:var(--primary-color,#1565c0); color:var(--text-primary-color,#fff); border:0; }
    textarea { box-sizing:border-box; width:100%; margin-top:12px; color:inherit; background:transparent; }
  `
}

if (!customElements.get('wifi-share')) {
  customElements.define('wifi-share',WifiShare)
  window.customCards ??= []
  window.customCards.push({type:'wifi-share',name:'Wi-Fi Share',description:'Share Wi-Fi credentials and a connection QR code.'})
}
