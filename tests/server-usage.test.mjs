import {test} from 'node:test'
import assert from 'node:assert/strict'
import {widgets,widgetYaml} from '../many_widgets/web/catalog.mjs'
import {serverEntities} from '../many_widgets/web/server-usage-config.mjs'
import {parseWidgetYaml} from '../many_widgets/tools/yaml-config.mjs'

let Card
globalThis.customElements = {get:()=>undefined,define:(_name,element)=>{Card=element}}
globalThis.window = {}
await import('../many_widgets/cards/server-usage.mjs')

test('server YAML enables each selected background chart independently',()=>{
  const widget=widgets.find(({id})=>id==='server-usage')
  const config=parseWidgetYaml(widgetYaml(widget,undefined,{charts:{disk_temperature:true,fan:false}}),widget.type)
  assert.deepEqual(config.charts,{disk_temperature:true})
  const card=new Card()
  card.setConfig(config)
  assert.deepEqual(card.config.entities,serverEntities)
  assert.throws(()=>card.setConfig({charts:{fan:'true'}}),/charts/)
  assert.throws(()=>card.setConfig({charts:{cpu:true}}),/charts/)
})

test('dashboard requests disk history by default and adds only enabled sensor histories',async ()=>{
  const card=new Card()
  Object.defineProperty(card,'isConnected',{value:true})
  let requested
  card.hass={states:{[serverEntities.fan]:{attributes:{unit_of_measurement:'rpm'}}},
    callApi:async (method,path)=>{
      assert.equal(method,'GET')
      const query=new URLSearchParams(path.split('?')[1])
      requested=query.get('filter_entity_id').split(',')
      return requested.map(id=>{
        const [state,unit]=id===serverEntities.cpu_temperature ? ['104','°F']
          : id===serverEntities.fan ? ['1500','rpm'] : ['40.1','%']
        return [{entity_id:id,state,attributes:{unit_of_measurement:unit},last_changed:query.get('end_time')}]
      })
    }}
  card.setConfig({})
  await Promise.resolve()
  assert.deepEqual(requested,[serverEntities.cpu,serverEntities.memory,serverEntities.disk])
  assert.equal(card.history.series.disk[0].value,40.1)

  card.setConfig({charts:{cpu_temperature:true,fan:true}})
  await Promise.resolve()
  assert.deepEqual(requested,[serverEntities.cpu,serverEntities.memory,serverEntities.disk,
    serverEntities.cpu_temperature,serverEntities.fan])
  assert.equal(card.history.series.cpu_temperature[0].value,40)
  assert.equal(card.history.series.fan[0].value,1500)
  assert.equal(card.history.series.pi_temperature,undefined)
})
