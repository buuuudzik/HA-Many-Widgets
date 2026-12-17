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
