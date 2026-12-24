import './build.mjs'
import {connect} from './db-local.mjs'
const {default:worker}=await import('../dist/server/index.js')
import {createServer} from 'node:http'
import fs from 'node:fs'
fs.mkdirSync('.local',{recursive:true})
const db=connect('.local/study.sqlite')
const arg=(name)=>{const i=process.argv.indexOf(name);return i>=0?process.argv[i+1]:null}
const host=arg('--host')||process.env.HOST||'127.0.0.1',port=Number(arg('--port')||process.env.PORT||4173)
createServer(async(req,res)=>{
 try{
  if(new URL(req.url,'http://localhost').pathname==='/study-desk.jpg'){
   const image=fs.readFileSync(new URL('../public/study-desk.jpg',import.meta.url))
   res.writeHead(200,{'content-type':'image/jpeg'});res.end(image);return
  }
  const chunks=[];for await(let c of req)chunks.push(c)
  let body=Buffer.concat(chunks),headers=new Headers()
  for(let [k,v] of Object.entries(req.headers))if(v!=null)headers.set(k,Array.isArray(v)?v.join(', '):v)
  const r=new Request('http://'+(req.headers.host||'localhost:'+port)+req.url,{method:req.method,headers,...(['GET','HEAD'].includes(req.method)?{}:{body})})
  const response=await worker.fetch(r,{DB:db})
  res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()))
 }catch(e){res.writeHead(500);res.end('Local server error')}
}).listen(port,host,()=>console.log('Dashboard: http://localhost:'+port))
