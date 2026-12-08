import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseWidgetYaml} from '../many_widgets/tools/yaml-config.mjs'

test('accepts a pasted card with nested configuration and YAML comments',()=>{
  const yaml='type: custom:nice-pie-chart\n# example\nentities:\n  - entity: sensor.kitchen\n    name: Kitchen\n'
  assert.deepEqual(parseWidgetYaml(yaml,'custom:nice-pie-chart'),{
    type:'custom:nice-pie-chart',entities:[{entity:'sensor.kitchen',name:'Kitchen'}],
  })
})
test('rejects malformed, duplicate, wrong-type, multi-card and aliased YAML',()=>{
  for (const [yaml,code] of [
    ['type: [','yamlInvalid'],
    ['type: custom:energy-mini\ntype: custom:energy-mini','yamlInvalid'],
    ['type: custom:energy-monitor','yamlType'],
    ['- type: custom:energy-mini','yamlMapping'],
    ['type: custom:energy-mini\nname: &x Test\ntitle: *x','yamlInvalid'],
  ]) assert.throws(()=>parseWidgetYaml(yaml,'custom:energy-mini'),new RegExp(code))
})
