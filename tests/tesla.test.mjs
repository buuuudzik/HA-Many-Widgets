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

import {degrees,temperatures} from '../many_widgets/cards/shared/tesla-states.mjs'
import {parseHistory,chartPath} from '../many_widgets/cards/shared/history.mjs'

test('Tesla keeps negative ambient temperatures, zero and module extrema separate',()=>{
  const d=sample({outside_temperature:'-9.5',inside_temperature:'0',battery_min:'8.5',battery_max:'10'})
  assert.deepEqual(temperatures.map(k=>d[k]),[-9.5,0,8.5,10])
  assert.equal(degrees({state:'14',attributes:{unit_of_measurement:'°F'}}),-10)
  assert.equal(degrees({state:'0',attributes:{unit_of_measurement:'°C'}},'°F'),32)
  for(const state of ['unavailable','unknown','',undefined])assert.equal(degrees({state}),null)
})

test('temperature history does not connect through unavailable readings',()=>{
  const id=entities.outside_temperature
  const group=['-3','unavailable','1'].map((state,i)=>({
    entity_id:id,state,last_changed:new Date(i*1000).toISOString()
  }))
  const {outside}=parseHistory([group],[['outside',id,degrees]],0,3000)
  assert.equal(chartPath(outside,0,3000,v=>v).match(/M/g).length,2)
})

import {temperatureTimes} from '../many_widgets/cards/shared/tesla-states.mjs'
test('Tesla history labels follow the HA clock and distinguish yesterday',()=>{
  const end=Date.parse('2026-12-28T04:30:00Z')
  const labels=h=>temperatureTimes(end-h*3600000,end,'Europe/Warsaw','Wczoraj')
  assert.deepEqual(labels(1),['04:30','05:00'])
  assert.deepEqual(labels(6),['Wczoraj 23:30','02:30'])
  assert.deepEqual(labels(24),['Wczoraj 05:30','Wczoraj 17:30'])
})

test('Tesla odometer is optional and reports kilometres',()=>{
  assert.equal(entities.odometer,'sensor.my_car_odometer')
  const ids=widget.entities.map(id=>id===entities.odometer?'':id)
  assert.doesNotMatch(widgetYaml(widget,ids),/odometer/)
  assert.equal(sample({odometer:'42318'}).odometer,42318)
  assert.equal(sample({odometer:'unavailable'}).odometer,null)
  const distance=unit=>readings(entities,{[entities.odometer]:{state:'100',attributes:{unit_of_measurement:unit}}}).odometer
  assert.equal(distance('mi'),160.9344)
  assert.equal(distance('m'),0.1)
  assert.equal(distance('kWh'),null)
})
