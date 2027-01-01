importScripts('page.js')
// Inactive tabs can throttle timers. Keep timing in the extension service worker.
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
 if(sender.id!==chrome.runtime.id||!sender.url?.startsWith('https://flow.google.com/')||!Number.isInteger(msg.pause)||msg.pause<100||msg.pause>3000)return false
 setTimeout(()=>reply(true),msg.pause)
 return true
})
let activeRequest=false,port=null,activeTab=null,account=null,prepared=null
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
const canonical=u=>u?.split(/[?#]/)[0].replace(/\/$/,'')
const validProject=u=>/^https:\/\/flow\.google\.com\/project\/[a-zA-Z0-9_-]+$/.test(u)
async function newTab(url='https://flow.google.com/'){
 if(url!=='https://flow.google.com/'&&!validProject(url))throw Error('Invalid destination')
 const tab=await chrome.tabs.create({url,active:false})
 activeTab=tab.id
 return await loaded()
}
async function loaded(project=false){
 for(let i=0;i<60;i++){
  const t=await chrome.tabs.get(activeTab)
  if(t.status==='complete'&&t.url?.startsWith('https://flow.google.com/')&&(!project||validProject(canonical(t.url)))){
   await sleep(600);return project?canonical(t.url):t.url
  }
  await sleep(400)
 }
 throw Error('Flow tab did not load. '+JSON.stringify(await describe()).slice(0,132))
}
async function run(args){
 if(!activeTab)throw Error('Missing extension tab')
 const out=await chrome.scripting.executeScript({target:{tabId:activeTab},func:flowPage,args:[args]})
 if(out[0]?.result?.flowError)throw Error(out[0].result.flowError)
 if(out[0]?.result===undefined)throw Error('Page changed while reading '+args.op)
 return out[0].result
}
async function closeTab(){
 const id=activeTab;activeTab=null;prepared=null
 if(id){const t=await chrome.tabs.get(id).catch(()=>null)
  if(t?.url?.startsWith('https://flow.google.com/')&&!t.active)await chrome.tabs.remove(id).catch(()=>{})}
}
async function describe(){
 if(!activeTab)return {version:chrome.runtime.getManifest().version,tab:false}
 const t=await chrome.tabs.get(activeTab).catch(()=>null)
 if(!t?.url?.startsWith('https://flow.google.com/'))return {tab:false}
 return {version:chrome.runtime.getManifest().version,url:new URL(t.url).pathname,state:t.status,ui:await run({op:'inspect'})}
}
async function task(req){
 if(req.op==='inspect')return describe()
 if(req.op==='reload'){await closeTab();setTimeout(()=>chrome.runtime.reload(),600);return 'reloading'}
 if(req.op==='reopen'){
   if(!validProject(req.project))throw Error('Invalid project')
   await closeTab();await newTab(req.project);return run({op:'ready'})
 }
 if(req.op==='check'){await closeTab();await newTab();return run(req)}
 if(req.op==='close'){await closeTab();return true}
 if(req.op==='new'){
  if(!activeTab||(await chrome.tabs.get(activeTab)).url!=='https://flow.google.com/'){await closeTab();await newTab()}
  const before=(await chrome.tabs.query({url:'https://flow.google.com/*'})).map(t=>t.id)
  const opener=activeTab
  await run(req).catch(async e=>{if(!validProject(canonical((await chrome.tabs.get(activeTab)).url)))throw e})
  for(let k=0;k<32;k++){
   const tabs=await chrome.tabs.query({url:'https://flow.google.com/*'})
   const spawned=tabs.filter(t=>!before.includes(t.id)&&t.openerTabId===opener&&validProject(canonical(t.url)))
   if(spawned.length===1){await closeTab();activeTab=spawned[0].id;break}
   if(validProject(canonical(tabs.find(t=>t.id===opener)?.url)))break
   await sleep(400)
  }
  const url=await loaded(true)
  if(await run({op:'ready'})!==url)throw Error('Project mismatch')
  return url
 }
 if(req.op==='prepare'){
  let cost
  try{cost=await run(req)}catch(e){
   if(!req.images?.length||!e.message.includes('Reference unavailable'))throw e
   // Never repeat an upload on a timeout. Reopen and check the existing tile.
   await closeTab();await newTab(req.project)
   if(await run({op:'ready'})!==req.project)throw Error('Project mismatch')
   cost=await run({...req,existingOnly:true})
  }
  prepared={project:req.project,cost,shot:JSON.stringify(req.shot),count:req.images.length}
  return cost
 }
 if(req.op==='submit'){
  if(!prepared||req.project!==prepared.project||req.cost!==prepared.cost||JSON.stringify(req.shot)!==prepared.shot)throw Error('No matching prepared shot')
  req.count=prepared.count;prepared=null;return run(req)
 }
 if(req.op==='result'){
  if(!validProject(req.project))throw Error('Bad project')
  const current=activeTab?await chrome.tabs.get(activeTab).catch(()=>null):null
  if(canonical(current?.url)!==req.project&&!current?.url?.startsWith(req.project+'/edit/')){await closeTab();await newTab(req.project)}
  const result=await run(req)
  if(!result?.src)return result
  const u=new URL(result.src)
  if(u.protocol!=='https:'||!/(^|\.)googleusercontent\.com$|^flow-content\.google$|^storage\.googleapis\.com$|^flow\.google\.com$/.test(u.hostname))throw Error('Unsupported original media location')
  const r=await fetch(u,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'})
  const b=await r.blob()
  if(!r.ok||!b.type.startsWith('video/')||b.size>36000000)throw Error('Original media unavailable')
  const fr=new FileReader();return new Promise((resolve,reject)=>{fr.onload=()=>resolve({data:fr.result.split(',')[1]});fr.onerror=reject;fr.readAsDataURL(b)})
 }
 throw Error('Unsupported operation')
}
function badge(text,color){chrome.action.setBadgeText({text});chrome.action.setBadgeBackgroundColor({color})}
function connect(){
 if(port)return
 const p=chrome.runtime.connectNative('com.roohframe.flow.v4')
 port=p
 const chunks=new Map()
 p.onDisconnect.addListener(()=>{void chrome.runtime.lastError;port=null;account=null;prepared=null;badge('OFF','#b55024')})
 p.onMessage.addListener(async m=>{
  if(m.hello){account=m.hello;badge(account==='pro2'?'P2':'P1','#14785e');return}
  const {id,part,last,expires}=m
  chunks.set(id,(chunks.get(id)||'')+part)
  if(!last)return
  const raw=chunks.get(id);chunks.delete(id)
  try{
   const req=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(raw),x=>x.charCodeAt(0))))
   if(!account||Date.now()>expires)throw Error('Expired request')
   if(activeRequest)throw Error('Another request is still active. Check the batch before resuming.')
   let value
   activeRequest=true
   try{value=await task({...req,expires})}finally{activeRequest=false}
   p.postMessage({id,ok:true,value})
  }catch(e){
   const msg=String(e?.message||'Extension operation failed').split('\n')[0].replace(/https?:\/\/\S+/g,'[url]').slice(0,170)
   try{p.postMessage({id,ok:false,error:msg})}catch{}
  }
 })
 p.postMessage({hello:true})
}
chrome.action.onClicked.addListener(connect)
chrome.runtime.onInstalled.addListener(()=>{chrome.alarms.create('link',{periodInMinutes:1});connect()})
chrome.alarms.onAlarm.addListener(connect)
chrome.runtime.onStartup.addListener(connect)
connect()
