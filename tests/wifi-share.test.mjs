import {test} from 'node:test'
import assert from 'node:assert/strict'
import {widgets,widgetYaml} from '../many_widgets/web/catalog.mjs'
import {parseWidgetYaml} from '../many_widgets/tools/yaml-config.mjs'

let Card
globalThis.customElements = {get:()=>undefined,define:(_,element)=>{Card=element}}
globalThis.window = {}
const {wifiPayload,wifiQr} = await import('../many_widgets/cards/wifi-share.mjs')

const credentials = {ssid:'Goście; E: "A", B',password:' x;:,\\y" ',notes:'Pierwszy wiersz\nDrugi wiersz'}

test('Wi-Fi YAML preserves special characters, whitespace, notes and the QR toggle',()=>{
  const widget=widgets.find(({id})=>id==='wifi-share')
  const config=parseWidgetYaml(widgetYaml(widget,[],{...credentials,show_qr:false}),widget.type)
  assert.deepEqual(config,{type:widget.type,...credentials,show_qr:false})
  assert.throws(()=>widgetYaml(widget,[],{ssid:'  '}),/wifiInvalid/)
})

test('Wi-Fi QR escapes credentials, supports Unicode and encodes open networks',()=>{
  assert.equal(wifiPayload(credentials),String.raw`WIFI:T:WPA;S:Goście\; E\: \"A\"\, B;P: x\;\:\,\\y\" ;;`)
  assert.equal(wifiPayload({ssid:'Guests',password:''}),'WIFI:T:nopass;S:Guests;;')
  const qr = wifiQr(credentials)
  assert.ok(qr.getModuleCount() >= 21)
  assert.equal(qr.isDark(0,0),true)
  assert.equal(qr.isDark(1,1),false)
})

function renderText(template) {
  if (!template?.strings) return typeof template==='string' ? template : ''
  return template.strings.join(' ')+template.values.map(renderText).join(' ')
}

test('Closed card keeps credentials out of its rendered template',()=>{
  const card=new Card()
  card.setConfig(credentials)
  assert.ok(renderText(card.render()).includes(credentials.ssid))
  assert.ok(!renderText(card.render()).includes(credentials.password))
  assert.ok(!renderText(card.render()).includes(credentials.notes))
  card.revealed=true
  assert.ok(renderText(card.render()).includes(credentials.password))
  assert.ok(renderText(card.render()).includes(credentials.notes))
  card.clearDetails()
  assert.ok(!renderText(card.render()).includes(credentials.password))
})
