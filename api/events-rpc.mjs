import {database} from '../local.mjs'
import app from '../worker/index.js'
// Read-only demo. No writes to Vercel's application filesystem.
let db
export async function routeHandler(req,res,path='/api/events-rpc'){
 try{
 const origin='https://'+req.headers.host
 const raw=typeof req.body==='string'?req.body:JSON.stringify(req.body)
 const request=new Request(new URL(path,origin),{
 method:req.method,headers:req.headers,body:req.method==='POST'?raw:undefined
 })
 db??=database()
 const result=await app.fetch(request,{DB:db,DATABASE_URL:process.env.DATABASE_URL,JWT_SECRET:process.env.JWT_SECRET,NODE_ENV:process.env.NODE_ENV,LLM_KEY:process.env.LLM_KEY,LLM_MODEL:process.env.LLM_MODEL,LLM_URL:process.env.LLM_URL})
 res.statusCode=result.status
 result.headers.forEach((v,k)=>res.setHeader(k,v))
 res.setHeader('Cache-Control','no-store')
 res.end(await result.text())
 }catch(e){
 console.error(e.message)
 res.statusCode=500
 res.setHeader('Content-Type','application/json')
 res.end(JSON.stringify({jsonrpc:'2.0',id:null,error:{code:-32603,message:'Could not start the event service.'}}))
 }
}
export default function handler(req,res){return routeHandler(req,res,'/api/events-rpc')}
