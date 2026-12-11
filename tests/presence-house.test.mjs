import {test} from 'node:test'
import assert from 'node:assert/strict'
import {widgets,widgetYaml} from '../many_widgets/web/catalog.mjs'
import {parseWidgetYaml} from '../many_widgets/tools/yaml-config.mjs'

let Card
globalThis.customElements = {get:()=>undefined,define:(_name,element)=>{Card=element}}
globalThis.window = {}
await import('../many_widgets/cards/presence-house.mjs')

const render=value=>Array.isArray(value)?value.map(render).join(''):
  value?.strings?value.strings.reduce((output,part,i)=>output+part+render(value.values[i]),''):String(value??'')

test('the configurator generates optional floors and an inverted front gate',()=>{
  const widget=widgets.find(({id})=>id==='presence-house')
  const ids=['','binary_sensor.ground','','binary_sensor.front','','','binary_sensor.gate']
  const config=parseWidgetYaml(widgetYaml(widget,ids,{language:'pl',gateInverted:true}),widget.type)
  assert.deepEqual(config.zones,[
    {name:'Parter',floor:0,entity:'binary_sensor.ground'},
    {name:'Przód',type:'outdoor',position:'front',entity:'binary_sensor.front',gate_entity:'binary_sensor.gate',gate_inverted:true},
  ])
  const card=new Card()
  card.setConfig(config)
  card.hass={language:'pl',states:{'binary_sensor.ground':{state:'on'},
    'binary_sensor.front':{state:'off'},'binary_sensor.gate':{state:'off'}}}
  const markup=render(card.render())
  assert.match(markup,/presence-zone present indoor-zone/)
  assert.match(markup,/presence-zone absent outdoor-zone/)
  assert.match(markup,/gate-closed/)
  assert.match(markup,/Brama zamknięta/)
  assert.throws(()=>widgetYaml(widget,['','binary_sensor.ground','','','','','binary_sensor.gate']),/invalidEntity/)
})

test('the card keeps mezzanines, multiple occupancy sensors and unknown states',()=>{
  const card=new Card()
  card.setConfig({zones:[
    {name:'Entry',floor:0,entity:'binary_sensor.entry'},
    {name:'Landing',floor:'0-1',entities:['binary_sensor.stairs','binary_sensor.landing']},
    {name:'Office',floor:1,entity:'person.resident',active_state:'home'},
  ]})
  const states={'binary_sensor.entry':{state:'off'},'binary_sensor.stairs':{state:'unavailable'},
    'binary_sensor.landing':{state:'on'},'person.resident':{state:'home'}}
  card.hass={language:'en',states}
  assert.deepEqual(card.floors,[1,'0-1',0])
  assert.match(render(card.render()),/presence-zone present indoor-zone mezzanine-zone/)
  assert.match(render(card.render()),/binary_sensor.stairs[\s\S]*unavailable/)
  states['binary_sensor.landing'].state='off'
  assert.match(render(card.render()),/presence-zone unknown indoor-zone mezzanine-zone/)
  assert.equal(Card.getStubConfig().zones.length,6)
})
