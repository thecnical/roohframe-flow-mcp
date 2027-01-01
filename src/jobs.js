import fs from 'node:fs'
import path from 'node:path'
import {linkShot} from './continuity.js'
import {need,probe,output,digest} from './core.js'
import * as ui from './background.js'

export function start(store,id,{collectOnly=false,initial=false}={},adapter=ui){
 const a=store.get(id).account
 store.lock(a,id)
 let j
 try{
  j=store.get(id)
  need(j.stage!=='done','Already finished')
  if(j.hold&&initial){j.stage='paused';store.save(j);store.unlock(a,id);return}
  j.hold=false;j.stage='opening';delete j.issue;store.save(j)
 }catch(e){store.unlock(a,id);throw e}
 const run=async()=>{
  let browser
  function check(){need(!store.get(id).hold,'Paused by user. A pending Flow render may still complete.')}
  try{
   browser=await adapter.openBrowser(a)
   const p=browser.p
   if(j.shots.some(s=>s.state!=='done')){
    const status=await adapter.checkPage(p)
    need(status.workspace,'No ready Flow workspace. Check the signed-in Chrome extension and Flow workspace.')
   }
   const folder=path.join(output,j.id)
   fs.mkdirSync(folder,{recursive:true});need(!fs.lstatSync(folder).isSymbolicLink(),'Invalid output folder')
   const pending=Array.from(j.shots.entries()).filter(([,s])=>collectOnly?s.state==='submitted':s.state!=='done')
   // A delayed result can be collected after all the other approved shots.
   if(!collectOnly&&j.deferPending)pending.sort((a,b)=>Number(a[1].state==='submitted')-Number(b[1].state==='submitted'))
   let preparedCount=0
   for(const [i,s] of pending){
    if(s.state==='done')continue
    check()
    if(s.state!=='submitted'){
     need(!collectOnly,'Collection finished. Remaining shots require a generation request.')
     const limits=store.daily(a)
     need(limits.remaining!==0,'Daily account cap reached. No new preparation or submission.')
     j.stage='preparing';s.state='preparing';store.update(j)
     if(preparedCount++>0&&adapter.refresh)await adapter.refresh(p)
     linkShot(j,i)
     if(s.link)store.update(j)
     check();s.project=await adapter.newProject(p,s.project)
     store.update(j);check()
     const cost=await adapter.prepare(p,s.link?{...s,images:[s.link.name],hashes:[s.link.hash]}:s)
     need(Number.isInteger(cost)&&cost>=0&&cost+j.reserved<=j.maxCredits,'Credit limit reached or quote unavailable. No new submission.')
     if(j.maxPerShot!==undefined)need(cost<=j.maxPerShot,'Flow shot price has changed')
     check()
     // Commit intent before clicking. If Chrome disappears after this write, only collect.
     store.reserve(j,i,cost)
     check();await adapter.submitOnce(p,s)
    }
    check()
    j.stage='waiting';store.update(j)
    const basename=String(i+1).padStart(3,'0')+'.mp4'
    const file=path.join(folder,basename),tmp=file+'.part'
    if(fs.existsSync(file))need(fs.lstatSync(file).isFile(),'Invalid existing clip')
    if(fs.existsSync(tmp))need(fs.lstatSync(tmp).isFile(),'Invalid partial clip')
    if(!fs.existsSync(file)){
     await adapter.download(p,s,tmp,check)
     const v=probe(tmp)
     need((v.width<v.height)===(s.aspect==='9:16')&&Math.abs(v.seconds-s.seconds)<1.1,'Duration or aspect mismatch. Inspect the project and the partial download.')
     fs.renameSync(tmp,file)
    }
    s.video=probe(file);need((s.video.width<s.video.height)===(s.aspect==='9:16')&&Math.abs(s.video.seconds-s.seconds)<1.1,'Existing file does not match requested shot');s.clipHash=digest(fs.readFileSync(file));s.state='done';s.file=file;delete j.issue;store.update(j)
    fs.writeFileSync(path.join(folder,'manifest.json'),JSON.stringify(store.info(j),null,2))
   }
   j.stage=j.shots.every(s=>s.state==='done')?'done':'paused';store.update(j)
   fs.writeFileSync(path.join(folder,'manifest.json'),JSON.stringify(store.info(j),null,2))
  }catch(e){
   j.stage='paused';j.issue=String(e.message).split('\n')[0].replace(/https?:\/\/\S+/g,'[URL]').slice(0,280);store.update(j)
  }finally{
   try{await browser?.close()}finally{store.unlock(a,id)}
  }
 }
 return run()
}
