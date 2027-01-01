import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {execFileSync,spawnSync} from 'node:child_process'
import {installClients,validateLabels,makeBridge,root} from '../src/install.js'

const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'flow-v3-check-'))
process.env.ROOHFRAME_TEST=tmp
const {input,output,home,Store}=await import('../src/core.js')
assert.equal(home,tmp)
const {preview,storyboard,authorized,assemble,budget,verify,waitJob}=await import('../src/production.js')
const {start}=await import('../src/jobs.js')
const {db}=await import('../src/link.js')
const store=new Store()
const spec={account:'pro1',maxCredits:10,key:'test-v3',shots:[{prompt:'Paper plane at dusk'}]}
test('Client installation coexists, repeats cleanly and refuses collisions',()=>{
 const f=path.join(tmp,'Project One')
 fs.mkdirSync(path.join(f,'.codex'),{recursive:true})
 const tc=path.join(f,'.codex/config.toml'),cc=path.join(f,'.mcp.json')
 fs.writeFileSync(tc,'[mcp_servers.other]\ncommand="other"\n')
 fs.writeFileSync(cc,'{"mcpServers":{"other":{"command":"other"}}}')
 installClients(f);installClients(f)
 const c=JSON.parse(fs.readFileSync(cc))
 assert(c.mcpServers.other)
 assert.equal(c.mcpServers['roohframe-flow'].args[0],path.join(root,'src/server.js'))
 assert.equal(fs.readFileSync(tc,'utf8').split('[mcp_servers.roohframe-flow]').length,2)
 for(const dir of ['.agents','.claude'])for(const key of ['roohframe-flow','flow-director','flow-continuity','flow-producer','flow-editor','flow-reviewer']){
  for(const file of ['SKILL.md','agents/openai.yaml'])assert.equal(fs.readFileSync(path.join(f,dir,'skills',key,file),'utf8'),fs.readFileSync(path.join(root,'skills',key,file),'utf8'))
 }
 const changed=path.join(f,'.agents','skills','flow-reviewer','SKILL.md')
 fs.appendFileSync(changed,'edited')
 assert.throws(()=>installClients(f),/Skill conflict/)
 assert(fs.readFileSync(changed,'utf8').endsWith('edited'))
 fs.writeFileSync(tc,'[mcp_servers.roohframe-flow]\ncommand="other"\n')
 assert.throws(()=>installClients(f),/conflict/)
 assert(fs.readFileSync(tc,'utf8').includes('other'))
})
test('One and two profile builds have isolated origins and persistent IDs',()=>{
 assert.throws(()=>validateLabels({pro1:'test@example.org'}))
 assert.throws(()=>validateLabels({pro1:'River',pro2:'river'}))
 const a=makeBridge(tmp,{pro1:'River'})
 assert.equal(a.allowed_origins.length,1)
 const b=makeBridge(tmp,{pro1:'River',pro2:'Lake'})
 assert.equal(b.allowed_origins[0],a.allowed_origins[0])
 assert.notEqual(...b.allowed_origins)
 const manifest=JSON.parse(fs.readFileSync(path.join(tmp,'extension/pro1/manifest.json')))
 assert.deepEqual(manifest.host_permissions,['https://flow.google.com/*'])
 assert.equal(manifest.version,'4.1.0')
})
test('Native messaging handshake accepts configured ID only and maps both aliases',()=>{
 const frame=Buffer.from('{"hello":true}'),head=Buffer.alloc(4)
 head.writeUInt32LE(frame.length)
 const origins=JSON.parse(fs.readFileSync(path.join(tmp,'native.json'))).allowed_origins
 const connect=origin=>spawnSync(process.execPath,[path.join(root,'src/native.js'),origin],{input:Buffer.concat([head,frame]),timeout:8000,windowsHide:true,env:{...process.env,ROOHFRAME_TEST:tmp,NODE_TEST_CONTEXT:'child-v8'}})
 for(const [i,o] of origins.entries()){
  const r=connect(o);assert.equal(r.status,0,r.stderr.toString())
  assert.equal(r.stdout.readUInt32LE(),r.stdout.length-4)
  assert.equal(JSON.parse(r.stdout.subarray(4)).hello,'pro'+(i+1))
 }
 assert.notEqual(connect('chrome-extension://invalid/').status,0)
})
test('Storyboard, plan digest and changed reference safeguards',()=>{
 const ref=path.join(input,'ref.png')
 fs.writeFileSync(ref,Buffer.from('89504e470d0a1a0a0123','hex'))
 const {request,review}=storyboard({account:'pro1',key:'plan-it',maxCredits:11,continuity:'A single red umbrella',beats:[{action:'Lift it up',seconds:4},{action:'Rain falls',mode:'frames',images:['ref.png'],seconds:6}]})
 assert.equal(review.seconds,10)
 assert.equal(review.timeline[1].start,4)
 assert(request.shots.every(x=>x.prompt.includes('red umbrella')))
 assert.equal(authorized(request,review.planId).engine,'extension')
 assert.throws(()=>authorized({...request,maxCredits:100},review.planId))
 fs.appendFileSync(ref,'x')
 assert.throws(()=>authorized(request,review.planId))
 assert.equal(preview(spec).liveQuote,false)
})
test('Early pause stays paused and the profile lock is released',async()=>{
 const {job}=store.create(spec)
 store.pause(job.id)
 await start(store,job.id,{initial:true},{})
 const result=await waitJob(store,job.id,1)
 assert.equal(result.stage,'paused'); assert(result.hold)
 assert.equal(budget(store,'pro1').reservedAllTime,0)
 store.lock('pro1','x');store.unlock('pro1','x')
})
test('Mixed-state collection skips queued clips and never submits',async()=>{
 const j=store.create({...spec,key:'mixed',shots:[...spec.shots,...spec.shots]}).job
 j.shots[1].state='submitted';j.shots[1].cost=5;j.reserved=5;store.save(j)
 let sent=0,received=0
 await start(store,j.id,{collectOnly:true},{openBrowser:async()=>({p:{},close:async()=>{}}),checkPage:async()=>({workspace:true}),submitOnce:async()=>sent++,download:async()=>{received++;throw Error('still pending')}})
 assert.equal(sent,0);assert.equal(received,1)
 assert.equal(budget(store,'pro1').pendingReservations,5)
})
test('Local H.264 + AAC shot verification, export and full decode',async()=>{
 const j=store.create({...spec,key:'local',shots:[{aspect:'16:9',seconds:4},{aspect:'16:9',seconds:4}]}).job
 const dir=path.join(output,j.id);fs.mkdirSync(dir)
 for(const [i,s]of j.shots.entries()){
  s.file=path.join(dir,'00'+(i+1)+'.mp4')
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=c='+(i?'blue':'red')+':size=192x108:rate=24:duration=4','-f','lavfi','-i','anullsrc=r=48000:cl=stereo:d=4','-c:v','libx264','-c:a','aac','-pix_fmt','yuv420p',s.file],{windowsHide:true})
  s.state='done'
 }
 assert(verify(j).every(x=>x.valid))
 await assert.rejects(assemble(j,[1,1]))
 const cut=await assemble(j,[2,1])
 assert(Math.abs(cut.seconds-8)<.1)
 execFileSync('ffmpeg',['-v','error','-xerror','-i',cut.file,'-f','null','-'],{windowsHide:true})
 j.shots[0].file=path.join(tmp,'other.mp4')
 assert.equal(verify(j)[0].valid,false)
 await assert.rejects(assemble(j))
})
test.after(()=>{
 db.close();store.db.close()
 if(path.dirname(tmp)===os.tmpdir()&&path.basename(tmp).startsWith('flow-v3-check-'))fs.rmSync(tmp,{recursive:true,force:true})
})
