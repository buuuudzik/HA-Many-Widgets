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
]

export function widgetYaml(widget, entities = widget.entities, options = {}) {
  if (entities.length !== widget.entities.length || entities.some((entity,index) => {
    if (entity==='' && widget.optionalEntities?.includes(index)) return false
    return !/^[a-z0-9_]+\.[a-z0-9_]+$/.test(entity) ||
      entity.split('.')[0] !== widget.entities[index].split('.')[0]
  })) throw new Error('invalidEntity')
  if (options.energyDisplay==='today' && !entities[5]) throw new Error('invalidEntity')
  return widget.yaml(entities,options)+'\n'
}
