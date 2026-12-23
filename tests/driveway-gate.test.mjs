import test from 'node:test'
import assert from 'node:assert/strict'
import {widgets, widgetYaml} from '../many_widgets/web/catalog.mjs'
import {parseWidgetYaml} from '../many_widgets/tools/yaml-config.mjs'

globalThis.customElements = {get:()=>true}
const {DrivewayGate} = await import('../many_widgets/cards/driveway-gate.mjs')
const widget = widgets.find(w => w.id==='driveway-gate')

test('step command uses only the configured entity and never guesses a direction',async()=>{
  for (const [domain,service] of [['button','press'],['input_button','press'],['script','turn_on'],['switch','turn_on']]) {
    const entity=domain+'.gate_step'
    const title='Brama wjazdowa Rodzice'
    const config=parseWidgetYaml(widgetYaml(widget,[entity],{name:title}),widget.type)
    assert.deepEqual(config,{type:widget.type,entity,title})
    const card=new DrivewayGate()
    card.setConfig(config)
    const calls=[]
    card.hass={states:{[entity]:{state:'unknown'}},callService:async(...args)=>calls.push(args)}
    await Promise.all([card.pulse(),card.pulse()])
    assert.deepEqual(calls,[[domain,service,{entity_id:entity}]])
    await card.pulse()
    assert.deepEqual(calls[0],calls[1])
    clearTimeout(card.timer)
  }
})

test('missing or unavailable entity blocks command, permission error does not retry',async()=>{
  const card=new DrivewayGate()
  card.setConfig({entity:'button.gate'})
  let count=0
  card.hass={states:{},callService:async()=>{count++;throw Error('unauthorized')}}
  await card.pulse()
  card.hass.states['button.gate']={state:'unavailable'}
  await card.pulse()
  assert.equal(count,0)
  card.hass.states['button.gate'].state='unknown'
  await card.pulse()
  assert.equal(count,1)
  assert.equal(card.pending,false)
  assert.equal(card.notice,'kettleError')
  clearTimeout(card.timer)
})

test('disallow status sensors and arbitrary services in card and YAML builder',()=>{
  for (const entity of ['binary_sensor.gate','cover.gate','switch.foo\nbar','button.','']) {
    assert.throws(()=>widgetYaml(widget,[entity]))
    assert.throws(()=>new DrivewayGate().setConfig({entity}))
  }
})

test('gate illustration defaults to grayscale and can be restored to color',()=>{
  const card=new DrivewayGate()
  for (const grayscale of [undefined,true,false]) {
    const config=parseWidgetYaml(widgetYaml(widget,widget.entities,{grayscale}),widget.type)
    card.setConfig(config)
    assert.equal(config.grayscale===false,grayscale===false)
    assert.ok(card.render().values.includes(grayscale===false ? 'color' : 'muted'))
  }
})
