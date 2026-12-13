export const wifiExample = {
  ssid:'Guest Wi-Fi', password:'example-guest-2026', show_qr:true,
}

export function wifiShareConfig(config) {
  const {ssid,password='',notes='',name='',show_qr=true} = config ?? {}
  if (typeof ssid !== 'string' || !ssid.trim() ||
      [ssid,password].some(value => typeof value !== 'string' || /[\r\n\0]/.test(value)) ||
      typeof notes !== 'string' || typeof name !== 'string' || typeof show_qr !== 'boolean') {
    throw new Error('wifiInvalid')
  }
  return {ssid,password,notes,name,show_qr}
}
