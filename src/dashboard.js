import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import {randomBytes} from 'node:crypto'
import {spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {Store,account,output,root,need} from './core.js'
import {status} from './link.js'
import {characters} from './library.js'
import {bindings} from './existing.js'
import {renderStatus} from './studio.js'
import {captionStatus} from './captions.js'

const validId='[a-f0-9-]{36}'
const mp4=new RegExp('^('+validId+')/((?:[0-9]{3}|(?:cut|edit)-'+validId+')\\.mp4)$')
function safeDir(id){
 const dir=path.join(output,id)
 need(fs.lstatSync(dir).isDirectory()&&fs.realpathSync(dir)===path.join(fs.realpathSync(output),id),'Invalid folder')
 return dir
}
export function snapshot(store,focus=null){
 const labels=bindings()
 const profiles=account.options.map(a=>{
  const s=status(a),item=labels[a]
  return {name:a,configured:!!item,connected:s.connected,balance:item?.credits??null,seen:item?.observedAt,daily:store.daily(a)}
 })
 const recent=store.list()
 if(focus&&!recent.some(j=>j.id===focus))recent.unshift(store.info(store.get(focus)))
 const jobs=recent.map(j=>{
  const clips=j.results.filter(x=>x.state==='done').map(x=>({name:'Shot '+x.shot,src:j.id+'/'+String(x.shot).padStart(3,'0')+'.mp4'}))
  const edits=[]
  try{
   const dir=safeDir(j.id)
   for(const name of fs.readdirSync(dir).filter(n=>/^edit-[a-f0-9-]{36}\.json$/.test(n)).sort((a,b)=>fs.statSync(path.join(dir,b)).mtimeMs-fs.statSync(path.join(dir,a)).mtimeMs).slice(0,10)){
    const id=name.slice(5,-5)
    const state=renderStatus({id:j.id},id)
    edits.push({id,state:state.state,done:state.done,total:state.total,size:state.size})
    if(state.state==='done')clips.unshift({name:'Edit '+id.slice(0,6),src:j.id+'/edit-'+id+'.mp4'})
   }
  }catch{}
  return {id:j.id,key:j.key,stage:j.stage,account:j.account,created:j.created,progress:j.progress,reserved:j.reserved,maxCredits:j.maxCredits,clips,edits}
 })
 const captions=fs.readdirSync(output).filter(n=>/^captions-[a-f0-9-]{36}\.status\.json$/.test(n)).map(name=>{
  try{
   const id=name.slice(9,-12),s=captionStatus(id)
   return {id,state:s.state,draft:s.draft,count:s.count,language:s.language}
  }catch{return null}
 }).filter(Boolean)
 return {jobs,profiles,cast:characters().items.map(c=>({name:c.name,count:c.images?.length||0,ready:c.ready})),captions}
}
function streamVideo(res,req,item,store){
 const [,id,name]=item
 const job=store.get(id)
 if(/^\d/.test(name))need(job.shots[Number(name.slice(0,3))-1]?.state==='done','Incomplete shot')
 const dir=safeDir(id),file=path.join(dir,name)
 const stat=fs.lstatSync(file)
 need(stat.isFile()&&stat.nlink===1&&stat.size>0,'Not media')
 const range=req.headers.range
 let start=0,end=stat.size-1
 if(range){
  const hit=/^bytes=(\d+)-(\d*)$/.exec(range)
  if(!hit||+hit[1]>end||(hit[2]&&+hit[2]<+hit[1])){res.writeHead(416,{'Content-Range':'bytes */'+stat.size});return res.end()}
  start=+hit[1];if(hit[2])end=Math.min(end,+hit[2])
  res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+stat.size)
 }
 res.writeHead(range?206:200,{'Content-Type':'video/mp4','Content-Length':end-start+1,'Accept-Ranges':'bytes'})
 const fileStream=fs.createReadStream(file,{start,end})
 fileStream.on('error',()=>res.destroy())
 res.on('close',()=>fileStream.destroy())
 fileStream.pipe(res)
}
export async function serve(store){
 let lastVideo=null,started=null,focus=null,opened=false
 const key='/'+randomBytes(24).toString('hex')+'/'
 const web={'':['index.html','text/html; charset=utf-8'],'app.js':['app.js','text/javascript; charset=utf-8'],'app.css':['app.css','text/css; charset=utf-8']}
 const host=http.createServer((req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Cross-Origin-Resource-Policy','same-origin')
  res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'none'")
  try{
   if(req.method!=='GET'||req.headers.host!=='127.0.0.1:'+host.address().port||!req.url.startsWith(key)||req.headers['sec-fetch-site']==='cross-site')throw Error()
   const name=req.url.slice(key.length)
   if(name==='')opened=true
   if(name==='screening'){
    res.setHeader('Content-Type','application/json')
    return res.end(JSON.stringify({focus}))
   }
   if(lastVideo&&name==='started/'+lastVideo){
    started=lastVideo
    res.writeHead(204);return res.end()
   }
   if(Object.hasOwn(web,name)){
    res.setHeader('Content-Type',web[name][1])
    return res.end(fs.readFileSync(path.join(root,'web',web[name][0])))
   }
   if(name==='state'){
    res.setHeader('Content-Type','application/json; charset=utf-8')
    return res.end(JSON.stringify(snapshot(store,focus)))
   }
   const movie=mp4.exec(name)
   if(movie){streamVideo(res,req,movie,store);if(res.statusCode<300)lastVideo=movie[1];return}
   if(/^captions-[a-f0-9-]{36}\.srt$/.test(name)){
    const file=path.join(output,name)
    need(fs.lstatSync(file).isFile()&&fs.statSync(file).nlink===1,'Invalid file')
    res.setHeader('Content-Type','text/plain; charset=utf-8')
    res.setHeader('Content-Disposition','attachment; filename="'+name+'"')
    return res.end(fs.readFileSync(file))
   }
   throw Error()
  }catch{if(!res.headersSent)res.writeHead(404);res.end()}
 })
 await new Promise((resolve,reject)=>host.once('error',reject).listen(0,'127.0.0.1',resolve))
 return {url:'http://127.0.0.1:'+host.address().port+key,host,playing:()=>lastVideo,screen:id=>{focus=id},activity:()=>({opened,started})}
}
if(path.resolve(process.argv[1]||'.')===fileURLToPath(import.meta.url)){
 const {url}=await serve(new Store())
 console.log('Roohframe Studio • Private local link. Do not share. Press Ctrl+C to stop.\n'+url)
 if(process.argv.includes('--open'))openViewer(url)
}
export function openViewer(url){
  need(/^http:\/\/127\.0\.0\.1:\d+\/[a-f0-9]{48}\/(?:#[a-f0-9-]{36})?$/.test(url),'Invalid viewer URL')
  const cmd=process.platform==='win32'?'rundll32.exe':process.platform==='darwin'?'open':'xdg-open'
  const proc=spawn(cmd,process.platform==='win32'?['url.dll,FileProtocolHandler',url]:[url],{windowsHide:true,stdio:'ignore'})
  proc.on('error',()=>console.error('Open the local link printed above.'))
}
