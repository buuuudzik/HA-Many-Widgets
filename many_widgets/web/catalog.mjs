export const dashboardResource = '/local/manywidgets/dashboard.js'
export const widgets = [
  {id:'socket',category:'controls',type:'custom:manywidgets-socket',preview:'socket',
    optionalEntities:[0,3,4],
    entities:['switch.smart_socket','sensor.socket_power','sensor.socket_energy','sensor.socket_current','sensor.socket_voltage'],
    yaml:([entity,power,energy,current,voltage],options)=>[
      'type: custom:manywidgets-socket',
      'name: '+JSON.stringify(options.name || 'Smart socket'),
      ...(options.icon ? ['icon: '+JSON.stringify(options.icon)] : []),
      ...(entity ? ['entity: '+entity] : []),
      'power_entity: '+power,
      'energy_entity: '+energy,
      ...(current ? ['current_entity: '+current] : []),
      ...(voltage ? ['voltage_entity: '+voltage] : []),
      'show_chart: '+(options.showChart!==false),
    ].join('\n')},
  {id:'light', category:'controls', type:'tile', entities:['light.living_room'], preview:'tile', sample:'70%', glyph:'☀',
    yaml:([entity])=>`type: tile\nentity: ${entity}\nfeatures:\n  - type: light-brightness`},
  {id:'switch', category:'controls', type:'button', entities:['switch.coffee_machine'], preview:'button', sample:'On', glyph:'⏻',
    yaml:([entity])=>`type: button\nentity: ${entity}\nshow_state: true\ntap_action:\n  action: toggle`},
  {id:'covers', category:'controls', type:'tile', entities:['cover.living_room'], preview:'tile', sample:'↑   ■   ↓', glyph:'▤',
    yaml:([entity])=>`type: tile\nentity: ${entity}\nfeatures:\n  - type: cover-open-close`},
  {id:'temperature', category:'climate', type:'thermostat', entities:['climate.living_room'], preview:'dial', sample:'21.5 °C', glyph:'♨',
    yaml:([entity])=>`type: thermostat\nentity: ${entity}`},
  {id:'weather', category:'climate', type:'weather-forecast', entities:['weather.home'], preview:'weather', sample:'18 °C', glyph:'☀',
    yaml:([entity])=>`type: weather-forecast\nentity: ${entity}\nforecast_type: daily`},
  {id:'battery', category:'monitoring', type:'gauge', entities:['sensor.phone_battery_level'], preview:'gauge', sample:'76%', glyph:'▰',
    yaml:([entity])=>`type: gauge\nentity: ${entity}\nmin: 0\nmax: 100\nneedle: true\nseverity:\n  red: 0\n  yellow: 20\n  green: 50`},
  {id:'trend', category:'monitoring', type:'history-graph', entities:['sensor.living_room_temperature'], preview:'graph', sample:'22.4 °C', glyph:'⌁',
    yaml:([entity])=>`type: history-graph\nhours_to_show: 24\nentities:\n  - ${entity}`},
  {id:'status', category:'monitoring', type:'entities', entities:['binary_sensor.front_door','binary_sensor.kitchen_window'], preview:'list', sample:'◉', glyph:'☷',
    yaml:(entities)=>`type: entities\nshow_header_toggle: false\nentities:\n${entities.map(entity=>'  - '+entity).join('\n')}`},
  {id:'presence', category:'monitoring', type:'entity', entities:['person.alex'], preview:'tile', sample:'⌂', glyph:'●',
    yaml:([entity])=>`type: entity\nentity: ${entity}`},
  {id:'tasks', category:'planning', type:'todo-list', entities:['todo.shopping_list'], preview:'list', sample:'✓', glyph:'☑',
    yaml:([entity])=>`type: todo-list\nentity: ${entity}`},
  {id:'calendar', category:'planning', type:'calendar', entities:['calendar.family'], preview:'calendar', sample:'12', glyph:'▦',
    yaml:([entity])=>`type: calendar\ninitial_view: listWeek\nentities:\n  - ${entity}`},
  {id:'scene', category:'controls', type:'button', entities:['scene.movie_night'], preview:'button', sample:'▶', glyph:'◐',
    yaml:([entity])=>`type: button\nentity: ${entity}\ntap_action:\n  action: perform-action\n  perform_action: scene.turn_on\n  target:\n    entity_id: ${entity}`},
]

export function widgetYaml(widget, entities = widget.entities, options = {}) {
  if (entities.length !== widget.entities.length || entities.some((entity,index) => {
    if (entity==='' && widget.optionalEntities?.includes(index)) return false
    return !/^[a-z0-9_]+\.[a-z0-9_]+$/.test(entity) ||
      entity.split('.')[0] !== widget.entities[index].split('.')[0]
  })) throw new Error('invalidEntity')
  return widget.yaml(entities,options)+'\n'
}
