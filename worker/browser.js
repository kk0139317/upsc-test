import worker from './router.js'
import schema from './schema.js'
import initSqlJs from './sqlite.js'

const sessionKey='study-browser-session'
const session={token:sessionStorage.getItem(sessionKey)}
const sqlite=initSqlJs({locateFile:()=>new URL('./sqlite.wasm',import.meta.url).href})
const storage=new Promise((resolve,reject)=>{
 const request=indexedDB.open('study-revision',1)
 request.onupgradeneeded=()=>request.result.createObjectStore('workspace')
 request.onsuccess=()=>resolve(request.result)
 request.onerror=()=>reject(request.error)
})

function readSnapshot(store){
 return new Promise((resolve,reject)=>{
  const request=store.transaction('workspace').objectStore('workspace').get('database')
  request.onsuccess=()=>resolve(request.result)
  request.onerror=()=>reject(request.error)
 })
}

function writeSnapshot(store,revision,bytes){
 return new Promise((resolve,reject)=>{
  const transaction=store.transaction('workspace','readwrite')
  const workspace=transaction.objectStore('workspace')
  const request=workspace.get('database')
  let written=false
  request.onsuccess=()=>{
   if((request.result?.revision??0)!==revision)return
   workspace.put({revision:revision+1,bytes},'database')
   written=true
  }
  transaction.oncomplete=()=>resolve(written)
  transaction.onabort=()=>reject(transaction.error)
 })
}

function connect(database){
 function prepare(sql,args=[]){
  function rows(first){
   const statement=database.prepare(sql)
   try{
    statement.bind(args)
    if(first)return statement.step()?statement.getAsObject():null
    const results=[]
    while(statement.step())results.push(statement.getAsObject())
    return {results}
   }finally{statement.free()}
  }
  return {
   bind:(...values)=>prepare(sql,values),
   first:async()=>rows(true),
   all:async()=>rows(false),
   run:async()=>{
    database.run(sql,args)
    return {meta:{changes:database.getRowsModified()}}
   },
  }
 }
 return {prepare}
}

async function requestBrowser(request){
 const [{Database},store]=await Promise.all([sqlite,storage])
 const writes=request.method!=='GET'&&request.method!=='HEAD'
 for(let retry=0;retry<3;retry++){
  const snapshot=await readSnapshot(store)
  const database=new Database(snapshot?.bytes)
  const requestSession={...session}
  try{
   if(!snapshot)database.run(schema)
   const response=await worker.fetch(request.clone(),{DB:connect(database),session:requestSession})
   if(!writes||response.status>=500)return response
   if(!await writeSnapshot(store,snapshot?.revision??0,database.export()))continue
   if(requestSession.token!==session.token){
    if(requestSession.token)sessionStorage.setItem(sessionKey,requestSession.token)
    else sessionStorage.removeItem(sessionKey)
    session.token=requestSession.token
   }
   return response
  }finally{database.close()}
 }
 return Response.json({error:'Progress changed in another tab. Try again.'},{status:409})
}

let queue=Promise.resolve()
export function browserFetch(request){
 const result=queue.then(()=>requestBrowser(request))
 queue=result.catch(()=>{})
 return result
}
