import {createClient} from '@libsql/client';
import worker from '../dist/server/index.js';
const client=createClient({url:process.env.TURSO_DATABASE_URL,authToken:process.env.TURSO_AUTH_TOKEN});
function stmt(sql,args=[]){return {bind:(...p)=>stmt(sql,p),first:async()=> (await client.execute({sql,args})).rows[0]??null,all:async()=>({results:(await client.execute({sql,args})).rows}),run:async()=>({meta:{changes:(await client.execute({sql,args})).rowsAffected}})}}
const DB={prepare:stmt};
export default async function handler(req,res){
 try{
 const headers=new Headers();for(const [k,v] of Object.entries(req.headers))if(v!=null)headers.set(k,Array.isArray(v)?v.join(', '):v);
 const host=req.headers.host;const proto=req.headers['x-forwarded-proto']||'https';
 const path=new URL(req.url,`${proto}://${host}`);const routed=path.searchParams.get('__route');if(routed){path.pathname='/api/'+routed;path.searchParams.delete('__route');}
 let body;if(!['GET','HEAD'].includes(req.method)){if(req.body!==undefined)body=typeof req.body==='string'?req.body:JSON.stringify(req.body);else{const chunks=[];for await(const c of req)chunks.push(c);body=Buffer.concat(chunks);}}
 const response=await worker.fetch(new Request(path,{method:req.method,headers,...(body===undefined?{}:{body})}),{DB});
 res.statusCode=response.status;for(const [k,v] of response.headers)res.setHeader(k,v);res.end(Buffer.from(await response.arrayBuffer()));
 }catch(e){console.error(e.message);res.status(500).json({error:'Server configuration or database error'});}
}
