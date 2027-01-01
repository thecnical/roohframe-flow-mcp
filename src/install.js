import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {execFileSync} from 'node:child_process'
import {createHash,generateKeyPairSync} from 'node:crypto'
import {fileURLToPath} from 'node:url'
export const root=fileURLToPath(new URL('../',import.meta.url))
export const host='com.roohframe.flow.v4'
const registry='HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts\\'+host
const read=p=>fs.existsSync(p)?fs.readFileSync(p,'utf8'):null
const json=o=>JSON.stringify(o,null,2)+'\n'
const title='roohframe-flow'
const write=(file,content)=>{
 fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700})
 fs.writeFileSync(file,content,{mode:0o600})
}
export function installClients(folder=root,server=path.join(root,'src','server.js')){
 const toml=path.join(folder,'.codex','config.toml'),claude=path.join(folder,'.mcp.json')
 const c=JSON.parse((read(claude)??'{}').replace(/^\uFEFF/,''))
 if(!c||typeof c!=='object'||Array.isArray(c))throw Error('Invalid Claude configuration')
 c.mcpServers??={}
 if(typeof c.mcpServers!=='object'||Array.isArray(c.mcpServers))throw Error('Invalid server map')
 const entry={type:'stdio',command:process.execPath,args:[server]}
 const prior=c.mcpServers[title]
 if(prior&&JSON.stringify(prior)!==JSON.stringify(entry))throw Error('Claude server name conflict. Existing settings unchanged.')
 const section='[mcp_servers.roohframe-flow]\ncommand = '+JSON.stringify(process.execPath)+'\nargs = ['+JSON.stringify(server)+']\nstartup_timeout_sec = 30\ntool_timeout_sec = 180\n'
 const old=read(toml)??''
 const existing=old.replace(/\r\n/g,'\n').includes(section)
 if(!existing&&old.includes(title))throw Error('Codex server name conflict. Existing settings unchanged.')
 const copies=[]
 for(const name of ['.claude','.agents']){
  for(const skill of [title,'flow-director','flow-continuity','flow-producer','flow-editor','flow-reviewer'])for(const f of ['SKILL.md','agents/openai.yaml']){
   const dest=path.join(folder,name,'skills',skill,f)
   const data=read(path.join(root,'skills',skill,f))
   if(!data)throw Error('Missing skill asset '+skill+'/'+f)
   if(read(dest)!==null&&read(dest)!==data)throw Error('Skill conflict at '+dest)
   copies.push([dest,data])
  }
 }
 if(!prior){c.mcpServers[title]=entry;write(claude,json(c))}
 if(!existing)write(toml,old+(old?'\n':'')+section)
 for(const [dest,data] of copies)if(!fs.existsSync(dest))write(dest,data)
}
export function validateLabels(labels){
 const keys=Object.keys(labels)
 if(!keys.length||keys.some(k=>!['pro1','pro2'].includes(k)))throw Error('Choose pro1 or pro2')
 const names=Object.values(labels)
 if(names.some(s=>typeof s!=='string'||s!==s.trim()||s.length<2||s.length>44||/[@\x00-\x1f]/.test(s)))throw Error('Enter the exact display name (2–44 characters), never an email or password.')
 if(new Set(names.map(x=>x.toLowerCase())).size!==names.length)throw Error('Use distinct account display names')
 return labels
}
export function makeBridge(dir,labels){
 validateLabels(labels)
 const origins=[],profiles={}
 for(const alias of ['pro1','pro2']){
  if(!labels[alias])continue
  const dest=path.join(dir,'extension',alias),file=path.join(dest,'manifest.json')
  const key=read(file)?JSON.parse(read(file)).key:generateKeyPairSync('rsa',{modulusLength:2048}).publicKey.export({type:'spki',format:'der'}).toString('base64')
  const id=createHash('sha256').update(Buffer.from(key,'base64')).digest('hex').slice(0,32).replace(/./g,c=>'abcdefghijklmnop'[parseInt(c,16)])
  origins.push('chrome-extension://'+id+'/')
  profiles[id]=alias
  write(file,json({manifest_version:3,name:'Roohframe Flow v4 '+alias,version:'4.1.0',key,background:{service_worker:'worker.js'},action:{default_title:'Roohframe '+alias+' • reconnect'},permissions:['nativeMessaging','scripting','alarms'],host_permissions:['https://flow.google.com/*']}))
  for(const f of ['worker.js','page.js'])fs.copyFileSync(path.join(root,'extension',f),path.join(dest,f))
 }
 const script=path.join(dir,process.platform==='win32'?'launch.cmd':'launch.sh')
 const native=path.join(root,'src','native.js')
 if(process.platform==='win32'){
  const escape=s=>s.replaceAll('%','%%')
  write(script,'@echo off\r\nchcp 65001 >nul\r\n"'+escape(process.execPath)+'" "'+escape(native)+'" "%~1"\r\n')
 }else{
  const quote=s=>"'"+s.replaceAll("'","'\\''")+"'"
  write(script,'#!/bin/sh\nexec '+quote(process.execPath)+' '+quote(native)+' "$1"\n')
  fs.chmodSync(script,0o700)
 }
 write(path.join(dir,'profiles.json'),json(profiles))
 write(path.join(dir,'existing-chrome.json'),json(Object.fromEntries(Object.entries(labels).map(([a,label])=>[a,{label}]))))
 const manifest={name:host,description:'Roohframe Flow v4 local bridge',path:script,type:'stdio',allowed_origins:origins}
 write(path.join(dir,'native.json'),json(manifest))
 return manifest
}
export function registration(dir,action){
 const config=path.join(dir,'native.json')
 if(process.platform==='win32'){
  const reg=(...args)=>execFileSync('reg.exe',args,{windowsHide:true,encoding:'utf8',stdio:['ignore','pipe','pipe']})
  let old=''
  try{old=reg('query',registry,'/ve')}catch(e){if(e.status!==1)throw e}
  if(old&&old.split(/REG_SZ\s+/i).at(-1).trim().toLowerCase()!==config.toLowerCase())throw Error('Another v4 registration exists. Disconnect it from its original folder first.')
  if(action==='install')reg('add',registry,'/ve','/t','REG_SZ','/d',config,'/f')
  if(action==='remove'&&old)reg('delete',registry,'/ve','/f')
 }else{
  if(!['linux','darwin'].includes(process.platform))throw Error('Unsupported native host platform')
  const dest=path.join(os.homedir(),process.platform==='darwin'?'Library/Application Support/Google/Chrome':'.config/google-chrome','NativeMessagingHosts',host+'.json')
  if(read(dest)&&JSON.parse(read(dest)).path!==path.join(dir,'launch.sh'))throw Error('A different v4 installation is registered.')
  if(action==='install')write(dest,read(config))
  if(action==='remove'&&read(dest))fs.unlinkSync(dest)
 }
}
