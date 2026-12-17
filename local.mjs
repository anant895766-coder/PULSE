import {pathToFileURL} from 'node:url'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {createServer} from 'node:http'
import app from './worker/index.js'
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){try{process.loadEnvFile('.env.local')}catch(e){if(e.code!=='ENOENT')throw e}}
export function database(path=':memory:'){
 const db=new DatabaseSync(path)
 if(!db.prepare("select 1 from sqlite_master where name='events'").get())db.exec(readFileSync(new URL('./drizzle/0000_events.sql',import.meta.url),'utf8'))
 return {db,prepare(sql){
 const stmt=db.prepare(sql)
 let args=[]
 return {bind(...v){args=v;return this},all(){return {results:stmt.all(...args)}},first(){return stmt.get(...args)},run(){return stmt.run(...args)}}
 },batch(stmts){db.exec('BEGIN');try{for(const s of stmts)s.run();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}}
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
 const env={...process.env,DB:database('events.sqlite')}
 createServer(async(req,res)=>{
 try{
 let body=''
 for await(const c of req){body+=c;if(body.length>5000){res.writeHead(413).end();return}}
 const r=await app.fetch(new Request('http://'+req.headers.host+req.url,{method:req.method,headers:req.headers,body:body||undefined}),env)
 res.writeHead(r.status,Object.fromEntries(r.headers));res.end(await r.text())
 }catch{res.writeHead(400).end()}
 }).listen(8787,'127.0.0.1',()=>console.log('http://127.0.0.1:8787'))
}
