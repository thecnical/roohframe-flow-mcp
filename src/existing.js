import {need,home,account} from './core.js'
import fs from 'node:fs'
import path from 'node:path'
import {z} from 'zod'
import {alias,existingLabel} from './adapter.js'
const config=path.join(home,alias?'observation-'+alias+'.json':'existing-chrome.json')
export function bindings(){
 const saved=fs.existsSync(config)?JSON.parse(fs.readFileSync(config,'utf8')):{}
 if(!alias)return saved
 const label=existingLabel()
 need(!saved[alias]||saved[alias].label===label,'Connector label changed. Review the pairing.')
 return {[alias]:saved[alias]||{label}}
}
export const live=z.object({account,label:z.string().min(1).max(44).regex(/^[^@\r\n]+$/),credits:z.number().int().nonnegative(),reset:z.string().max(55),pro:z.boolean(),watermarkRequired:z.boolean()})
export function record(data){
 const info=live.parse(data)
 const prior=bindings()
 if(prior[info.account])need(prior[info.account].label===info.label,'The active Google profile does not match the requested alias')
 const observed={...info,observedAt:new Date().toISOString(),source:'Visible Google Flow account menu via the local Flow extension'}
 prior[info.account]=observed
 const tmp=config+'.'+process.pid+'.tmp'
 fs.writeFileSync(tmp,JSON.stringify(prior,null,2),{mode:0o600});fs.renameSync(tmp,config)
 return observed
}

