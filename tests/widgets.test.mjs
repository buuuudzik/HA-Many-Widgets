import {test} from 'node:test'
import assert from 'node:assert/strict'
import {resourceFor,widgets,widgetYaml} from '../many_widgets/web/catalog.mjs'
import {languages,resolveLanguage,translate} from '../many_widgets/web/locale.mjs'

globalThis.HTMLElement = class {}
globalThis.customElements = {get:()=>true}
const {dayStart,historyPoints} = await import('../many_widgets/web/socket-card.mjs')

test('each catalog entry generates YAML and has a translated title',()=>{
  for (const widget of widgets) {
    assert.ok(widgetYaml(widget).startsWith('type: '+widget.type+'\n'))
    for (const language of Object.keys(languages)) assert.notEqual(translate(widget.id,language),widget.id)
  }
  assert.equal(resolveLanguage('pl-PL'),'pl')
  assert.equal(resolveLanguage('ja'),'en')
})

test('Jura queue controls are translated in every supported language',()=>{
  for(const key of ['queue','queueAdd','queued','nextDrink','brewNext','favorites','addFavorite','history','historyHint','emptyList','listFull','moveUp','moveDown','savedRecipe','customRecipe'])
    for(const language of Object.keys(languages)) assert.notEqual(translate('jura_'+key,language),'jura_'+key)
})

test('imported cards keep independent resources and preserve the original socket URL',()=>{
  assert.deepEqual(widgets.map(resourceFor),[
    '/local/manywidgets/dashboard.js','/local/manywidgets/energy-monitor.js',
    '/local/manywidgets/energy-mini.js','/local/manywidgets/nice-pie-chart.js',
    '/local/manywidgets/server-usage.js','/local/manywidgets/device-stability.js','/local/manywidgets/presence-house.js',
    '/local/manywidgets/wifi-share.js','/local/manywidgets/driveway-gate.js','/local/manywidgets/entrance-door.js','/local/manywidgets/smart-kettle.js','/local/manywidgets/thermomix-tm7.js','/local/manywidgets/jura-z10.js','/local/manywidgets/tesla-model-y.js',
  ])
})
test('meter-only card omits the switch and supports custom name, icon and chart setting',()=>{
  const yaml=widgetYaml(widgets[0],['','sensor.power','sensor.energy','','',''],{
    name:'Room: "kitchen"',icon:'mdi:meter-electric-outline',showChart:false,
  })
  assert.match(yaml,/^power_entity: sensor\.power$/m)
  assert.match(yaml,/^energy_entity: sensor\.energy$/m)
  assert.match(yaml,/^show_chart: false$/m)
  assert.match(yaml,/^icon: "mdi:meter-electric-outline"$/m)
  assert.ok(yaml.includes('name: '+JSON.stringify('Room: "kitchen"')))
  assert.doesNotMatch(yaml,/^entity:|^current_entity:|^voltage_entity:/m)
  assert.throws(()=>widgetYaml(widgets[0],['light.a','sensor.b','sensor.c','','','']),/invalidEntity/)
  assert.throws(()=>widgetYaml(widgets[0],['','','sensor.c','','','']),/invalidEntity/)
})

test('the daily energy display is optional and requires a separate entity',()=>{
  const sensors=['','sensor.power','sensor.energy','','','sensor.energy_today']
  assert.doesNotMatch(widgetYaml(widgets[0]),/^energy_display:/m)
  const yaml=widgetYaml(widgets[0],sensors,{energyDisplay:'today'})
  assert.match(yaml,/^energy_entity: sensor\.energy$/m)
  assert.match(yaml,/^energy_today_entity: sensor\.energy_today$/m)
  assert.match(yaml,/^energy_display: today$/m)
  assert.throws(()=>widgetYaml(widgets[0],[...sensors.slice(0,5),''],{energyDisplay:'today'}),/invalidEntity/)
})

test('phase and pie fields generate the card-specific YAML',()=>{
  const phases=[{voltage:'sensor.l1'},{},{current:'sensor.l3'}]
  assert.match(widgetYaml(widgets[1],undefined,{phases}),/  phases:\n    - voltage: sensor\.l1\n    - \{\}\n    - current: sensor\.l3/)
  assert.match(widgetYaml(widgets[2],undefined,{phases}),/^phases:\n  - voltage: sensor\.l1/m)
  const yaml=widgetYaml(widgets[3],['sensor.kitchen','','','sensor.main'],{unit:'kW',seriesNames:['Kitchen: main']})
  assert.match(yaml,/^sum: sensor\.main$/m)
  assert.match(yaml,/^unit: " kW"$/m)
  assert.match(yaml,/^    name: "Kitchen: main"$/m)
  assert.doesNotMatch(yaml,/entity: *$/m)
})

test('the chart starts at HA midnight, including a daylight saving transition',()=>{
  assert.equal(new Date(dayStart(Date.parse('2026-03-29T13:00:00Z'),'Europe/Warsaw')).toISOString(),
    '2026-03-28T23:00:00.000Z')
  assert.equal(new Date(dayStart(Date.parse('2026-03-30T13:00:00Z'),'Europe/Warsaw')).toISOString(),
    '2026-03-29T22:00:00.000Z')
  assert.deepEqual(historyPoints([{lu:1,s:'0.3'},{lu:3,s:'unavailable'},{lu:4,s:'0'}],2000,4500,'kW'),[
    {time:2000,value:300},{time:3000,value:null},{time:4000,value:0},
  ])
})

test('pie generator keeps watts per switched series and a numeric main meter',()=>{
  const pie=widgets.find(widget=>widget.id==='nice-pie-chart')
  const ids=['switch.desk','sensor.pc','light.hall','sensor.total']
  const options={seriesWatts:[8.5,999,12]}
  const yaml=widgetYaml(pie,ids,options)
  assert.match(yaml,/unit: " W"/)
  assert.match(yaml,/switch.desk\n    power_w: 8.5/)
  assert.match(yaml,/light.hall\n    power_w: 12/)
  assert.doesNotMatch(yaml,/999/)
  assert.throws(()=>widgetYaml(pie,ids),/piePowerRequired/)
  assert.throws(()=>widgetYaml(pie,ids,{...options,unit:'Wh'}),/piePowerUnit/)
  assert.throws(()=>widgetYaml(pie,[...ids.slice(0,3),'switch.main'],options),/invalidEntity/)
})

test('pie YAML quotes group labels and skips blank groups',()=>{
  const pie=widgets.find(widget=>widget.id==='nice-pie-chart')
  const yaml=widgetYaml(pie,undefined,{seriesGroups:[' Lampy: dom ',' ','Lampy: dom']})
  assert.equal((yaml.match(/group: "Lampy: dom"/g)??[]).length,2)
  assert.equal((yaml.match(/group:/g)??[]).length,2)
})
