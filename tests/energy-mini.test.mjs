import {test} from 'node:test'
import assert from 'node:assert/strict'
import {widgets,widgetYaml} from '../many_widgets/web/catalog.mjs'

let Card
globalThis.customElements = {get:()=>undefined,define:(_name,element)=>{Card=element}}
globalThis.window = {}
await import('../many_widgets/cards/energy-mini.mjs')

const render=value=>Array.isArray(value)?value.map(render).join(''):
  value?.strings?value.strings.reduce((output,part,i)=>output+part+render(value.values[i]),''):String(value??'')

test('energy-mini draws the last day of power with W/kW conversion and historical extrema',async ()=>{
  const card=new Card()
  Object.defineProperty(card,'isConnected',{value:true})
  const entity='sensor.test_power'
  card.hass={states:{[entity]:{state:'580',attributes:{unit_of_measurement:'W'}}},callApi:async (method,path)=>{
    const [period,query]=path.split('?')
    const params=new URLSearchParams(query)
    const start=Date.parse(decodeURIComponent(period.split('/').at(-1)))
    const end=Date.parse(params.get('end_time'))
    assert.equal(method,'GET')
    assert.equal(params.get('filter_entity_id'),entity)
    assert.equal(end-start,24*60*60*1000)
    return [[['120','W'],['unavailable','W'],['1.28','kW'],['-90','W']].map(([state,unit],index)=>({
      entity_id:entity,state,attributes:{unit_of_measurement:unit},
      last_changed:new Date(start+index*(end-start)/4).toISOString(),
    }))]
  }}
  card.setConfig({entities:{power:entity}})
  await new Promise(resolve=>setImmediate(resolve))
  assert.deepEqual(card.powerHistory.points.map(({value})=>value),[120,null,1280,-90,-90])
  const markup=render(card.renderPowerHistory('en'))
  assert.match(markup,/class="power-history"/)
  assert.match(render(card.render()),/<strong>580<\/strong> W/)
  assert.match(markup,/power-max">max 1,28 kW/)
  assert.match(markup,/power-min">min -90 W/)
  card.powerHistory={points:[{value:null}]}
  assert.equal(card.renderPowerHistory('en'),null)
})

test('changing the power source invalidates an in-flight history request',async ()=>{
  const card=new Card()
  Object.defineProperty(card,'isConnected',{value:true})
  const pending=[]
  card.hass={states:{},callApi:()=>new Promise(resolve=>pending.push(resolve))}
  card.setConfig({entities:{power:'sensor.first'}})
  card.setConfig({entities:{power:'sensor.second'}})
  pending[1]([])
  await new Promise(resolve=>setImmediate(resolve))
  const newest=card.powerHistory
  pending[0]([])
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(card.powerHistory,newest)
})

test('optimized mode reduces flat noise while preserving extrema, spikes and gaps',()=>{
  const card=new Card()
  card.setConfig({})
  const quiet=Array.from({length:200},(_,time)=>({time,value:240+time%3}))
  const points=[...quiet,{time:200,value:2700},{time:201,value:243},{time:202,value:null},
    {time:203,value:null},{time:204,value:72},{time:205,value:240}]
  card.powerHistory={points,start:0,end:205}
  const raw=render(card.renderPowerHistory('en'))
  card.setConfig({optimized:true})
  const optimized=render(card.renderPowerHistory('en'))
  const path=markup=>markup.match(/<path d="([^"]+)"/)[1]
  assert.ok(path(optimized).length < path(raw).length/10)
  assert.equal(path(optimized).match(/M/g).length,2)
  assert.match(path(optimized),/L194\.15,[0-9.]+L195\.12,2\.00L196\.10,/)
  assert.match(optimized,/power-max">max 2,70 kW/)
  assert.match(optimized,/power-min">min 72 W/)
  assert.throws(()=>card.setConfig({optimized:'true'}),/optimized/)
  const widget=widgets.find(({id})=>id==='energy-mini')
  assert.match(widgetYaml(widget,undefined,{optimized:true}),/^optimized: true$/m)
  assert.doesNotMatch(widgetYaml(widget),/^optimized:/m)
})
