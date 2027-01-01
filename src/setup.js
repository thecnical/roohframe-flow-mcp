import path from 'node:path'
import fs from 'node:fs'
import {createInterface} from 'node:readline/promises'
import {root,installClients,makeBridge,registration,validateLabels} from './install.js'
const dir=path.join(root,'.flow-local')
const mode=process.argv[2]||'--interactive'
async function main(){
 if(mode==='--disconnect'){registration(dir,'remove');console.log('Host disconnected. Remove the v4 extension from Chrome and restart Chrome. Jobs and media are retained.');return}
 if(!['--interactive','--offline'].includes(mode))throw Error('Use npm run setup, npm run offline or npm run disconnect')
 installClients()
 console.log('Codex and Claude Code project files ready at',root)
 if(mode==='--offline')return
 if(!process.stdin.isTTY)throw Error('Use a terminal to pair Chrome or run npm run offline.')
 const rl=createInterface({input:process.stdin,output:process.stdout})
 try{
  const query=async s=>(await rl.question(s)).trim()
  const first=await query('Exact Google display name for pro1 (blank to skip Chrome, never enter credentials): ')
  if(!first)return
  const second=await query('Optional second display name for pro2 (blank for one account): ')
  const labels=validateLabels(second?{pro1:first,pro2:second}:{pro1:first})
  const file=path.join(dir,'existing-chrome.json')
  if(fs.existsSync(file)){
   const old=JSON.parse(fs.readFileSync(file,'utf8'))
   if(Object.keys(old).some(k=>old[k].label!==labels[k]))throw Error('A linked alias cannot be reassigned. Keep the original binding to protect existing jobs.')
  }
  registration(dir,'check')
  makeBridge(dir,labels)
  registration(dir,'install')
  console.log('Chrome > chrome://extensions > Developer mode > Load unpacked. Use one folder in its matching signed-in profile.')
  for(const alias of Object.keys(labels))console.log(alias,path.join(dir,'extension',alias))
  console.log('Leave Chrome running. Restart your client in this directory, approve the project and call flow_health then flow_check.')
 }finally{rl.close()}
}
main().catch(e=>{console.error(e.message);process.exitCode=1})
