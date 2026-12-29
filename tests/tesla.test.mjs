import {test} from 'node:test'
import assert from 'node:assert/strict'
import {widgets,widgetYaml} from '../many_widgets/web/catalog.mjs'
import {parseWidgetYaml} from '../many_widgets/tools/yaml-config.mjs'
import {readings,preparationEnergy,chargingTotals,sessionBalance} from '../many_widgets/cards/shared/tesla-states.mjs'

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

test('Tesla reads independent external and onboard power in kW, including zero',()=>{
  const power=(state,unit)=>({state,attributes:{unit_of_measurement:unit}})
  const d=readings(entities,{
    [entities.external_charger_power]:power('11342','W'),
    [entities.charger_power]:power('11','kW')
  })
  assert.equal(d.external_charger_power,11.342)
  assert.equal(d.charger_power,11)
  assert.equal(sample({charger_power:'0'}).charger_power,0)
  assert.equal(readings(entities,{[entities.external_charger_power]:power('100','kWh')}).external_charger_power,null)
  const ids=widget.entities.map(id=>id===entities.external_charger_power?'':id)
  assert.doesNotMatch(widgetYaml(widget,ids),/external_charger_power/)
})

test('session balance uses energy only and rejects incomplete or inconsistent values',()=>{
  const d=readings(entities,{
    [entities.charge_energy_added]:{state:'17500',attributes:{unit_of_measurement:'Wh'}}
  })
  assert.equal(d.charge_energy_added,17.5)
  assert.deepEqual(sessionBalance(20,d.charge_energy_added),{other:2.5,share:0.875})
  assert.deepEqual(sessionBalance(5,0),{other:5,share:0})
  for(const pair of [[0,0],[null,1],[1,null],[1,2],[5,-1]])assert.equal(sessionBalance(...pair),null)
  assert.equal(readings(entities,{[entities.charge_energy_added]:{state:'11',attributes:{unit_of_measurement:'kW'}}}).charge_energy_added,null)
})

test('integrate wall power over the same period as Tesla counter increments, including reset',()=>{
  const points=values=>values.map((value,i)=>({time:i*1800000,value}))
  const run=(wall,car)=>chargingTotals({start:0,end:5400000,points:{external_charger_power:wall,charge_energy_added:car}})
  const wall=points([0,10,6,0]),car=points([18,0,4,7])
  assert.deepEqual(run(wall,car),{input:8,battery:7})
  assert.equal(run(wall.slice(1),car).input,null)
  assert.equal(run(wall,points([18,null,4,7])).battery,null)
  assert.equal(run(wall,points([12,12,12,12])).battery,0)
})

test('battery change and union of preparation times are independent of Tesla charge counter',()=>{
  const rows=(...values)=>values.map(([hour,value])=>({time:hour*3600000,value}))
  const history={start:0,end:7200000,points:{
    energy_remaining:rows([0,40],[2,56]),
    external_charger_power:rows([0,10],[1,8],[2,0]),
    battery_heater:rows([0,true],[1,false],[2,false]),
    preconditioning_enabled:rows([0,false],[0.5,true],[1.5,false],[2,false])
  }}
  assert.equal(chargingTotals(history).net,16)
  assert.equal(preparationEnergy(history),14)
  history.points.battery_heater[0].value=null
  assert.equal(preparationEnergy(history),null)
})
