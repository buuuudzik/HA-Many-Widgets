import {createServer} from 'node:http'
import {mkdir,readFile,rename,writeFile} from 'node:fs/promises'
import {createHash,randomUUID} from 'node:crypto'
import {join} from 'node:path'

async function installDashboardAssets(root) {
  const path = join(root,'www','manywidgets')
  const sources = ['socket-card.mjs','locale.mjs']
  const content = await Promise.all(sources.map(async name=>
    (await readFile(new URL('web/'+name,import.meta.url),'utf8')).replace("'./locale.mjs'","'./locale.js'")))
  const hash = createHash('sha256')
  for (const file of content) hash.update(file)
  const version = hash.digest('hex').slice(0,16)
  const destination = join(path,version)
  await mkdir(destination,{recursive:true})
  const atomic = async (target,body) => {
    const temporary = target+'.'+randomUUID()+'.tmp'
    await writeFile(temporary,body)
    await rename(temporary,target)
  }
  await Promise.all(sources.map((name,index)=>atomic(join(destination,name.replace(/\.mjs$/,'.js')),content[index])))
  await atomic(join(path,'version.json'), JSON.stringify({version}))
  await atomic(join(path,'dashboard.js'), await readFile(new URL('dashboard-loader.js',import.meta.url)))
}

if (process.env.MANY_WIDGETS_CONFIG) await installDashboardAssets(process.env.MANY_WIDGETS_CONFIG)


const assets = new Map([
  ['', ['index.html', 'text/html']], ['index.html', ['index.html', 'text/html']],
  ['app.mjs', ['app.mjs', 'text/javascript']], ['catalog.mjs', ['catalog.mjs', 'text/javascript']],
  ['socket-card.mjs', ['socket-card.mjs', 'text/javascript']], ['locale.mjs', ['locale.mjs', 'text/javascript']], ['style.css', ['style.css', 'text/css']],
])
const files = new Map(await Promise.all([...assets].map(async ([route, [name, mime]]) =>
  [route, {mime, body: await readFile(new URL('web/'+name, import.meta.url))}])))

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
