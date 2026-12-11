import {translate} from './locale.mjs'

export const presenceHouseLocations = [
  {label:'presenceBasement',floor:'basement',entity:'binary_sensor.basement_presence'},
  {label:'presenceGround',floor:0,entity:'binary_sensor.ground_floor_presence'},
  {label:'presenceFirst',floor:1,entity:'binary_sensor.first_floor_presence'},
  {label:'presenceFront',position:'front',entity:'binary_sensor.front_presence'},
  {label:'presenceBack',position:'back',entity:'binary_sensor.back_presence'},
  {label:'presenceGarden',position:'garden',entity:'binary_sensor.garden_presence'},
]
export const exampleGate = 'binary_sensor.driveway_gate_closed'

export function presenceHouseConfig(entities,language,title,gateInverted=false) {
  const gate = entities[presenceHouseLocations.length]
  return {
    title:title || translate('presence-house',language),
    zones:presenceHouseLocations.flatMap(({label,floor,position},index) => {
      const entity = entities[index]
      if (!entity) return []
      const zone = {name:translate(label,language),entity}
      if (!position) return [{...zone,floor}]
      return [{...zone,type:'outdoor',position,...(position === 'front' && gate ?
        {gate_entity:gate,...(gateInverted ? {gate_inverted:true} : {})} : {})}]
    }),
  }
}
