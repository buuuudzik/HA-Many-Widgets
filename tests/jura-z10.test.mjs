import test from 'node:test'
import assert from 'node:assert/strict'
import {widgets,widgetYaml} from '../many_widgets/web/catalog.mjs'
import {parseWidgetYaml} from '../many_widgets/tools/yaml-config.mjs'
import {juraState} from '../many_widgets/cards/jura-z10.mjs'

const prefix='sensor.kuchnia_jura_192_168_68_96_'
const entity=prefix+'status'
const widget=widgets.find(w=>w.id==='jura-z10')
function sample(extra={}) {
  return juraState({
    [entity]:{state:'filter_alert',attributes:{
      brew_ready:true,active_alerts:['coffee_ready','filter_alert','descale_alert','cappu_clean_alert'],
      percents:{filter_change:100,cleaning:10,descale:null}, counters:{filter_change:25},...extra
    }},
    [prefix+'brew_total']:{state:'4678'},
    [prefix+'brew_progress']:{state:'Espresso'},
    [prefix+'descaling_level']:{state:'unknown'},
    [prefix+'cleaning_cycles']:{state:'13'}
  },entity)
}
test('Jura status YAML round trip',()=>{
  assert.equal(parseWidgetYaml(widgetYaml(widget,[entity]),widget.type).entity,entity)
  assert.throws(()=>widgetYaml(widget,[prefix+'brew_total']),/invalidEntity/)
})
test('Jura service alerts coexist with readiness and missing readings',()=>{
  const data=sample()
  assert.equal(data.mode,'ready')
  assert.deepEqual(data.alerts,['filter_alert','descale_alert','cappu_clean_alert'])
  assert.deepEqual(data.levels.map(([,v])=>v),[100,10,null])
  assert.deepEqual(data.cycles,[['filter_change',25],['cleaning',13]])
  assert.equal(data.total,4678)
  assert.equal(data.progress,null)
})
test('Jura brewing and blockers take precedence over readiness',()=>{
  assert.equal(sample({brewing:true}).mode,'busy')
  assert.equal(sample({brewing:true}).progress,'Espresso')
  assert.equal(sample({brew_blocker:'fill_water'}).mode,'blocked')
  assert.equal(sample({brew_ready:false}).mode,'blocked')
})
test('Jura failed polls and inaccessible entities do not imply readiness',()=>{
  assert.equal(sample({last_poll_success:false}).mode,'offline')
  assert.equal(juraState({},entity).mode,'offline')
})

import {drinks,JuraZ10} from '../many_widgets/cards/jura-z10.mjs'
const espresso='button.'+prefix.slice(7)+'brew_espresso'
function machine(extra={}) {
  return {states:{
    [entity]:{state:'filter_alert',attributes:{brew_ready:true,blocking_alerts:['cappu_clean_alert'],
      blocked_products:['Cappuccino'],...extra}},
    [espresso]:{state:'unknown'},
    [espresso.replace('espresso','cappuccino')]:{state:'unknown'},
    [espresso.replace('espresso','coffee')]:{state:'unavailable'},
    'button.other_brew_latte':{state:'unknown'}
  }}
}
test('Only permitted drinks on this machine are available, even with milk alerts',()=>{
  assert.deepEqual(drinks(machine(),entity).filter(d=>d.enabled).map(d=>d.id),[espresso])
  for(const attrs of [{brewing:true},{brew_ready:false},{last_poll_success:false},{brew_blocker:'fill_water'}])
    assert.ok(drinks(machine(attrs),entity).every(d=>!d.enabled))
})
test('Confirm once, ignore repeated clicks and report HA rejection',async t=>{
  const card=new JuraZ10()
  card.setConfig({entity})
  card.hass=machine()
  const calls=[]
  card.hass.callService=async (...args)=>{calls.push(args);throw Error('denied')}
  const label=key=>key
  globalThis.window={confirm:()=>false}
  t.after(()=>delete globalThis.window)
  await card.brew(espresso,label)
  assert.equal(calls.length,0)
  window.confirm=()=>true
  await Promise.all([card.brew(espresso,label),card.brew(espresso,label)])
  assert.deepEqual(calls,[['button','press',{entity_id:espresso}]])
  assert.equal(card.notice,'failed')
  assert.equal(card.pending,false)
})

import {recipeParams,recipeData} from '../many_widgets/cards/shared/jura-recipes.mjs'

const params=[
  {field:'water_ml',min:15,max:80,step:5,default:45},
  {field:'temperature',items:[{name:'low',value:0},{name:'high',value:2}],default:2}
]
const profile={machines:[
  {entities:{status:'sensor.other_status'},products:[{name:'espresso',params:[]}]},
  {entities:{status:entity},products:[
    {name:'espresso',params},
    {name:'cappuccino',params:[...params,{field:'milk_s',min:0,max:45,step:1,default:8},
      {field:'milk_foam_s',min:0,max:45,step:1,default:12}]}
  ]}
]}
test('Jura profile matches status and product, never infers Cold Brew from temperature',()=>{
  assert.deepEqual(recipeParams(profile,entity,'espresso'),params)
  assert.deepEqual(recipeParams(profile,entity,'cold_brew'),[])
  assert.deepEqual(recipeParams(profile,'sensor.missing_status','espresso'),[])
  const drink={product:'espresso',params}
  const data=recipeData(entity,drink,{milk_s:5,milk_foam_s:9,temperature:0,cold_brew:1})
  assert.deepEqual(data,{entity_id:entity,product:'espresso',water_ml:45,temperature:0})
  for(const values of [{temperature:1},{water_ml:81},{water_ml:43}])
    assert.throws(()=>recipeData(entity,drink,values))
})
test('Personalized Jura drink uses the selected machine, handles zero milk and checks blocks',async t=>{
  const card=new JuraZ10()
  card.setConfig({entity})
  card.hass=machine()
  card.profile=profile
  card.custom=true
  card.values={milk_s:0,milk_foam_s:15,water_ml:55}
  const calls=[]
  card.hass.callService=async (...args)=>calls.push(args)
  globalThis.window={confirm:()=>true}
  t.after(()=>delete globalThis.window)
  const id=espresso.replace('espresso','cappuccino')
  await card.brew(id,k=>k)
  assert.equal(calls.length,0)
  card.hass.states[entity].attributes.blocked_products=[]
  await card.brew(id,k=>k)
  clearTimeout(card.noticeTimer)
  assert.deepEqual(calls,[['jura','brew',{entity_id:entity,product:'cappuccino',water_ml:55,temperature:2,milk_s:0,milk_foam_s:15}]])
  assert.equal(card.custom,false)
  assert.deepEqual(card.values,{})
})

test('Queued recipe uses its saved values instead of the current editor',async t=>{
  const card=new JuraZ10()
  card.setConfig({entity})
  card.hass=machine()
  card.profile=profile
  card.custom=true
  card.values={water_ml:75}
  const calls=[]
  card.hass.callService=async (...args)=>calls.push(args)
  globalThis.window={confirm:()=>true}
  t.after(()=>delete globalThis.window)
  assert.equal(await card.brew(espresso,k=>k,{custom:true,values:{water_ml:55,temperature:0}}),true)
  clearTimeout(card.noticeTimer)
  assert.deepEqual(calls,[['jura','brew',{entity_id:entity,product:'espresso',water_ml:55,temperature:0}]])
})

test('Jura lists persist per user and machine, reorder, and deduplicate favorites',t=>{
  const store=new Map()
  globalThis.localStorage={getItem:key=>store.get(key) ?? null,setItem:(key,value)=>store.set(key,value)}
  t.after(()=>delete globalThis.localStorage)
  const card=new JuraZ10()
  card.setConfig({entity})
  card.hass={...machine(),user:{id:'user-a'}}
  card.profile=profile
  card.custom=true
  card.values={water_ml:55,temperature:0}
  card.ensureLists()
  const drink=drinks(card.hass,entity).find(item=>item.id===espresso)
  const order=card.snapshot(drink)
  assert.deepEqual(order.values,{water_ml:55,temperature:0})
  assert.equal(order.volume,55)
  card.addOrder('queue',order)
  card.addOrder('queue',{...order,name:'Second'})
  card.addOrder('favorites',card.lists.queue[0])
  card.addOrder('favorites',card.lists.queue[1])
  assert.equal(card.lists.favorites.length,1)
  card.moveOrder(card.lists.queue[1].uid,-1)
  assert.deepEqual(card.lists.queue.map(item=>item.name),['Second',drink.name])
  const reloaded=new JuraZ10()
  reloaded.setConfig({entity})
  reloaded.hass={...machine(),user:{id:'user-a'}}
  reloaded.ensureLists()
  assert.deepEqual(reloaded.lists,card.lists)
  reloaded.hass={...machine(),user:{id:'user-b'}}
  reloaded.ensureLists()
  assert.deepEqual(reloaded.lists,{queue:[],history:[],favorites:[]})
  reloaded.lists={...reloaded.lists,queue:Array.from({length:100},(_,index)=>({...order,uid:String(index)}))}
  assert.equal(reloaded.addOrder('queue',order),false)
  assert.equal(reloaded.lists.queue.length,100)
  assert.equal(reloaded.notice,'listFull')
})

test('Queue retains drinks on cancellation, blockers and errors; success records history',async t=>{
  const store=new Map()
  globalThis.localStorage={getItem:key=>store.get(key) ?? null,setItem:(key,value)=>store.set(key,value)}
  globalThis.window={confirm:()=>false,dispatchEvent:()=>{}}
  t.after(()=>{delete globalThis.localStorage;delete globalThis.window})
  const card=new JuraZ10()
  card.setConfig({entity})
  card.hass=machine()
  card.profile=profile
  card.custom=true
  card.values={water_ml:55,temperature:0}
  card.addOrder('queue',card.snapshot(drinks(card.hass,entity).find(item=>item.id===espresso)))
  const order=card.lists.queue[0]
  const calls=[]
  card.hass.callService=async (...args)=>{calls.push(args);throw Error('denied')}
  await card.brewOrder(order,key=>key,true)
  assert.equal(card.lists.queue.length,1)
  assert.equal(calls.length,0)
  window.confirm=()=>true
  card.hass.states[entity].attributes.brew_ready=false
  await card.brewOrder(order,key=>key,true)
  assert.equal(calls.length,0)
  card.hass.states[entity].attributes.brew_ready=true
  await card.brewOrder(order,key=>key,true)
  assert.equal(card.lists.queue.length,1)
  assert.equal(card.lists.history.length,0)
  card.hass.callService=async (...args)=>calls.push(args)
  await card.brewOrder(order,key=>key,true)
  clearTimeout(card.noticeTimer)
  assert.deepEqual(card.lists.queue,[])
  assert.equal(card.lists.history.length,1)
  assert.deepEqual(calls.at(-1),['jura','brew',{entity_id:entity,product:'espresso',water_ml:55,temperature:0}])
})

import {estimate,levels} from '../many_widgets/cards/shared/jura-glass.mjs'
const sizes=[
  {field:'water_ml',min:20,max:240,step:5,default:40},
  {field:'milk_s',min:0,max:45,step:1,default:8},
  {field:'milk_foam_s',min:0,max:45,step:1,default:13}
]
test('Strength beans follow profile values, including noncontiguous codes',()=>{
  assert.deepEqual(levels({items:[{value:8},{value:2},{value:5}]}),[2,5,8])
  assert.deepEqual(levels({min:1,max:5,step:2}),[1,3,5])
})
test('Glass estimate sums water, bypass, milk and foam with optional calibration',()=>{
  assert.equal(estimate(sizes,{},250).total,192)
  assert.equal(estimate([...sizes,{field:'bypass_ml',min:0,max:50,step:5,default:25}],{},250,
    {milk_ml_per_s:5,foam_ml_per_s:7}).total,196)
  assert.equal(estimate([],{},250),null)
  assert.equal(estimate(sizes,{},10).fit,undefined)
})
test('Fit respects 10% headroom, steps, limits and disabled milk without changing strength',()=>{
  for(const capacity of [50,100,150,180,210,250,350,500,2000]){
    const values={strength:8,milk_s:0,temperature:2}
    const {fit,fitted}=estimate(sizes,values,capacity)
    assert.ok(fitted<=capacity*.9)
    assert.equal(fit.milk_s,0)
    assert.equal(fit.strength,undefined)
    assert.equal(fit.temperature,undefined)
    for(const p of sizes) assert.ok(levels(p).includes(fit[p.field]))
    assert.equal(estimate(sizes,fit,capacity).total,fitted)
  }
})

import {brewStats,defaultVolume} from '../many_widgets/cards/jura-z10.mjs'
import {validCup} from '../many_widgets/cards/shared/jura-cups.mjs'
test('Jura preview uses profile amounts before customization and estimates paired drinks',()=>{
  assert.equal(defaultVolume(profile,{entity},'espresso'),45)
  assert.equal(defaultVolume(profile,{entity},'2_espressos'),90)
  assert.equal(defaultVolume(profile,{entity},'cappuccino'),189)
  assert.equal(defaultVolume(profile,{entity,foam_ml_per_s:7},'cappuccino'),177)
  assert.equal(defaultVolume(profile,{entity},'missing'),null)
})
test('Jura counts only available drink counters on the configured machine',()=>{
  const counter=n=>({state:String(n),attributes:{unit_of_measurement:'brews',state_class:'total_increasing'}})
  const states={
    [prefix+'brew_total']:counter(4678),[prefix+'brew_progress']:counter(1),
    [prefix+'brew_pot']:counter(12),[prefix+'brew_espresso']:counter(998),
    [prefix+'brew_coffee']:counter('unavailable'),[prefix+'brew_powderproduct']:counter(0),
    [prefix+'brew_milk']:counter(23),[prefix+'cleaning_cycles']:counter(13),
    'sensor.other_brew_latte':counter(7)
  }
  const entities={[entity]:{device_id:'kitchen'},[prefix+'brew_milk']:{device_id:'other'}}
  assert.deepEqual(brewStats({states,entities},entity).map(s=>[s.product,s.count]),
    [['espresso',998],['pot',12],['powderproduct',0]])
})
test('Jura preset validation accepts named cups and rejects malformed entries',()=>{
  const cup={name:'Szklanka',ml:275,icon:'latte'}
  assert.ok(validCup(cup))
  for(const entry of [{name:' '},{ml:-1},{ml:0},{ml:2.5},{icon:'other'}])
    assert.ok(!validCup({...cup,...entry}))
})
