import {test} from 'node:test'
import assert from 'node:assert/strict'
import {widgets,widgetYaml} from '../many_widgets/web/catalog.mjs'
import {parseWidgetYaml} from '../many_widgets/tools/yaml-config.mjs'
import {readings} from '../many_widgets/cards/shared/tesla-states.mjs'

const widget=widgets.find(w=>w.id==='tesla-model-y')
const {entities}=parseWidgetYaml(widgetYaml(widget),widget.type)
const sample=values=>readings(entities,Object.fromEntries(Object.entries(values).map(([k,state])=>[entities[k],{state}])))

test('Tesla keeps plugged, charging, occupied and moving independent',()=>{
  const d=sample({charge_port_door:'open',charge_cable:'on',charging:'off',user_present:'on',speed:'0.0',shift_state:'d'})
  assert.equal(d.charge_port_door,true)
  assert.equal(d.charge_cable,true)
  assert.equal(d.charging,false)
  assert.equal(d.user_present,true)
  assert.equal(d.speed,0)
  assert.equal(d.shift_state,'D')
  assert.equal(sample({speed:'-8'}).speed,8)
})
test('Tesla maps doors separately and does not report unavailable as closed',()=>{
  const d=sample({front_driver_door:'on',rear_driver_door:'off',trunk:'closing',frunk:'unavailable'})
  assert.equal(d.front_driver_door,true)
  assert.equal(d.rear_driver_door,false)
  assert.equal(d.front_passenger_door,null)
  assert.equal(d.frunk,null)
  assert.equal(d.trunk,true)
  assert.equal(d.speed,null)
})
