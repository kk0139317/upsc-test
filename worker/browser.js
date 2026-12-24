const sessionKey='study-browser-session'
const session={token:null}
try{session.token=sessionStorage.getItem(sessionKey)}catch{}
let runtime
function loadRuntime(){
 if(!runtime){
  runtime=Promise.all([import('./router.js'),import('./schema.js'),import('./sqlite.js')]).then(async ([router,schema,sqlite])=>{
   const {Database}=await sqlite.default({locateFile:()=>new URL('./sqlite.wasm',import.meta.url).href})
   return {worker:router.default,schema:schema.default,Database}
  }).catch(error=>{runtime=undefined;throw error})
 }
 return runtime
}
let storage
function openStorage(){
 if(!storage){
  storage=new Promise((resolve,reject)=>{
   const request=indexedDB.open('study-revision',1)
   request.onupgradeneeded=()=>request.result.createObjectStore('workspace')
   request.onsuccess=()=>{
    const database=request.result
    database.onversionchange=()=>{database.close();storage=undefined}
    resolve(database)
   }
   request.onerror=()=>reject(request.error)
  }).catch(error=>{storage=undefined;throw error})
 }
 return storage
}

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
 if(!session.token&&request.method==='GET'&&new URL(request.url).pathname==='/api/me'){
  return Response.json({error:'Sign in to your study account'},{status:401})
 }
 const [{worker,schema,Database},store]=await Promise.all([loadRuntime(),openStorage()])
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
    session.token=requestSession.token
    try{
     if(session.token)sessionStorage.setItem(sessionKey,session.token)
     else sessionStorage.removeItem(sessionKey)
    }catch{}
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
