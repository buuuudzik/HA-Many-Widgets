import {test} from 'node:test'
import assert from 'node:assert/strict'

let Card
globalThis.customElements = {get:()=>undefined,define:(_name,element)=>{Card=element}}
globalThis.window = {}
await import('../many_widgets/cards/nice-pie-chart.mjs')

const render=value=>Array.isArray(value)?value.map(render).join(''):
  value?.strings?value.strings.reduce((output,part,i)=>output+part+render(value.values[i]),''):String(value??'')

test('chart and structured legend hide zero readings and retain the remainder',()=>{
  const card=new Card()
  card.setConfig({title:'Aktualne zużycie',unit:' W',sum:'sensor.total',entities:[
    {entity:'sensor.heater',name:'Grzejnik elektryczny w Łazience'},
    {entity:'sensor.office',name:'Listwa Biuro'},
    {entity:'sensor.missing',name:'Brak odczytu'},
  ]})
  const watts=state=>({state,attributes:{unit_of_measurement:'W'}})
  card.hass={language:'pl',states:{'sensor.heater':watts('0'),'sensor.office':watts('194'),'sensor.total':watts('295')}}
  const markup=render(card.render())
  assert.match(markup,/<svg class="chart".*aria-label="Aktualne zużycie"/)
  assert.equal((markup.match(/stroke-dasharray=/g) ?? []).length,4)
  assert.equal((markup.match(/stroke-dasharray="0 100"/g) ?? []).length,2)
  assert.doesNotMatch(markup,/Grzejnik elektryczny/)
  assert.match(markup,/Listwa Biuro<\/span>\s*<strong class="legend-value">194 W/)
  assert.match(markup,/Brak odczytu<\/span>\s*<strong class="legend-value">—/)
  assert.match(markup,/class="sum".*<strong>295 W<\/strong>/)
  assert.match(markup,/<title>[^<]+: 101 W<\/title>/)
})

test('chart supports a full ring and an empty track for a single source',()=>{
  const card=new Card()
  card.setConfig({entities:[{entity:'sensor.office'}]})
  card.hass={states:{'sensor.office':{state:'42'}}}
  assert.match(render(card.render()),/stroke-dasharray="100 0"/)
  card.hass={states:{'sensor.office':{state:'0'}}}
  const markup=render(card.render())
  assert.match(markup,/class="track"/)
  assert.equal((markup.match(/stroke-dasharray="0 100"/g) ?? []).length,2)
  assert.match(Card.styles.cssText,/transition:stroke-dasharray 420ms ease,stroke-dashoffset 420ms ease/)
  assert.match(Card.styles.cssText,/prefers-reduced-motion/)
})

test('switches and lamps contribute fixed watts only when on',()=>{
  const card=new Card()
  card.setConfig({entities:[
    {entity:'switch.desk',power_w:8.5},
    {entity:'light.hall',power_w:12},
    {entity:'sensor.pc'},
  ]})
  const states={'switch.desk':{state:'on'},'light.hall':{state:'off'},
    'sensor.pc':{state:'0.1',attributes:{unit_of_measurement:'kW'}}}
  card.hass={states}
  assert.match(render(card.render()),/class="sum".*<strong>108.5 W/)
  assert.doesNotMatch(render(card.render()),/light.hall/)
  states['light.hall']={state:'on',attributes:{brightness:100}}
  for (const state of ['unavailable','unknown',undefined]) {
    states['switch.desk']=state?{state}:undefined
    const markup=render(card.render())
    assert.match(markup,/class="legend-value">—/)
    assert.match(markup,/class="sum".*<strong>112.0 W/)
  }
})

test('fixed loads respect kW and main meter, reject invalid watts and energy units',()=>{
  const card=new Card()
  const lamp={entity:'light.lamp',power_w:9}
  card.setConfig({entities:[lamp],unit:' kW',sum:'sensor.total'})
  card.hass={states:{'light.lamp':{state:'on'},'sensor.total':{state:'100',attributes:{unit_of_measurement:'W'}}}}
  const markup=render(card.render())
  assert.match(markup,/0.0090 kW/)
  assert.match(markup,/0.0910 kW/)
  for (const power_w of [undefined,0,-1,'5',Infinity])
    assert.throws(()=>card.setConfig({entities:[{...lamp,power_w}]}),/power_w/)
  assert.throws(()=>card.setConfig({entities:[lamp],unit:'kWh'}),/kW/)
})

test('one slice per group, with named parts and no double counting in the meter remainder',()=>{
  const card=new Card()
  card.setConfig({unit:' W',decimal_places:0,sum:100,entities:[
    {entity:'switch.a',name:'Salon',power_w:15,group:' Oświetlenie '},
    {entity:'sensor.pc',name:'PC',group:' '},
    {entity:'light.b',power_w:8,group:'Oświetlenie'},
  ]})
  const states={'switch.a':{state:'on'},'light.b':{state:'on',attributes:{friendly_name:'Hol'}},'sensor.pc':{state:'50'}}
  card.hass={states}
  let html=render(card.render())
  assert.equal((html.match(/class="slice"/g)??[]).length,3)
  assert.match(html,/<title>Oświetlenie: 23 W<\/title>/)
  assert.match(html,/\(Salon 15 W, Hol 8 W\)/)
  assert.match(html,/<title>PC: 50 W<\/title>/)
  assert.match(html,/<title>Other: 27 W<\/title>/)
  states['switch.a'].state='unavailable'
  states['light.b'].state='off'
  html=render(card.render())
  assert.match(html,/\(Salon —\)/)
  assert.doesNotMatch(html,/Hol/)
  assert.match(html,/<title>Oświetlenie: —<\/title>/)
  states['light.b'].state='unknown'
  assert.match(render(card.render()),/<title>Oświetlenie: —<\/title>/)
  assert.throws(()=>card.setConfig({entities:[{entity:'sensor.a',group:1}]}),/group/)
})

function chartLabels(values, names = []) {
  const card = new Card()
  card.setConfig({entities:values.map((_,i)=>({entity:'sensor.x'+i,name:names[i] || 'X'+i}))})
  card.hass={states:Object.fromEntries(values.map((v,i)=>['sensor.x'+i,{state:String(v)}]))}
  const markup=render(card.render())
  const rows=[...markup.matchAll(/<text [^>]* x="(-?\d+(?:\.\d+)?)" y="(-?\d+)"[^>]*>([^<]*)<\/text>/g)]
  const slots=rows.map(([,x,y])=>y==='-9'||y==='153'?x+','+y:y)
  assert.equal(new Set(slots).size,rows.length)
  return rows.map(row=>row[3])
}

test('show up to five largest names, including smaller slices when space permits',()=>{
  assert.deepEqual(chartLabels([5,12,15,20,22,26]),['X5','X4','X3','X2','X1'])
  assert.deepEqual(chartLabels([20,20,20,20,20]),['X0','X1','X2','X3','X4'])
  assert.deepEqual(chartLabels([3,97]),['X1'])
  assert.deepEqual(chartLabels([0,0]),[])
})

test('prioritize large loads when arrows cluster, and keep short suffixes',()=>{
  const labels=chartLabels([205.5,32.4,16.1,12.1,20,73.3])
  assert.deepEqual(labels.slice(0,3),['X0','X5','X1'])
  assert.ok(labels.length>=3 && labels.length<=5)
  assert.deepEqual(chartLabels([100],['Listwa Biuro']),['Listwa Biuro'])
})

test('group and remainder names replace percentages and update on state changes',()=>{
  const card=new Card()
  card.setConfig({sum:100,unknownTitle:'Other',entities:[{entity:'sensor.a',group:'Room'},{entity:'sensor.b',name:'Desk'}]})
  const states={'sensor.a':{state:'20'},'sensor.b':{state:'19.9'}}
  card.hass={states}
  const markup=render(card.render())
  assert.match(markup,/stroke-linecap="round"/)
  for(const name of ['Room','Desk','Other']) assert.ok(markup.includes('>'+name+'</text>'))
  assert.doesNotMatch(markup,/%<\/text>/)
  states['sensor.a'].state='0'
  assert.doesNotMatch(render(card.render()),/Room/)
})

test('four quadrants get separate outside labels, fifth uses the centre',()=>{
  const card=new Card()
  card.setConfig({entities:Array.from({length:5},(_,i)=>({entity:'sensor.x'+i,name:'X'+i}))})
  card.hass={states:Object.fromEntries(card.config.entities.map(({entity})=>[entity,{state:'20'}]))}
  const markup=render(card.render())
  for(const x of [-8,152]) for(const y of [-9,153])
    assert.ok(markup.includes(`x="${x}" y="${y}"`))
  assert.equal(markup.match(/text-anchor="middle"/g).length,1)
  assert.equal(markup.match(/stroke-linecap="round"/g).length,4)
})
