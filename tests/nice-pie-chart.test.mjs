import {test} from 'node:test'
import assert from 'node:assert/strict'

let Card
globalThis.customElements = {get:()=>undefined,define:(_name,element)=>{Card=element}}
globalThis.window = {}
await import('../many_widgets/cards/nice-pie-chart.mjs')

const render=value=>Array.isArray(value)?value.map(render).join(''):
  value?.strings?value.strings.reduce((output,part,i)=>output+part+render(value.values[i]),''):String(value??'')

test('chart and structured legend retain full names, zero readings and the remainder',()=>{
  const card=new Card()
  card.setConfig({title:'Aktualne zużycie',unit:' W',sum:'sensor.total',entities:[
    {entity:'sensor.heater',name:'Grzejnik elektryczny w Łazience'},
    {entity:'sensor.office',name:'Listwa Biuro'},
    {entity:'sensor.missing',name:'Brak odczytu'},
  ]})
  const watts=state=>({state,attributes:{unit_of_measurement:'W'}})
  card.hass={language:'pl',states:{'sensor.heater':watts('0'),'sensor.office':watts('194'),'sensor.total':watts('295')}}
  const markup=render(card.render())
  assert.match(markup,/<svg class="chart".*aria-label="Aktualne zużycie"/)
  assert.equal((markup.match(/stroke-dasharray=/g) ?? []).length,4)
  assert.equal((markup.match(/stroke-dasharray="0 100"/g) ?? []).length,2)
  assert.match(markup,/Grzejnik elektryczny w Łazience<\/span>\s*<strong class="legend-value">0 W/)
  assert.match(markup,/Listwa Biuro<\/span>\s*<strong class="legend-value">194 W/)
  assert.match(markup,/Brak odczytu<\/span>\s*<strong class="legend-value">—/)
  assert.match(markup,/class="sum".*<strong>295 W<\/strong>/)
  assert.match(markup,/<title>[^<]+: 101 W<\/title>/)
})

test('chart supports a full ring and an empty track for a single source',()=>{
  const card=new Card()
  card.setConfig({entities:[{entity:'sensor.office'}]})
  card.hass={states:{'sensor.office':{state:'42'}}}
  assert.match(render(card.render()),/stroke-dasharray="100 0"/)
  card.hass={states:{'sensor.office':{state:'0'}}}
  const markup=render(card.render())
  assert.match(markup,/class="track"/)
  assert.equal((markup.match(/stroke-dasharray="0 100"/g) ?? []).length,2)
  assert.match(Card.styles.cssText,/transition:stroke-dasharray 420ms ease,stroke-dashoffset 420ms ease/)
  assert.match(Card.styles.cssText,/prefers-reduced-motion/)
})
