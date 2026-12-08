export const dashboardResource = '/local/manywidgets/dashboard.js'
export const widgets = [
  {id:'socket',type:'custom:manywidgets-socket',
    optionalEntities:[0,3,4,5],
    entities:['switch.smart_socket','sensor.socket_power','sensor.socket_energy','sensor.socket_current','sensor.socket_voltage','sensor.socket_energy_today'],
    yaml:([entity,power,energy,current,voltage,energyToday],options)=>[
      'type: custom:manywidgets-socket',
      'name: '+JSON.stringify(options.name || 'Smart socket'),
      ...(options.icon ? ['icon: '+JSON.stringify(options.icon)] : []),
      ...(entity ? ['entity: '+entity] : []),
      'power_entity: '+power,
      'energy_entity: '+energy,
      ...(energyToday ? ['energy_today_entity: '+energyToday] : []),
      ...(options.energyDisplay==='today' ? ['energy_display: today'] : []),
      ...(current ? ['current_entity: '+current] : []),
      ...(voltage ? ['voltage_entity: '+voltage] : []),
      'show_chart: '+(options.showChart!==false),
    ].join('\n')},
  {id:'energy-monitor',type:'custom:energy-monitor',
    entities:['sensor.home_power','sensor.home_energy','sensor.meter_temperature','sensor.meter_total_forward_active_energy'],
    fields:['powerSensor','energyTotal','temperature','historyEnergy'],
    yaml:(entities,options)=>energyYaml('energy-monitor',['power','energy','temperature','total_energy'],entities,options)},
  {id:'energy-mini',type:'custom:energy-mini',
    entities:['sensor.home_power','sensor.home_energy','sensor.line_voltage','sensor.line_current'],
    fields:['powerSensor','energyTotal','voltageSensor','currentSensor'],
    yaml:(entities,options)=>energyYaml('energy-mini',['power','energy','voltage','current'],entities,options)},
  {id:'nice-pie-chart',type:'custom:nice-pie-chart',
    entities:['sensor.kitchen_energy','sensor.office_energy','sensor.heating_energy'],
    fields:['series1','series2','series3'],
    yaml:(entities,options)=>[
      'type: custom:nice-pie-chart','title: '+JSON.stringify(options.name || 'Nice Pie Chart'),
      'unit: " kWh"','decimal_places: 1','entities:',...entities.map(entity=>'  - entity: '+entity),
    ].join('\n')},
]

export function resourceFor(widget) {
  return widget.id==='socket' ? dashboardResource : '/local/manywidgets/'+widget.id+'.js'
}

function energyYaml(type,keys,entities,options) {
  return ['type: custom:'+type,'title: '+JSON.stringify(options.name || type),'entities:',
    ...keys.map((key,index)=>'  '+key+': '+entities[index])].join('\n')
}

export function widgetYaml(widget, entities = widget.entities, options = {}) {
  if (entities.length !== widget.entities.length || entities.some((entity,index) => {
    if (entity==='' && widget.optionalEntities?.includes(index)) return false
    return !/^[a-z0-9_]+\.[a-z0-9_]+$/.test(entity) ||
      entity.split('.')[0] !== widget.entities[index].split('.')[0]
  })) throw new Error('invalidEntity')
  if (widget.id==='socket' && options.energyDisplay==='today' && !entities[5]) throw new Error('invalidEntity')
  return widget.yaml(entities,options)+'\n'
}
