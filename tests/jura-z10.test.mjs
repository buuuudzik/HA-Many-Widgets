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
