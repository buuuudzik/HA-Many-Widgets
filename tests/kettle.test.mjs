import {test} from 'node:test'
import assert from 'node:assert/strict'
import {widgets} from '../many_widgets/web/catalog.mjs'
globalThis.customElements={get:()=>true}
const {Kettle,limits}=await import('../many_widgets/cards/smart-kettle.mjs')
const widget=widgets.find(w=>w.id==='smart-kettle')
const entities=Object.fromEntries(widget.yaml(widget.entities,{}).split('\n').slice(2).map(line=>line.trim().split(': ')))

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
