import {test} from 'node:test'
import assert from 'node:assert/strict'
import {widgets,widgetYaml} from '../many_widgets/web/catalog.mjs'
import {parseWidgetYaml} from '../many_widgets/tools/yaml-config.mjs'

let Card
globalThis.customElements = {get:()=>undefined,define:(_name,element)=>{Card=element}}
globalThis.window = {}
const {summarizeHistory} = await import('../many_widgets/cards/device-stability.mjs')
const minute = 60_000
const record = (time,state) => ({last_changed:new Date(time*minute).toISOString(),state})

test('stability separates unknown time, clips outages and counts online to offline transitions',()=>{
  const result=summarizeHistory([
    record(-5,'off'),record(3,'on'),record(12,'off'),record(13,'off'),record(16,'unavailable'),
    record(20,'off'),record(22,'on'),record(29,'off'),record(30,'on'),
  ],0,30*minute)
  assert.equal(result.known,26*minute)
  assert.equal(result.downtime,10*minute)
  assert.equal(result.longest,4*minute)
  assert.equal(result.interruptions,2)
  assert.equal(result.uptime,16/26)
  assert.deepEqual(result.segments.map(item=>item.status),['offline','online','offline','unknown','offline','online','offline'])
  assert.equal(summarizeHistory([],0,30*minute).uptime,null)
  assert.equal(summarizeHistory([record(8,'on')],0,30*minute).known,22*minute)
})

test('the card accepts both boolean domains and discards results for a previous range',async ()=>{
  const widget=widgets.find(({id})=>id==='device-stability')
  const config=parseWidgetYaml(widgetYaml(widget,['input_boolean.router'],{default_range:'7d'}),widget.type)
  const card=new Card()
  Object.defineProperty(card,'isConnected',{value:true})
  const pending=[]
  card.hass={callApi:async (_method,path)=>{
    const [period,params]=path.split('?')
    const query=new URLSearchParams(params)
    const start=Date.parse(decodeURIComponent(period.split('/').at(-1)))
    const end=Date.parse(query.get('end_time'))
    assert.equal(query.get('filter_entity_id'),config.entity)
    return new Promise(resolve=>pending.push({start,days:(end-start)/86400000,resolve}))
  }}
  assert.throws(()=>card.setConfig({entity:'sensor.router'}),/entity/)
  assert.throws(()=>card.setConfig({...config,default_range:'year'}),/default_range/)
  card.setConfig(config)
  assert.equal(card.range,'7d')
  const weekly=card.refresh()
  card.selectRange({target:{value:'30d'}})
  const monthly=card.refresh()
  assert.deepEqual(pending.map(item=>item.days),[7,30])
  pending[1].resolve([[{last_changed:new Date(pending[1].start).toISOString(),state:'on'}]])
  await monthly
  pending[0].resolve([])
  await weekly
  assert.equal(card.report.uptime,1)
  card.setConfig({entity:'binary_sensor.router'})
  assert.equal(card.range,'24h')
})

test('the 100% layout hides zero statistics only when the entire period is known',()=>{
  const card=new Card()
  card.setConfig({entity:'binary_sensor.router'})
  card.hass={language:'en'}
  const markup=value=>Array.isArray(value)?value.map(markup).join(''):
    value?.strings?value.strings.reduce((output,part,i)=>output+part+markup(value.values[i]),''):String(value??'')
  const start=0,end=30*minute
  const render=rows=>{
    card.report={start,end,...summarizeHistory(rows,start,end)}
    return markup(card.render())
  }
  const compact=render([record(0,'on')])
  assert.match(compact,/<strong>100%<\/strong>/)
  assert.match(compact,/class="timeline"/)
  assert.equal(compact.match(/type="radio"/g).length,3)
  assert.deepEqual([...compact.matchAll(/<span aria-hidden="true">(24h|7d|30d)<\/span>/g)].map(match=>match[1]),['24h','7d','30d'])
  assert.match(compact,/value="24h" aria-label="Last 24 hours"\s+\.checked="true"/)
  assert.match(compact,/value="30d" aria-label="Last 30 days"\s+\.checked="false"/)
  assert.doesNotMatch(compact,/class="legend"|class="axis"|Downtime|Interruptions|Longest outage/)

  const partial=render([record(10,'on')])
  assert.match(partial,/class="legend"[\s\S]*No history/)
  assert.match(partial,/Downtime/)
  assert.match(render([record(0,'on'),record(10,'off')]),/Longest outage/)
})

test('live status uses the entity transition time independently of history',()=>{
  const card=new Card()
  const entity='binary_sensor.router'
  card.setConfig({entity})
  card.now=7*minute+59_000
  const render=state=>{
    card.hass={language:'pl',states:{[entity]:state}}
    const uptime=card.render().values.find(value=>typeof value==='string' && /^(OK|Nie działa|Brak danych)/.test(value))
    return uptime
  }
  assert.equal(render(record(0,'on')),'OK')
  assert.equal(render({...record(2,'off'),last_updated:record(7,'off').last_changed}),'Nie działa od 5 min')
  assert.equal(render({state:'off'}),'Nie działa!')
  assert.equal(render(record(1,'unavailable')),'Brak danych')
  assert.equal(render(undefined),'Brak danych')
})

test('the configurator writes canonical ranges and the card accepts older range values',()=>{
  const widget=widgets.find(({id})=>id==='device-stability')
  const card=new Card()
  for (const [value,expected] of [['24h','24h'],['7d','7d'],['30d','30d'],['1w','7d'],['1month','30d']]) {
    const yaml=widgetYaml(widget,['binary_sensor.router'],{default_range:value})
    assert.equal(parseWidgetYaml(yaml,widget.type).default_range,expected)
    card.setConfig({entity:'binary_sensor.router',default_range:value})
    assert.equal(card.range,expected)
  }
})

test('uptime displays two decimal places and the legend can be hidden independently',()=>{
  const widget=widgets.find(({id})=>id==='device-stability')
  const config=parseWidgetYaml(widgetYaml(widget,['binary_sensor.router'],{show_legend:false}),widget.type)
  assert.equal(config.show_legend,false)
  const card=new Card()
  assert.throws(()=>card.setConfig({...config,show_legend:'false'}),/show_legend/)
  card.setConfig(config)
  card.hass={language:'pl'}
  const end=10_000*minute
  card.report={start:0,end,...summarizeHistory([record(0,'on'),record(9_999,'off')],0,end)}
  const markup=value=>Array.isArray(value)?value.map(markup).join(''):
    value?.strings?value.strings.reduce((output,part,i)=>output+part+markup(value.values[i]),''):String(value??'')
  const hidden=markup(card.render())
  assert.match(hidden,/<strong>99,99%<\/strong>/)
  assert.doesNotMatch(hidden,/class="legend"/)
  assert.match(hidden,/class="timeline"[\s\S]*Czas niedostępności/)
  const report=card.report
  card.setConfig({entity:config.entity})
  card.report=report
  assert.match(markup(card.render()),/class="legend"/)
})
