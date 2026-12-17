import assert from 'node:assert/strict'
import {database} from './local.mjs'
import app from './worker/index.js'
const DB=database(process.argv.includes('--snapshot')?'events.sqlite':undefined)
const send=async(method,params={},id=1)=>app.fetch(new Request('https://test/mcp',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:id??undefined,method,params})}),{DB})
async function ask(question){
 const r=await (await send('tools/call',{name:'ask_events',arguments:{question}})).json()
 assert.ok(r.result,JSON.stringify(r.error));return r.result.structuredContent
}
assert.ok((await (await send('initialize')).json()).result.capabilities.tools)
assert.equal((await (await send('tools/list')).json()).result.tools.length,1)
assert.equal((await send('notifications/initialized',{},null)).status,202)
const page=await (await app.fetch(new Request('https://test/'),{})).text()
new Function(page.split('<script>')[1].split('</script>')[0])
const all=await ask('Count events by stage')
const total=DB.db.prepare('select count(distinct event_key) n from events').get().n
assert.ok(total>=10000);assert.equal(all.rows.reduce((n,r)=>n+r.n,0),total)
console.log(total,'unique events')
assert.equal((await ask('EV-00011')).rows[0].id,11)
assert.equal((await ask('Session 42')).rows[0].session,42)
assert.equal((await ask('Show the checkout funnel')).rows[0].value,3200)
assert.equal((await ask('payment failure rate by device')).rows.length,3)
assert.equal((await ask('Count failed payments by reason')).rows.length,4)
assert.equal((await ask('average payment latency by device')).rows.find(r=>r.label==='mobile').value,DB.db.prepare("select round(avg(ms),1) v from events where stage='payment' and device='mobile'").get().v)
const hits=await ask('Find gateway timeouts in India')
assert.ok(hits.rows.length&&hits.rows.every(r=>r.region==='India'&&r.detail.includes('timeout')))
assert.equal((await ask('EV-99999')).rows.length,0)
for(const q of ['EV-00011','Find gateway timeouts in India','Count events by stage','Average payment latency by device']){
 const times=[]
 for(let i=0;i<101;i++){const start=performance.now();await ask(q);if(i)times.push(performance.now()-start)}
 times.sort((a,b)=>a-b)
 console.log(q,'p50',times[49].toFixed(3),'p95',times[94].toFixed(3),'ms')
}
// Run the actual browser transport against the Worker and simulated proxy errors.
const transport=new Function('fetch',page.slice(page.indexOf('let seq='),page.indexOf('let init'))+';return call')
for(const fallback of [false,true]){
 const paths=[]
 const call=transport(async(path,opts)=>{
 paths.push(path)
 if(fallback&&path==='/api/events-rpc')return new Response('Not found',{status:404})
 return app.fetch(new Request('https://test'+path,opts),{DB})
 })
 await call('initialize')
 await call('notifications/initialized',{},true)
 const data=await call('tools/call',{name:'ask_events',arguments:{question:'Count events by stage'}})
 assert.equal(data.structuredContent.rows.reduce((sum,r)=>sum+r.n,0),13941)
 assert.equal(paths[0],'/api/events-rpc')
 assert.equal(paths.at(-1),fallback?'/':'/api/events-rpc')
}
await assert.rejects(transport(async()=>new Response('Not found',{status:404}))('initialize'),/HTTP 404/)
await assert.rejects(transport(async()=>new Response('Not found'))('initialize'),/Expected a JSON/)
console.log('Transport checks passed')
const {default:handler}=await import('./api/events-rpc.mjs')
for (const body of [{jsonrpc:'2.0',id:1,method:'initialize'},{jsonrpc:'2.0',id:2,method:'tools/call',params:{name:'ask_events',arguments:{question:'Count events by stage'}}}]){
 const res={setHeader(){},end(s){this.output=JSON.parse(s)}}
 await handler({method:'POST',headers:{host:'pulse.example',origin:'https://pulse.example','content-type':'application/json'},body},res)
 assert.equal(res.statusCode,200)
 if(body.id===2)assert.equal(res.output.result.structuredContent.rows.reduce((n,r)=>n+r.n,0),13941)
}
console.log('Vercel handler passed')
