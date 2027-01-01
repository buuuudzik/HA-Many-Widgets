import {gateCommand} from './gate-config.mjs'
import {isSwitchedLoad,pieUnit} from './pie-config.mjs'
import {wifiExample,wifiShareConfig} from './wifi-share-config.mjs'
import {exampleGate,presenceHouseConfig,presenceHouseLocations} from "./presence-house-config.mjs"
import {isBooleanEntity,normalizeStabilityRange} from "./device-stability-config.mjs"
import {serverEntities,temperatureKeys,diskHistoryDays,loadHistoryMinutes} from "./server-usage-config.mjs"

export const dashboardResource = '/local/manywidgets/dashboard.js'
export const phaseSensors = {
  voltage:'voltageSensor',current:'currentSensor',power_factor:'powerFactor',
  power_active:'powerSensor',power_reactive:'reactivePower',power_apparent:'apparentPower',
  total_forward_active_energy:'energyTotal',total_forward_reactive_energy:'reactiveEnergy',
}
const doorDefaults = {
  lock: "lock.narcyzowa_budziki",
  contact: "binary_sensor.kontaktron_drzwi_wejsciowe_contact",
  autocloseEnabled: "input_boolean.drzwi_autozamykanie_wl_wyl",
  autocloseDuration: "input_number.drzwi_autozamykanie_czas",
  autocloseAt: "input_number.drzwi_autozamykanie_kiedy",
};

const kettleDefaults = {
  temperature:'sensor.czajnik_current_temperature',
  target:'number.czajnik_temperatura',
  duration:'number.czajnik_heat_preservation_time',
  keepWarm:'switch.czajnik_heat_preservation',
  start:'switch.czajnik_start',
  status:'sensor.czajnik_status',
}

const teslaKeys = ["front_driver_door", "front_passenger_door", "rear_driver_door", "rear_passenger_door", "frunk", "trunk", "charge_port_door", "charge_cable", "charging", "user_present", "speed", "shift_state", "charger_power", "battery_range", "battery_level", "charge_limit", "outside_temperature", "inside_temperature", "battery_min", "battery_max", "odometer", "external_charger_power", "charge_energy_added","energy_remaining","battery_heater","preconditioning_enabled"]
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
    phaseKeys:Object.keys(phaseSensors),
    yaml:(entities,options)=>energyYaml('energy-monitor',['power','energy','temperature','total_energy'],entities,options)},
  {id:'energy-mini',type:'custom:energy-mini',
    entities:['sensor.home_power','sensor.home_energy','sensor.line_voltage','sensor.line_current'],
    fields:['powerSensor','energyTotal','voltageSensor','currentSensor'],
    phaseKeys:['voltage','current','power_factor'],
    yaml:(entities,options)=>energyYaml('energy-mini',['power','energy','voltage','current'],entities,options)},
  {id:'nice-pie-chart',type:'custom:nice-pie-chart',
    entities:['sensor.kitchen_energy','sensor.office_energy','sensor.heating_energy','sensor.home_power'],
    optionalEntities:[1,2,3],
    fields:['series1','series2','series3','mainMeter'],
    yaml:([first,second,third,sum],options)=>{
      const items=[first,second,third].map((entity,i)=>({entity,power_w:options.seriesWatts?.[i]}))
      const unit=pieUnit(items,options.unit) ?? 'kWh'
      const precision=items.some(item=>isSwitchedLoad(item.entity)) ? ({kW:4,MW:7}[unit.trim()] ?? 1) : 1
      return [
      'type: custom:nice-pie-chart','title: '+JSON.stringify(options.name || 'Nice Pie Chart'),
      'unit: '+JSON.stringify(unit.trim() ? ' '+unit.trim() : ''),
      'decimal_places: '+precision, ...(sum ? ['sum: '+sum] : []), 'entities:',
      ...items.flatMap(({entity,power_w},index)=>entity?[
        '  - entity: '+entity,
        ...(isSwitchedLoad(entity) ? ['    power_w: '+power_w] : []),
        ...(options.seriesGroups?.[index]?.trim() ? ['    group: '+JSON.stringify(options.seriesGroups[index].trim())] : []),
        ...(options.seriesNames?.[index] ? ['    name: '+JSON.stringify(options.seriesNames[index])] : []),
      ]:[]),
    ].join('\n')}},
  {id:'server-usage',type:'custom:server-usage',
    entities:Object.values(serverEntities),
    optionalEntities:Object.keys(serverEntities).map((_,index)=>index),
    fields:Object.keys(serverEntities).map(key=>'server_'+key),
    yaml:(entities,options)=>{
      const selected=Object.keys(serverEntities).flatMap((key,index)=>entities[index]?[[key,entities[index]]]:[])
      const charts=temperatureKeys.filter(key=>options.charts?.[key]===true && selected.some(([metric])=>metric===key))
      return ['type: custom:server-usage',
        ...(Object.hasOwn(diskHistoryDays,options.disk_history) ? ['disk_history: '+options.disk_history] : []),
        ...(loadHistoryMinutes[options.load_history] > 0 ? ['load_history: '+options.load_history] : []),
        ...(options.name ? ['name: '+JSON.stringify(options.name)] : []),
        ...(options.temperature_view==='chart' ? ['temperature_view: chart'] : []),
        ...(selected.length ? ['entities:',...selected.map(([key,id])=>'  '+key+': '+id)] : ['entities: {}']),
        ...(charts.length ? ['charts:',...charts.map(key=>'  '+key+': '+options.charts[key])] : []),
      ].join('\n')
    }},
  {id:'device-stability',type:'custom:device-stability',
    entities:['binary_sensor.device_online'],fields:['stabilityEntity'],
    yaml:([entity],options)=>{
      const range=normalizeStabilityRange(options.default_range ?? undefined)
      if (!range) throw new Error('invalidRange')
      return ['type: custom:device-stability','entity: '+entity,
        ...(options.name ? ['name: '+JSON.stringify(options.name)] : []),
        'default_range: '+range,
        ...(options.show_legend === false ? ['show_legend: false'] : []),
      ].join('\n')
    }},
  {id:'presence-house',type:'custom:presence-house',
    entities:[...presenceHouseLocations.map(({entity})=>entity),exampleGate],
    fields:[...presenceHouseLocations.map(({label})=>label),'presenceGate'],
    optionalEntities:Array.from({length:presenceHouseLocations.length+1},(_,index)=>index),
    yaml:(entities,options)=>{
      const {title,zones}=presenceHouseConfig(entities,options.language ?? 'en',options.name,options.gateInverted)
      if (!zones.length || (entities.at(-1) && !zones.some(zone=>zone.gate_entity))) throw new Error('invalidEntity')
      return ['type: custom:presence-house','title: '+JSON.stringify(title),'zones:',...zones.flatMap(zone=>[
        '  - name: '+JSON.stringify(zone.name),
        ...Object.entries(zone).filter(([key])=>key!=='name').map(([key,value])=>'    '+key+': '+value),
      ])].join('\n')
    }},
  {id:'wifi-share',type:'custom:wifi-share',entities:[],
    yaml:(_,options)=>{
      const {ssid,password,notes,name,show_qr}=wifiShareConfig({...wifiExample,...options})
      return ['type: custom:wifi-share',
        'ssid: '+JSON.stringify(ssid),
        ...(password ? ['password: '+JSON.stringify(password)] : []),
        ...(name ? ['name: '+JSON.stringify(name)] : []),
        ...(notes ? ['notes: '+JSON.stringify(notes)] : []),
        ...(show_qr ? [] : ['show_qr: false']),
      ].join('\n')
    }},
  {id:'driveway-gate',type:'custom:driveway-gate',
    entities:['button.gate_step'],fields:['gatePulse'],
    yaml:([entity],{name,grayscale})=>[
      'type: custom:driveway-gate',
      ...(grayscale===false ? ['grayscale: false'] : []),
      ...(name ? ['title: '+JSON.stringify(name)] : []),
      'entity: '+entity,
    ].join('\n')},
  {id:'entrance-door',type:'custom:entrance-door',
    entities:Object.values(doorDefaults),
    fields:['doorLock','doorContact','doorAuto','doorDuration','doorDeadline'],
    optionalEntities:[2,3,4],
    yaml:(entities,{name})=>[
      'type: custom:entrance-door',
      ...(name ? ['title: '+JSON.stringify(name)] : []),
      'entities:',
      ...Object.keys(doorDefaults).flatMap((key,i)=>entities[i] ? ['  '+key+': '+entities[i]] : []),
    ].join('\n')},
  {id:'smart-kettle',type:'custom:smart-kettle',
    entities:Object.values(kettleDefaults),
    fields:['kettleTemperature','kettleTarget','kettleDuration','kettleKeep','kettlePower','kettleStatus'],
    yaml:(entities,{name,estimate_water,debug,capacity_l=1.7,power_w=2200})=>{
      if(!(capacity_l>0 && power_w>0 && Number.isFinite(capacity_l) && Number.isFinite(power_w)))throw new Error('Invalid kettle parameters')
      return [
      'type: custom:smart-kettle',
      'estimate_water: '+!!estimate_water,
      'capacity_l: '+capacity_l,
      'power_w: '+power_w,
      'debug: '+!!debug,
      ...(name ? ['title: '+JSON.stringify(name)] : []),
      'entities:',
      ...Object.keys(kettleDefaults).map((key,i)=>'  '+key+': '+entities[i]),
    ].join('\n')}},
  {id:'thermomix-tm7',type:'custom:thermomix-tm7',
    entities:['sensor.kuchnia_thermomix_tm7_cooking_state','device_tracker.thermomix_tm7','update.thermomix'],
    fields:['tmState','tmTracker','tmUpdate'],optionalEntities:[1,2],
    yaml:([entity,tracker,update],{name})=>{
      if (!entity.endsWith('_cooking_state')) throw new Error('invalidEntity')
      return ['type: custom:thermomix-tm7','entity: '+entity,
        ...(tracker ? ['tracker: '+tracker] : []),...(update ? ['update: '+update] : []),
        ...(name ? ['title: '+JSON.stringify(name)] : [])].join('\n')
    }},
  {id:'jura-z10',type:'custom:jura-z10',
    entities:['sensor.jura_status'],fields:['juraStatus'],
    yaml:([entity],{name})=>{
      if (!entity.endsWith('_status')) throw new Error('invalidEntity')
      return ['type: custom:jura-z10','entity: '+entity,
        ...(name ? ['title: '+JSON.stringify(name)] : [])].join('\n')
    }},
  {id:'tesla-model-y',type:'custom:tesla-model-y',
    optionalEntities:["odometer","charger_power","external_charger_power","charge_energy_added","energy_remaining","battery_heater","preconditioning_enabled"].map(key=>teslaKeys.indexOf(key)),
    fields:teslaKeys.map(key=>'tesla_'+key),
    entities:teslaKeys.map((key,i)=>(key==='charge_limit'?'number':['battery_heater','preconditioning_enabled'].includes(key)?'binary_sensor':i>=10?'sensor':i>=4 && i<=6?'cover':'binary_sensor')+'.my_car_'+key),
    yaml:(ids,{name})=>['type: custom:tesla-model-y','title: '+JSON.stringify(name || 'Model Y Performance'),
      'entities:',...teslaKeys.flatMap((key,i)=>ids[i]?['  '+key+': '+ids[i]]:[])].join('\n')},
]

export function resourceFor(widget) {
  return widget.id==='socket' ? dashboardResource : '/local/manywidgets/'+widget.id+'.js'
}

function energyYaml(type,keys,entities,options) {
  const phaseLines = options.phases?.some(phase=>Object.values(phase).some(Boolean))
    ? [type==='energy-monitor'?'  phases:':'phases:',...options.phases.flatMap(phase=>{
        const entries=Object.entries(phase).filter(([,entity])=>entity)
        const indent=type==='energy-monitor'?'    ':'  '
        return entries.length ? entries.map(([key,entity],index)=>indent+(index?'  ':'- ')+key+': '+entity)
          : [indent+'- {}']
      })] : []
  return ['type: custom:'+type,'title: '+JSON.stringify(options.name || type),
    ...(type==='energy-mini' && options.optimized===true ? ['optimized: true'] : []),'entities:',
    ...keys.map((key,index)=>'  '+key+': '+entities[index]),...phaseLines].join('\n')
}

export function widgetYaml(widget, entities = widget.entities, options = {}) {
  if (entities.length !== widget.entities.length || entities.some((entity,index) => {
    if (widget.id==='nice-pie-chart' && index<3 && isSwitchedLoad(entity)) return false
    if (widget.id==='driveway-gate') { gateCommand(entity); return false }
    if (widget.id==='device-stability') return !isBooleanEntity(entity)
    if (entity==='' && widget.optionalEntities?.includes(index)) return false
    return !/^[a-z0-9_]+\.[a-z0-9_]+$/.test(entity) ||
      entity.split('.')[0] !== widget.entities[index].split('.')[0]
  })) throw new Error('invalidEntity')
  if (widget.id==='socket' && options.energyDisplay==='today' && !entities[5]) throw new Error('invalidEntity')
  if (options.phases?.some(phase=>Object.entries(phase).some(([key,entity])=>
    entity && (!widget.phaseKeys?.includes(key) || !/^sensor\.[a-z0-9_]+$/.test(entity))))) throw new Error('invalidEntity')
  return widget.yaml(entities,options)+'\n'
}
