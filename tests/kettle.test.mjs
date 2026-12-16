import {test} from 'node:test'
import assert from 'node:assert/strict'
import {widgets} from '../many_widgets/web/catalog.mjs'
globalThis.customElements={get:()=>true}
const {Kettle,limits}=await import('../many_widgets/cards/smart-kettle.mjs')
const widget=widgets.find(w=>w.id==='smart-kettle')
const entities=Object.fromEntries(widget.yaml(widget.entities,{}).split('entities:\n')[1].split('\n').map(line=>line.trim().split(': ')))

test('kettle validates roles and unique entities',()=>{
  const card=new Kettle()
  card.setConfig({entities})
  assert.throws(()=>card.setConfig({entities:{...entities,start:entities.keepWarm}}))
  assert.throws(()=>card.setConfig({entities:{...entities,target:'sensor.target'}}))
  const {valid}=limits('target',{attributes:{min:40,max:95,step:5}})
  assert.deepEqual([35,40,41,95,100].map(valid),[false,true,false,true,false])
})

test('kettle uses explicit services and ignores unavailable or invalid requests',async()=>{
  const calls=[],card=new Kettle()
  card.setConfig({entities})
  card.hass={states:{[entities.start]:{state:'off'},[entities.keepWarm]:{state:'on'},
    [entities.target]:{state:'100'},[entities.duration]:{state:'0'}},callService:(...args)=>calls.push(args)}
  await card.command('start')
  await card.command('keepWarm')
  await card.command('target',90)
  await card.command('duration',721)
  card.hass.states[entities.start].state='unavailable'
  await card.command('start')
  assert.deepEqual(calls,[
    ['switch','turn_on',{entity_id:'switch.czajnik_start'}],
    ['switch','turn_off',{entity_id:'switch.czajnik_heat_preservation'}],
    ['number','set_value',{entity_id:'number.czajnik_temperatura',value:90}],
  ])
})

test('kettle reads one hour and handles unavailable history',async()=>{
  const card=new Kettle()
  Object.defineProperty(card,'isConnected',{value:true})
  card.setConfig({entities})
  let request
  card.hass={callApi:async(method,url)=>{
    request=[method,url]
    return [[{entity_id:entities.temperature,last_changed:new Date(Date.now()-10000).toISOString(),state:'21'}]]
  }}
  await card.load()
  assert.equal(request[0],'GET')
  assert.match(request[1],/filter_entity_id=sensor\.czajnik_current_temperature&/)
  assert.equal(card.history.end-card.history.start,3600000)
  assert.equal(card.history.points.at(-1).value,21)
  card.hass.callApi=async()=>{throw Error()}
  await card.load()
  assert.equal(card.history,null)
})

import {heatingRates,nominalRate,volumeLitres} from '../many_widgets/cards/shared/kettle-meter.mjs'
test('optional kettle model defaults and power scaling',()=>{
  const yaml=widget.yaml(widget.entities,{})
  assert.match(yaml,/estimate_water: false\ncapacity_l: 1.7\npower_w: 2200\ndebug: false/)
  assert.throws(()=>widget.yaml(widget.entities,{capacity_l:0}))
  assert.equal(volumeLitres(nominalRate(2200),nominalRate(1100)),2)
})
const cycle=[{time:0,mode:'heating'},...[20,28,36].map((value,i)=>({time:i*30000,value}))]
test('heating rate excludes idle, plateau, short cycles and refills',()=>{
  assert.equal(heatingRates(cycle.slice(1)).current,undefined)
  assert.equal(heatingRates(cycle.slice(0,3)).current,undefined)
  assert.equal(heatingRates([...cycle,{time:240000,value:99}]).current.rate,16)
  assert.equal(heatingRates([...cycle,{time:90000,value:29}]).current,undefined)
  const rates=heatingRates([...cycle,{time:65000,mode:'warm'},{time:80000,mode:'heating'}])
  assert.equal(rates.last.rate,16)
  assert.equal(rates.current,undefined)
})
test('real-time readings, per-user calibration persistence, reset and new cycle',()=>{
  const memory=new Map()
  globalThis.localStorage={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)}
  const make=(user='a')=>{
    const card=new Kettle()
    card.setConfig({entities,estimate_water:true,debug:true})
    card.hass={states:{},user:{id:user}}
    card.willUpdate()
    return card
  }
  const card=make(),now=Date.now()-100000
  function send(key,state,time){
    card.hass.states[entities[key]]={state:String(state),last_changed:new Date(now+time).toISOString()}
    card.willUpdate()
  }
  send('status','heating',0)
  for(const sample of cycle.slice(1))send('temperature',sample.value,sample.time)
  assert.equal(card.current.rate,16)
  send('status','standby',65000)
  card.calibrate(1.5)
  assert.equal(make().baseline,24)
  assert.equal(make().last.rate,16)
  assert.equal(make('b').baseline,nominalRate(2200))
  send('status','heating',80000)
  assert.ok(!card.current)
  card.calibrate(null)
  assert.equal(make().baseline,nominalRate(2200))
  delete globalThis.localStorage
})
