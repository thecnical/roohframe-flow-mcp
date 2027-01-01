import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {randomUUID} from 'node:crypto'
import {execFileSync} from 'node:child_process'
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'roohframe-'))
process.env.ROOHFRAME_DATA=temp
process.env.ROOHFRAME_TEST=temp
const {validate,input,Store,profile,browserPath,readImage}=await import('../src/core.js')
const ui=await import('../src/flow.js')
const {start}=await import('../src/jobs.js')
const db=new Store(temp)
test('Extension-only account selection and matching',async()=>{
 const {record,bindings}=await import('../src/existing.js')
 const {login}=await import('../src/login.js')
 for(const account of ['pro1','pro2']){
  const info={account,label:account,pro:true,credits:1500,reset:'5 Apr at 19:00',watermarkRequired:true}
  record(info)
  assert.throws(()=>record({...info,label:'different'}))
  assert.equal(login(account).mode,'chrome-extension')
  assert.equal(bindings()[account].credits,1500)
 }
 const {db:link}=await import('../src/link.js')
 link.close()
})
const base={key:'test',account:'pro1',shots:[{prompt:'A golden paper bird',seconds:4}],maxCredits:10}
const make=(data={})=>db.create(validate({...base,key:randomUUID(),...data})).job
test('Two observed credit display formats and ambiguous quotes',()=>{
 for(const reset of ['on 5 Apr at 19:00','Feb 14 at 4:00 PM']){
  const d=ui.balance('PRO\n1,500 Google Flow credits\nResets '+reset+'\nVisible watermarking is required in your region')
  assert.equal(d.credits,1500);assert.equal(d.reset,reset.replace(/^on /,''));assert.equal(d.watermarkRequired,true)
 }
 assert.notEqual(profile('pro1'),profile('pro2'))
 assert.equal(ui.quote('This generation costs 10 credits'),10)
 for(const v of ['left 10 credits','10 credits or 20 credits','9 credits per second','unknown','2.5 credits'])assert.equal(ui.quote(v),null)
 assert(!ui.projectURL('https://flow.google.com.evil.test/project/abcd'))
})
test('Confined input, duplicate keys and profile locks',()=>{
 assert.throws(()=>readImage('../ref.png'))
 assert.throws(()=>validate({...base,account:'pro3'}))
 assert.throws(()=>validate({...base,shots:[{prompt:'test',mode:'frames'}]}))
 assert(db.create(validate(base)).fresh);assert(!db.create(validate(base)).fresh)
 assert.throws(()=>db.create(validate({...base,maxCredits:20})))
 db.lock('pro1','a');assert.throws(()=>db.lock('pro1','b'));db.lock('pro2','c')
 db.unlock('pro1','a');db.unlock('pro2','c')
})
const fake={openBrowser:async()=>({p:{},close:async()=>{}}),checkPage:async()=>({workspace:true}),newProject:async()=>'https://flow.google.com/project/abc',prepare:async()=>10}
test('Unknown cost, paused batch and budget stop before submit',async()=>{
 let clicks=0
 for(const cost of [null,11,10]){
  const j=make()
  await start(db,j.id,{}, {...fake,prepare:async()=>{if(cost===10)db.pause(j.id);return cost},submitOnce:async()=>{clicks++}})
  assert.equal(db.get(j.id).stage,'paused')
 }
 assert.equal(clicks,0)
})
test('Recover an ambiguous click without resubmitting or switching profiles',async()=>{
 let clicks=0,downloads=0
 const j=make()
 const adapter={...fake,submitOnce:async()=>{clicks++;throw Error('lost connection')},download:async()=>{downloads++;throw Error('pending')}}
 await start(db,j.id,{},adapter);await start(db,j.id,{},adapter)
 assert.equal(clicks,1);assert.equal(downloads,1);assert.equal(db.get(j.id).reserved,10)
})
test('Reference, batch, media validation and no replay on collection',async()=>{
 const image='fixture.png',vid=path.join(temp,'clip.mp4')
 execFileSync('ffmpeg',['-loglevel','error','-f','lavfi','-i','color=navy:size=108x192:duration=4:rate=24','-c:v','libx264','-pix_fmt','yuv420p',vid],{windowsHide:true})
 execFileSync('ffmpeg',['-loglevel','error','-i',vid,'-frames:v','1',path.join(input,image)],{windowsHide:true})
 const j=make({maxCredits:30,shots:[base.shots[0],{...base.shots[0],mode:'ingredients',model:'Veo 3.1 Fast',images:[image]},{...base.shots[0],mode:'frames',images:[image,image]}]})
 let sent=0,calls=0
 const adapter={...fake,submitOnce:async()=>{sent++},download:async(p,s,d)=>{calls++;if(calls===2)throw Error('offline');fs.copyFileSync(vid,d)}}
 await start(db,j.id,{},adapter)
 assert.equal(sent,2)
 await start(db,j.id,{collectOnly:true},adapter)
 assert.equal(sent,2)
 assert.equal(db.get(j.id).shots[1].state,'done')
 await start(db,j.id,{},adapter)
 const result=db.get(j.id)
 assert.equal(result.stage,'done',result.issue)
 assert.equal(sent,3);assert.equal(result.reserved,30)
 assert(result.shots.every(x=>x.video.width===108&&x.video.seconds===4))
})
test('Per-shot cap blocks a higher quote even with a larger batch budget',async()=>{
 const j=make({maxPerShot:10,maxCredits:70})
 let clicked=false
 await start(db,j.id,{}, {...fake,prepare:async()=>20,submitOnce:async()=>{clicked=true}})
 assert.equal(clicked,false);assert.equal(db.get(j.id).reserved,0)
})
test('Delayed collection never causes a new click on the previous shot',async()=>{
 const j=make({deferPending:true,shots:[base.shots[0],base.shots[0]],maxCredits:20})
 j.shots[0].state='submitted';j.shots[0].project='https://flow.google.com/project/previous'
 j.reserved=10
 db.save(j)
 const actions=[]
 await start(db,j.id,{}, {...fake,submitOnce:async(p,s)=>actions.push('submit '+s.project.split('/').pop()),download:async(p,s,d)=>{actions.push('get '+s.project.split('/').pop());fs.copyFileSync(path.join(temp,'clip.mp4'),d)}})
 assert.deepEqual(actions,['submit abc','get abc','get previous'])
 assert.equal(db.get(j.id).stage,'done')
})
test.after(()=>{db.db.close();if(path.dirname(temp)===os.tmpdir()&&path.basename(temp).startsWith('roohframe-'))fs.rmSync(temp,{recursive:true,force:true})})
