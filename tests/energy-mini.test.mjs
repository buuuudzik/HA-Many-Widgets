import {test} from 'node:test'
import assert from 'node:assert/strict'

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
  const markup=render(card.render())
  assert.match(markup,/class="power-history"/)
  assert.match(markup,/<strong>580<\/strong> W/)
  assert.match(markup,/power-max">max 1,28 kW/)
  assert.match(markup,/power-min">min -90 W/)
  card.powerHistory={points:[{value:null}]}
  assert.doesNotMatch(render(card.render()),/power-history|power-extreme/)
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
