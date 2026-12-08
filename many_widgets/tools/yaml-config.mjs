import {parseDocument} from 'yaml'

export function parseWidgetYaml(source,expectedType) {
  if (source.length>24000) throw new Error('yamlTooLong')
  const document=parseDocument(source,{version:'1.2',schema:'core',uniqueKeys:true})
  const problem=document.errors[0] ?? document.warnings[0]
  if (problem) {
    const error=new Error('yamlInvalid')
    error.detail=problem.message
    throw error
  }
  let config
  try { config=document.toJS({maxAliasCount:0}) }
  catch { throw new Error('yamlInvalid') }
  if (!config || typeof config!=='object' || Array.isArray(config)) throw new Error('yamlMapping')
  if (config.type!==expectedType) {
    const error=new Error('yamlType')
    error.detail=expectedType
    throw error
  }
  return config
}
