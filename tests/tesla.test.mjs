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

test('battery percentage and charging target are independent numeric entities',()=>{
  assert.match(entities.battery_level,/^sensor\./)
  assert.match(entities.charge_limit,/^number\./)
  const d=sample({battery_level:'76',charge_limit:'81'})
  assert.equal(d.battery_level,76)
  assert.equal(d.charge_limit,81)
  for(const state of ['unavailable','unknown','','-1','101'])
    assert.equal(sample({battery_level:state}).battery_level,null)
  assert.equal(sample({battery_level:'0'}).battery_level,0)
})
