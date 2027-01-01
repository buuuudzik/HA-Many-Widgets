import test from 'node:test'
import assert from 'node:assert/strict'
import {widgets,widgetYaml} from '../many_widgets/web/catalog.mjs'
import {parseWidgetYaml} from '../many_widgets/tools/yaml-config.mjs'
import {cookingData} from '../many_widgets/cards/thermomix-tm7.mjs'

const widget=widgets.find(w=>w.id==='thermomix-tm7')
const config=parseWidgetYaml(widgetYaml(widget),widget.type)
const sample=(values)=>Object.fromEntries(Object.entries(values).map(([key,v])=>
  ['sensor.kuchnia_thermomix_tm7_'+key,typeof v==='string'?{state:v}:v]))

test('TM7 distinguishes idle, absent data, push and optional tracker',()=>{
  const data=cookingData({...sample({cooking_state:'idle',recipe:'unknown',remaining_time:'unavailable'}),
    'binary_sensor.kuchnia_thermomix_tm7_push_connection':{state:'on'},
    [config.tracker]:{state:'not_home'}},config)
  assert.deepEqual([data.mode,data.recipe,data.remaining,data.push,data.tracker],['idle',null,null,'on','not_home'])
  assert.equal(cookingData({},config).mode,'offline')
  assert.equal(cookingData({'binary_sensor.kuchnia_thermomix_tm7_cooking':{state:'on'}},config).mode,'running')
  assert.equal(widgetYaml(widget,[config.entity,'','']).includes('tracker:'),false)
  assert.throws(()=>widgetYaml(widget,['sensor.other','','']))
})

test('TM7 reads attributes and handles paused, stale and complete steps',()=>{
  for(const mode of ['running','paused','stale','done','acknowledged']){
    const data=cookingData(sample({cooking_state:mode,current_step:{state:'Mix',attributes:{step_number:2,step_total:5}},
      remaining_time:{state:'0',attributes:{is_time_estimated:true}},
      message:{state:'unknown',attributes:{title:'Check',body:'Lid'}},current_temperature:'0'}),config)
    assert.equal(data.mode,mode)
    assert.equal(data.progress,mode==='done'?100:40)
    assert.equal(data.current,'0 °C')
    assert.deepEqual(data.message,['Check','Lid'])
    assert.equal(data.remaining,'≈ 0 min')
  }
})
