import {need,readImage} from './core.js'
import {record,bindings} from './existing.js'
import {ask,status} from './link.js'
import fs from 'node:fs'
import {setTimeout as sleep} from 'node:timers/promises'
import {projectURL} from './flow.js'
import {alias,acquireTransport} from './adapter.js'
export async function openBrowser(a){
 need(status(a).connected,'Load the Chrome extension for '+a+' then retry. No Computer Use fallback.')
 const release=acquireTransport(a)
 const p={a}
 return {p,close:async()=>{try{await ask(a,'close',{},8000)}catch{}finally{release()}}}
}
export async function checkPage(p){
 const label=bindings()[p.a]?.label
 need(label,'No verified label for this account.')
 const result=await ask(p.a,'check',{label},73000)
 need(result.workspace&&result.pro&&Number.isSafeInteger(result.credits),'Flow Pro account not verified')
 p.credits=result.credits
 record({account:p.a,label,credits:result.credits,reset:result.reset,pro:result.pro,watermarkRequired:result.watermarkRequired})
 return result
}
export const refresh=checkPage
export async function newProject(p,prior){
 if(!prior&&alias){
  for(let i=0;i<20;i++){
   const snapshot=await ask(p.a,'inspect')
   if(snapshot.ui?.items?.some(x=>/^(?:add\s+)?New project$/i.test(x.t)))break
   await sleep(500)
  }
 }
 const project=prior?await ask(p.a,'reopen',{project:prior},78000):await ask(p.a,'new',{},85000)
 need(projectURL(project),'Unexpected new project location')
 return project
}
function light(s){
 return {prompt:s.prompt,model:s.model,aspect:s.aspect,seconds:s.seconds,mode:s.mode}
}
export async function prepare(p,s){
 const images=s.images.map((name,i)=>{
  const im=readImage(name)
  need(im.hash===s.hashes[i],'Reference changed')
  return {name,mimeType:im.mimeType,data:im.buffer.toString('base64')}
 })
 const cost=await ask(p.a,'prepare',{shot:light(s),project:s.project,images},170000)
 need(Number.isSafeInteger(cost)&&cost>=0&&cost<=p.credits,'Missing or unaffordable quote')
 return cost
}
export async function submitOnce(p,s){
 const result=await ask(p.a,'submit',{project:s.project,shot:light(s),cost:s.cost},73000)
 need(result===true,'No confirmation after click. Only collection allowed.')
 p.credits-=s.cost
}
export async function download(p,s,tmp,check){
 for(let i=0;i<100;i++){
  check()
  const r=await ask(p.a,'result',{project:s.project},48000)
  if(r?.data){
   const b=Buffer.from(r.data,'base64')
   need(b.length>5000&&b.toString('ascii',4,8)==='ftyp','Expected original MP4')
   fs.writeFileSync(tmp,b);return
  }
  await sleep(5400)
 }
 throw Error('Generation still pending. Run flow_collect on this job.')
}
