import {createServer} from 'node:http'
import {mkdir,readdir,readFile,rename,writeFile} from 'node:fs/promises'
import {createHash,randomUUID} from 'node:crypto'
import {join} from 'node:path'

const bundleDirectory = new URL('web/bundled/',import.meta.url)
const bundledFiles = await readdir(bundleDirectory)
const bundled = new Map(await Promise.all(bundledFiles.map(async name=>
  [name,await readFile(new URL(name,bundleDirectory))])))
const dashboardEntries = {
  'tesla-model-y.js':'tesla-model-y.js',
  'thermomix-tm7.js':'thermomix-tm7.js',
  'jura-z10.js':'jura-z10.js',
  'dashboard.js':'socket-card.js',
  'energy-monitor.js':'energy-monitor.js',
  'energy-mini.js':'energy-mini.js',
  'nice-pie-chart.js':'nice-pie-chart.js',
  'server-usage.js':'server-usage.js',
  'device-stability.js':'device-stability.js',
  'presence-house.js':'presence-house.js',
  'smart-kettle.js':'smart-kettle.js',
  'driveway-gate.js':'driveway-gate.js',
  'entrance-door.js':'entrance-door.js',
  'wifi-share.js':'wifi-share.js',
}

async function installDashboardAssets(root) {
  const path = join(root,'www','manywidgets')
  const content = new Map([...bundled].filter(([name])=>!name.startsWith('yaml-config.js')))
  for (const name of ['socket-card','locale']) {
    const source = await readFile(new URL('web/'+name+'.mjs',import.meta.url),'utf8')
    content.set(name+'.js',source.replace("'./locale.mjs'","'./locale.js'"))
  }
  const hash = createHash('sha256')
  for (const name of [...content.keys()].sort()) hash.update(name).update(content.get(name))
  const version = hash.digest('hex').slice(0,16)
  const destination = join(path,version)
  await mkdir(destination,{recursive:true})
  const atomic = async (target,body) => {
    const temporary = target+'.'+randomUUID()+'.tmp'
    await writeFile(temporary,body)
    await rename(temporary,target)
  }
  await Promise.all([...content].map(([name,body])=>atomic(join(destination,name),body)))
  const loader = await readFile(new URL('dashboard-loader.js',import.meta.url),'utf8')
  await Promise.all(Object.entries(dashboardEntries).map(([name,entry])=>
    atomic(join(path,name),loader.replace('CARD_ENTRY',entry))))
  await atomic(join(path,'version.json'), JSON.stringify({version}))
}

if (process.env.MANY_WIDGETS_CONFIG) await installDashboardAssets(process.env.MANY_WIDGETS_CONFIG)

const assets = new Map([
  ['', ['index.html', 'text/html']], ['index.html', ['index.html', 'text/html']],
  ['app.mjs', ['app.mjs', 'text/javascript']], ['catalog.mjs', ['catalog.mjs', 'text/javascript']],
  ['gate-config.mjs', ['gate-config.mjs', 'text/javascript']],
  ['pie-config.mjs', ['pie-config.mjs', 'text/javascript']],
  ['wifi-share-config.mjs', ['wifi-share-config.mjs', 'text/javascript']],
  ['presence-house-config.mjs', ['presence-house-config.mjs', 'text/javascript']],
  ['device-stability-config.mjs', ['device-stability-config.mjs', 'text/javascript']],
  ['server-usage-config.mjs', ['server-usage-config.mjs', 'text/javascript']],
  ['socket-card.mjs', ['socket-card.mjs', 'text/javascript']], ['locale.mjs', ['locale.mjs', 'text/javascript']], ['style.css', ['style.css', 'text/css']],
])
const files = new Map(await Promise.all([...assets].map(async ([route, [name, mime]]) =>
  [route, {mime, body: await readFile(new URL('web/'+name, import.meta.url))}])))

for (const [name,body] of bundled) {
  if (name.endsWith('.js')) files.set('bundled/'+name,{body,mime:'text/javascript'})
}

createServer((request, response) => {
  const reply = (status, headers = {}, body = '') => {
    response.writeHead(status, {'X-Content-Type-Options':'nosniff', ...headers})
    response.end(request.method === 'HEAD' ? undefined : body)
  }
  if (process.env.MANY_WIDGETS_INGRESS_ONLY && !['172.30.32.2','::ffff:172.30.32.2'].includes(request.socket.remoteAddress)) return reply(403)
  if (!['GET','HEAD'].includes(request.method)) return reply(405, {Allow:'GET, HEAD'})
  const file = files.get(request.url.split('?')[0].replace(/^\//, ''))
  if (!file) return reply(404)
  reply(200, {
    'Content-Type':file.mime+'; charset=utf-8',
    'Cache-Control':'no-cache',
    'Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'",
  }, file.body)
}).listen(Number(process.env.MANY_WIDGETS_PORT || 8099), '0.0.0.0')
