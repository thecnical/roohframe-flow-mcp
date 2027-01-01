import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js'
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js'
import {z} from 'zod'
import {randomUUID} from 'node:crypto'
import {spawnSync,spawn} from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import {account,plan,browserPath,Store,need,input,output,root} from './core.js'
import {status,ask} from './link.js'
import {checkPage,openBrowser} from './background.js'

import {health,preview,story,storyboard,budget,waitJob,verify,assemble,authorized,media} from './production.js'
import {bindings} from './existing.js'
import {audioPlan,audioSpec,direct,directSpec,finishSpec,launchEdit,renderStatus,sheet} from './studio.js'
import {cast,castSpec,character,characters,saveCharacter,importClips,localSpec,audit} from './library.js'
import {audioName,audioPath,inspectAudio} from './studio.js'
import {captionSpec,saveCaptions,captionStatus,launchASR,setStatus} from './captions.js'
import {digest} from './core.js'
import {handoff} from './handoff.js'
import {review} from './review.js'
import {serve,openViewer} from './dashboard.js'
let monitor
const server=new McpServer({name:'roohframe-flow',version:'4.1.0'},{instructions:'Only the Roohframe Chrome extension may interact with Flow. No host computer-use or browser automation fallback. Use flow_plan offline and pass its planId with approved inputs. Run flow_check before spending, keep a stable key, user-approved image inputs and credit cap. Use flow_status to poll the worker. Never retry an uncertain click.'})
const store=new Store()
const runId={id:z.string().uuid()}
function tool(name,description,inputSchema,fn,read=false){
 server.registerTool(name,{description,inputSchema,annotations:{readOnlyHint:read,openWorldHint:['flow_diagnose','flow_check','flow_run','flow_collect','flow_resume'].includes(name),destructiveHint:['flow_run','flow_resume'].includes(name)}},async (args,extra)=>{
  try{
   const result=await fn(args,extra)
   return {content:[{type:'text',text:JSON.stringify(result)}],structuredContent:Array.isArray(result)?{items:result}:result}
  }
  catch(e){return {isError:true,content:[{type:'text',text:e.message.slice(0,480)}]}}
 })
}
function launch(j,collect=false,initial=false){
 need(j.engine==='extension','Legacy batch. Do not re-submit.')
 need(status(j.account).connected,'Extension offline. No new submission.')
 if(j.stage==='done')return store.info(j)
 if(collect)need(j.shots.some(s=>s.state==='submitted'),'No submitted shot to collect.')
 const live=store.db.prepare('SELECT pid FROM busy WHERE account=?').get(j.account)
 if(live){try{process.kill(live.pid,0);throw Error('Profile busy. Check flow_status before resuming this job.')}catch(e){if(e.code!=='ESRCH')throw e}}
 const child=spawn(process.execPath,[path.join(root,'src','run.js'),j.id,collect?'collect':initial?'initial':'run'],{windowsHide:true,stdio:'ignore',detached:true})
 child.unref()
 return {...store.info(j),worker:child.pid}
}
tool('flow_profiles','Extension connection status for both existing Chrome profiles and local reference files.',{},()=>({
 chrome:!!browserPath(),input,output,clips:fs.readdirSync(input).filter(n=>/\.mp4$/i.test(n)),audio:fs.readdirSync(input).filter(n=>/\.(wav|mp3|m4a|aac|flac|ogg|opus)$/i.test(n)),images:fs.readdirSync(input).filter(n=>/\.(png|webp|jpe?g)$/i.test(n)),profiles:account.options.map(status)
}),true)
tool('flow_login','Read the selected extension connection and one-time installation folder. No separate profile.',{account},({account:a})=>status(a),true)
tool('flow_check','Read live signed-in Flow workspace, Pro status and remaining credits through the background extension.',{account},async({account:a})=>{
 const id=randomUUID();store.lock(a,id);let b
 try{b=await openBrowser(a);return {account:a,...await checkPage(b.p)}}
 finally{try{await b?.close()}finally{store.unlock(a,id)}}
})
tool('flow_diagnose','Check a paired profile and inspect supported Flow navigation controls. No upload, generation or account switching.',{account},async({account:a})=>{
 const id=randomUUID();store.lock(a,id);let b
 try{
  b=await openBrowser(a)
  await checkPage(b.p)
  const {version,ui}=await ask(a,'inspect')
  const controls=(ui?.items||[]).map(x=>[x.t,x.text].filter(Boolean).join(' ')).filter(t=>/^(?:grid_view\s+)?(?:Projects|New project|add New project)\b/i.test(t)&&!/@/.test(t))
  return {account:a,version,controls,submitted:false}
 }finally{try{await b?.close()}finally{store.unlock(a,id)}}
})
tool('flow_plan','Validate inputs locally. Frames uses start and optional end image. Ingredients accepts 1 to 3 references.',plan.shape,preview,true)
tool('flow_run','Start authorized background generation and original MP4 collection. Stable key and credit cap required.',{...plan.shape,planId:z.string().regex(/^[a-f0-9]{64}$/),approved:z.literal(true)},({approved,planId,...args})=>{
 const checked=authorized(args,planId)
 need(bindings()[args.account]?.label,'Account is not paired. Use npm run setup.')
 need(status(args.account).connected,'Extension offline. No new submission.')
 const {job,fresh}=store.create(checked)
 return fresh?launch(job,false,true):store.info(job)
})
tool('flow_handoff','Return a local next step for a production role without private prompts, paths or links. Never authorizes spend.',runId,({id})=>handoff(store.get(id)),true)
tool('flow_status','Local job state, reservations and validated MP4 paths.',{id:z.string().uuid().optional()},({id})=>id?store.info(store.get(id)):store.list(),true)
tool('flow_pause','Pause before the next operation. In-flight actions can still finish.',runId,({id})=>store.pause(id))
tool('flow_resume','Continue authorized work without replaying submissions.',{...runId,approved:z.literal(true)},({id})=>launch(store.get(id)))
tool('flow_collect','Only collect the existing video, without generating a new clip.',runId,({id})=>launch(store.get(id),true))
tool('flow_frame','Export the last or first frame of a verified clip to Input for a follow-up shot. Local operation.',{...runId,shot:z.number().int().positive(),edge:z.enum(['first','last']).default('last')},({id,shot,edge})=>{
 const s=media(store.get(id),shot-1)
 const target=id+'-'+shot+'-'+edge+'.png'
 const out=path.join(input,target)
 if(fs.existsSync(out)){need(fs.lstatSync(out).isFile()&&fs.statSync(out).size>0,'Invalid cached frame');return {image:target}}
 const r=spawnSync('ffmpeg',['-loglevel','error','-n',...(edge==='last'?['-sseof','-0.5']:[]),'-i',s.file,...(edge==='last'?['-vf','reverse']:[]),'-frames:v','1','-threads','2',out],{windowsHide:true,timeout:35000})
 need(r.status===0&&fs.existsSync(out)&&fs.lstatSync(out).isFile()&&fs.statSync(out).size>0,'Could not extract frame')
 return {image:target}
})
tool('flow_health','Offline installation and extension diagnostics without account names, prompts or live checks.',{},health,true)
tool('flow_storyboard','Build an editable multi-shot plan with the same continuity details across all shots. Offline only.',story.shape,storyboard,true)
tool('flow_budget','UTC daily cap, local reservation totals and last observed balance. Not a live charge report.',{account},({account:a})=>budget(store,a),true)
tool('flow_wait','Wait locally for done or paused, or return progress after the timeout.',{...runId,seconds:z.number().int().min(1).max(60).default(15)},({id,seconds},extra)=>waitJob(store,id,seconds,async(progress,total,message)=>{
 const progressToken=extra._meta?.progressToken
 if(progressToken!==undefined)await extra.sendNotification({method:'notifications/progress',params:{progressToken,progress,total,message}})
},extra.signal),true)
tool('flow_verify','Check local MP4 containers, durations and dimensions for every shot.',runId,({id})=>({shots:verify(store.get(id))}),true)
tool('flow_export','Join compatible verified H.264 clips in optional one-based order. Keep original audio and every input. No credits.',{...runId,order:z.array(z.number().int().positive().max(100)).min(1).max(100).optional()},({id,order})=>assemble(store.get(id),order))
tool('flow_audio_plan','Measure a local Input recording and suggest Lite shot lengths on a 2-second grid. Does not upload audio or generate video.',audioSpec.shape,audioPlan,true)
tool('flow_direct','Turn an audio timeline, user actions and one visual description into a Lite request. linkFrames sends the previous last frame on each subsequent approved shot.',directSpec.shape,direct,true)
tool('flow_review','Inspect one verified clip. Return exact decoded frame count, audio metadata and a contact sheet from first to last frame.',{...runId,shot:z.number().int().min(1).max(100).default(1)},({id,shot})=>review(store.get(id),shot))
tool('flow_sheet','Create a local midpoint sheet from a contiguous range of completed clips. Up to 20 per page.',{...runId,first:z.number().int().min(1).max(100).default(1),limit:z.number().int().min(1).max(20).default(20)},({id,first,limit})=>sheet(store.get(id),first,limit))
tool('flow_finish','Start a local 30fps MP4 edit. Original voice track replaces generated sound. Last shot is trimmed to fit. Use flow_edit_status to collect.',finishSpec.shape,args=>launchEdit(store.get(args.id),args))
tool('flow_edit_status','Read local edit progress, final output or failure.',{...runId,renderId:z.string().uuid()},({id,renderId})=>renderStatus(store.get(id),renderId),true)
tool('flow_character_save','Save a local versioned character description with optional image hashes. No uploads.',character.shape,saveCharacter)
tool('flow_characters','List local character profiles and flag modified references.',{},characters,true)
tool('flow_cast','Build a local 8s-per-shot plan with one saved character. Review the returned request with flow_plan.',castSpec.shape,cast,true)
tool('flow_import','Import ordered, matching-aspect MP4s from Input for local editing. No uploads.',localSpec.shape,args=>importClips(store,args))
tool('flow_audit','Decode clips and flag black or frozen regions for human review. Times are relative to each clip.',{...runId,first:z.number().int().min(1).max(100).default(1),limit:z.number().int().min(1).max(8).default(4)},({id,first,limit})=>audit(store.get(id),first,limit),true)
const recording={audio:audioName,audioHash:z.string().regex(/^[a-f0-9]{64}$/)}
tool('flow_transcribe','Start a local draft transcript using optional offline faster-whisper. Check flow_caption_status for SRT and word timings.',{...recording,language:z.enum(['hi','en','ur','pa','auto']).default('auto')},args=>{
 need(digest(fs.readFileSync(audioPath(args.audio)))===args.audioHash,'Audio changed, check first')
 return launchASR(args)
})
tool('flow_caption_save','Save verified timed text as a new local SRT and JSON for the selected audio. Use seconds.',{...recording,cues:captionSpec.shape.cues},async({audio,audioHash,cues})=>{
 const {file,seconds}=await inspectAudio(audio)
 need(digest(fs.readFileSync(file))===audioHash,'Audio changed')
 const info=saveCaptions({audioHash,cues},seconds)
 setStatus(info.captionId,info)
 return info
})
tool('flow_caption_status','Get draft or reviewed caption status with up to 50 cues and local paths.',{captionId:z.string().uuid(),offset:z.number().int().min(0).default(0)},({captionId,offset})=>captionStatus(captionId,offset),true)
tool('flow_dashboard','Start a local read-only monitor on a private loopback URL for this MCP session. Only open on request. Pass id to focus a batch. Use show only when the user wants it opened. Never share the link.',{id:runId.id.optional(),show:z.boolean().default(false)},async({id,show})=>{
 if(id)store.get(id)
 monitor??=serve(store).catch(e=>{monitor=null;throw e})
 const {url:base,playing,activity,screen}=await monitor
 const url=base+(id?'#'+id:'')
 if(show){screen(id||null);openViewer(base)}
 return {url,readOnly:true,lastMediaJob:playing(),...activity(),scope:'Local viewer. Keep the link private.'}
})
server.server.onclose=()=>{monitor?.then(({host})=>{host.close();host.closeAllConnections()}).catch(()=>{})}
await server.connect(new StdioServerTransport())

