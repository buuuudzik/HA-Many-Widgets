import {test} from 'node:test'
import assert from 'node:assert/strict'
import {widgets,widgetYaml} from '../many_widgets/web/catalog.mjs'
import {serverEntities} from '../many_widgets/web/server-usage-config.mjs'
import {parseWidgetYaml} from '../many_widgets/tools/yaml-config.mjs'

let Card
globalThis.customElements = {get:()=>undefined,define:(_name,element)=>{Card=element}}
globalThis.window = {}
await import('../many_widgets/cards/server-usage.mjs')

const renderTemplate=value=>Array.isArray(value)?value.map(renderTemplate).join(''):
  value?.strings?value.strings.reduce((output,part,i)=>output+part+renderTemplate(value.values[i]),''):
    String(value??'')

test('server YAML enables each selected background chart independently',()=>{
  const widget=widgets.find(({id})=>id==='server-usage')
  const config=parseWidgetYaml(widgetYaml(widget,undefined,{charts:{disk_temperature:true,fan:false}}),widget.type)
  assert.deepEqual(config.charts,{disk_temperature:true})
  const card=new Card()
  card.setConfig(config)
  assert.deepEqual(card.config.entities,serverEntities)
  assert.doesNotThrow(()=>card.setConfig({charts:{fan:true}}))
  assert.throws(()=>card.setConfig({charts:{cpu:true}}),/charts/)
})

test('disk defaults to seven days and supports independent daily and monthly history',async ()=>{
  const card=new Card()
  Object.defineProperty(card,'isConnected',{value:true})
  const requests=[]
  card.hass={states:{[serverEntities.fan]:{attributes:{unit_of_measurement:'rpm'}}},
    callApi:async (method,path)=>{
      assert.equal(method,'GET')
      const [period,params]=path.split('?')
      const query=new URLSearchParams(params)
      const ids=query.get('filter_entity_id').split(',')
      const start=Date.parse(decodeURIComponent(period.split('/').at(-1)))
      const days=(Date.parse(query.get('end_time'))-start)/86400000
      requests.push({ids,days})
      return ids.map(id=>{
        const [state,unit]=id===serverEntities.cpu_temperature ? ['104','°F']
          : ['40.1','%']
        return [{entity_id:id,state,attributes:{unit_of_measurement:unit},last_changed:query.get('end_time')}]
      })
    }}
  const configure=async config=>{
    requests.length=0
    card.setConfig(config)
    await new Promise(resolve=>setImmediate(resolve))
  }
  await configure({})
  assert.deepEqual(requests,[
    {ids:[serverEntities.cpu,serverEntities.memory],days:1},
    {ids:[serverEntities.disk],days:7},
  ])
  assert.equal(card.history.disk.points[0].value,40.1)

  await configure({disk_history:'month',charts:{cpu_temperature:true,fan:true}})
  assert.deepEqual(requests,[
    {ids:[serverEntities.cpu,serverEntities.memory],days:1},
    {ids:[serverEntities.disk],days:30},
    {ids:[serverEntities.cpu_temperature],days:1/24},
  ])
  assert.equal(card.history.cpu_temperature.points[0].value,40)
  assert.equal(card.history.fan,undefined)
  assert.equal(card.history.pi_temperature,undefined)

  await configure({disk_history:'day',charts:{fan:false}})
  assert.deepEqual(requests,[{ids:[serverEntities.cpu,serverEntities.memory,serverEntities.disk],days:1}])
  assert.throws(()=>card.setConfig({disk_history:'year'}),/disk_history/)
})

test('the configurator preserves the selected disk range in YAML',()=>{
  const widget=widgets.find(({id})=>id==='server-usage')
  const config=parseWidgetYaml(widgetYaml(widget,undefined,{disk_history:'month'}),widget.type)
  assert.equal(config.disk_history,'month')
})

test('disk graph maps 0%, 50% and 100% to the bottom, center and top',()=>{
  const card=new Card()
  for (const [period,days] of [['day',1],['week',7],['month',30]]) {
    card.setConfig({disk_history:period})
    const end=days*86400000
    card.history={disk:{start:0,end,points:[
      {time:0,value:0},{time:end/2,value:50},{time:end,value:100},
    ]}}
    assert.ok(card.chart('disk','Disk',key=>key).values.includes('M0.00,46.00L100.00,23.00L200.00,0.00'))
    card.history.disk.points=[{time:0,value:40},{time:end,value:42}]
    assert.ok(card.chart('disk','Disk',key=>key).values.includes('M0.00,27.60L200.00,26.68'))
  }
})

test('CPU and RAM render full-height background charts under the live readings',()=>{
  const card=new Card()
  card.setConfig({})
  card.hass={states:{}}
  const end=86400000
  const series={start:0,end,points:[
    {time:0,value:0},{time:end/2,value:50},{time:end,value:100},
  ]}
  card.history={cpu:series,memory:series}

  const loads=card.render().values.find(value=>value?.strings?.some(part=>part.includes('class="loads"')))
  const loadCards=loads.values.find(value=>Array.isArray(value) &&
    value.every(item=>item.strings[0].includes('class="load"')))
  assert.equal(loadCards.length,2)
  for (const load of loadCards) {
    const chart=load.values[1]
    assert.ok(chart.strings[0].includes('class="chart-background"'))
    assert.ok(chart.values.includes('M0.00,46.00L100.00,23.00L200.00,0.00'))
    assert.match(chart.values[1],/last 24 hours/)
    assert.ok(load.strings[2].includes('class="load-title"'))
  }
})

test('CPU and RAM show localized chart extrema and ignore gaps and live readings',()=>{
  const card=new Card()
  card.setConfig({})
  card.hass={language:'pl',states:{[serverEntities.cpu]:{state:'99',attributes:{unit_of_measurement:'%'}}}}
  card.history={
    cpu:{points:[{value:null},{value:0},{value:24.6}]},
    memory:{points:[{value:61.5},{value:null},{value:64.2}]},
  }
  const markup=renderTemplate(card.render())
  assert.match(markup,/load-max">max 24,6%[\s\S]*load-min">min 0%/)
  assert.match(markup,/load-max">max 64,2%[\s\S]*load-min">min 61,5%/)
  card.history={cpu:{points:[{value:null}]}}
  assert.doesNotMatch(renderTemplate(card.render()),/load-extreme/)
})

test('load aggregation retains short peaks and Recorder gaps without affecting disk history',async ()=>{
  const widget=widgets.find(({id})=>id==='server-usage')
  const config=parseWidgetYaml(widgetYaml(widget,undefined,{load_history:'max_5m'}),widget.type)
  assert.equal(config.load_history,'max_5m')
  const card=new Card()
  Object.defineProperty(card,'isConnected',{value:true})
  const samples=[[0,10],[1,91],[2,4],[5,11],[6,33],[7,null],[12,21],[14,45],[15,9]]
  card.hass={states:{},callApi:async (_method,path)=>{
    const [period,params]=path.split('?')
    const start=Date.parse(decodeURIComponent(period.split('/').at(-1)))
    const ids=new URLSearchParams(params).get('filter_entity_id').split(',')
    return ids.map(entity_id=>samples.map(([minute,value])=>({
      entity_id,state:value===null?'unavailable':String(value),attributes:{unit_of_measurement:'%'},
      last_changed:new Date(start+minute*60000).toISOString(),
    })))
  }}
  const configure=async mode=>{
    card.setConfig({...config,load_history:mode})
    await new Promise(resolve=>setImmediate(resolve))
  }

  await configure('max_5m')
  assert.deepEqual(card.history.cpu.points.slice(0,5).map(({value})=>value),[91,33,null,45,9])
  assert.deepEqual(card.history.memory.points,card.history.cpu.points)
  assert.deepEqual(card.history.disk.points.slice(0,9).map(({value})=>value),samples.map(([,value])=>value))
  await configure('max_15m')
  assert.deepEqual(card.history.cpu.points.slice(0,4).map(({value})=>value),[91,null,45,9])
  for (const mode of ['max_30m','max_1h']) {
    await configure(mode)
    assert.deepEqual(card.history.cpu.points.slice(0,3).map(({value})=>value),[91,null,45])
    assert.equal(card.history.cpu.end-card.history.cpu.start,86400000)
  }
  await configure('max_1d')
  assert.deepEqual(card.history.cpu.points.map(({value})=>value),[91,91,null,91,91])
  assert.equal(card.history.cpu.end-card.history.cpu.start,86400000)
  await configure('raw')
  assert.deepEqual(card.history.cpu.points.slice(0,9).map(({value})=>value),samples.map(([,value])=>value))
  assert.throws(()=>card.setConfig({load_history:'average'}),/load_history/)
})

test('named hosts show combined temperatures, an animated fan, and power faults',async ()=>{
  const widget=widgets.find(({id})=>id==='server-usage')
  const config=parseWidgetYaml(widgetYaml(widget,undefined,{
    name:'NAS',temperature_view:'chart',load_history:'max_1h',
  }),widget.type)
  assert.equal(config.name,'NAS')
  assert.equal(config.temperature_view,'chart')
  assert.equal(config.load_history,'max_1h')
  const card=new Card()
  Object.defineProperty(card,'isConnected',{value:true})
  const states={
    [serverEntities.cpu_temperature]:{state:'42',attributes:{unit_of_measurement:'°C'}},
    [serverEntities.disk_temperature]:{state:'104',attributes:{unit_of_measurement:'°F'}},
    [serverEntities.power_status]:{state:'on',attributes:{device_class:'problem'}},
    [serverEntities.fan]:{state:'800',attributes:{unit_of_measurement:'rpm'}},
  }
  const requested=[]
  const calls=[]
  let finishDay
  card.hass={states,callApi:async (_method,path)=>{
    const [period,query]=path.split('?')
    const params=new URLSearchParams(query)
    const ids=params.get('filter_entity_id').split(',')
    const duration=Date.parse(params.get('end_time'))-Date.parse(decodeURIComponent(period.split('/').at(-1)))
    calls.push({ids,duration})
    requested.push(...ids)
    const response=ids.filter(id=>states[id]).map(entity_id=>[{
      ...states[entity_id],entity_id,last_changed:params.get('end_time'),
    }])
    if (duration===86400000 && ids.includes(serverEntities.cpu_temperature)) {
      return new Promise(resolve=>{finishDay=()=>resolve(response)})
    }
    return response
  }}
  card.setConfig({...config,title:'Old title'})
  await new Promise(resolve=>setImmediate(resolve))

  const markup=renderTemplate(card.render())
  assert.match(markup,/<h2>NAS<\/h2>/)
  assert.match(markup,/power-indicator bad/)
  assert.match(markup,/<header>[\s\S]*class="power-indicator bad"[\s\S]*class="fan-indicator"[\s\S]*<span>800 rpm<\/span>[\s\S]*<\/header>/)
  assert.ok(!requested.includes(serverEntities.fan))
  states[serverEntities.fan]={...states[serverEntities.fan],state:'0'}
  const stoppedMarkup=renderTemplate(card.render())
  assert.match(stoppedMarkup,/<span>0 rpm<\/span>/)
  assert.doesNotMatch(stoppedMarkup,/class="spinning"/)
  assert.match(markup,/class="spinning"/)
  assert.match(markup,/class="temperature-legend"/)
  assert.match(markup,/aria-label="Temperatures · Last hour"/)
  assert.equal(card.history.cpu_temperature.end-card.history.cpu_temperature.start,3600000)
  assert.equal(card.history.disk_temperature.end-card.history.disk_temperature.start,3600000)
  assert.equal(markup.match(/class="temperature-marker"/g).length,2)
  assert.match(markup,/<strong>40 °C/)
  assert.ok(requested.includes(serverEntities.cpu_temperature))
  assert.ok(requested.includes(serverEntities.disk_temperature))
  assert.ok(!requested.includes(serverEntities.pi_temperature))
  assert.match(markup,/aria-pressed="true" aria-label="Last hour"/)

  calls.length=0
  const diskHistory=card.history.disk
  const day=card.selectTemperatureRange('1d')
  assert.deepEqual(calls,[{ids:[serverEntities.cpu_temperature,serverEntities.disk_temperature],duration:86400000}])
  assert.equal(card.history.disk,diskHistory)
  assert.equal(card.history.cpu_temperature,undefined)
  await card.selectTemperatureRange('1h')
  finishDay()
  await day
  assert.equal(card.history.cpu_temperature.end-card.history.cpu_temperature.start,3600000)

  const selectedDay=card.selectTemperatureRange('1d')
  finishDay()
  await selectedDay
  assert.equal(card.history.cpu_temperature.end-card.history.cpu_temperature.start,86400000)
  assert.match(renderTemplate(card.render()),/aria-pressed="true" aria-label="History: last 24 hours"/)
  assert.throws(()=>card.setConfig({temperature_view:'table'}),/temperature_view/)
})

test('a router card shows only selected metrics and counts uptime from the online transition',async ()=>{
  const widget=widgets.find(({id})=>id==='server-usage')
  const entities={
    cpu:'sensor.living_room_deco_cpu_usage',
    memory:'sensor.living_room_deco_memory_usage',
    power_status:'binary_sensor.salon_deco_deco_online',
  }
  const config=parseWidgetYaml(widgetYaml(widget,Object.keys(serverEntities).map(key=>entities[key] ?? ''),
    {name:'Router Salon',charts:{disk_temperature:true}}),widget.type)
  assert.deepEqual(config.entities,entities)
  assert.equal(config.charts,undefined)
  const card=new Card()
  Object.defineProperty(card,'isConnected',{value:true})
  const requests=[]
  card.now=Date.parse('2026-12-11T12:00:00Z')
  const power={state:'on',attributes:{device_class:'connectivity'},
    last_changed:'2026-12-11T10:35:00Z',last_updated:'2026-12-11T11:59:00Z'}
  card.hass={states:{
    [entities.cpu]:{state:'18',attributes:{unit_of_measurement:'%'}},
    [entities.memory]:{state:'56',attributes:{unit_of_measurement:'%'}},
    [entities.power_status]:power,
    [serverEntities.disk]:{state:'99',attributes:{unit_of_measurement:'%'}},
  },callApi:async (_method,path)=>{
    requests.push(new URLSearchParams(path.split('?')[1]).get('filter_entity_id'))
    return []
  }}
  card.setConfig(config)
  await new Promise(resolve=>setImmediate(resolve))

  const markup=renderTemplate(card.render())
  assert.match(markup,/<h2>Router Salon<\/h2>/)
  assert.match(markup,/Uptime: 1 hr 25 min/)
  assert.match(markup,/<strong>CPU<\/strong>[\s\S]*?>18<small>/)
  assert.match(markup,/<strong>RAM<\/strong>[\s\S]*?>56<small>/)
  assert.doesNotMatch(markup,/disk-label|temperature-legend|fan-indicator|power-indicator/)
  assert.deepEqual(requests,[entities.cpu+','+entities.memory])

  power.state='off'
  assert.match(renderTemplate(card.render()),/Uptime: Off/)
  card.setConfig({entities:{}})
  assert.doesNotMatch(renderTemplate(card.render()),/class="loads"|class="history-note"|Uptime/)
})
