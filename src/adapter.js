// Opt-in transport for an already paired Windows Roohframe 2.1 connector.
// The production store, approval, files and estimates stay in v4.
import fs from 'node:fs'
import path from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {randomUUID} from 'node:crypto'
import {home,account,need} from './core.js'

export const alias=!process.env.NODE_TEST_CONTEXT&&process.env.ROOHFRAME_V2_ACCOUNT ? account.parse(process.env.ROOHFRAME_V2_ACCOUNT) : null
export const bridgeHome=alias ? path.join(process.env.LOCALAPPDATA,'RoohframeFlow') : home
export function existingLabel(){
 if(!alias)return
 need(!fs.existsSync(path.join(home,'native.json')),'Use the paired v4 host instead of compatibility mode.')
 for(const f of ['jobs.sqlite','bridge.sqlite','existing-chrome.json','native.json']){
  need(fs.lstatSync(path.join(bridgeHome,f)).isFile(),'Missing installed connector file')
 }
 const label=JSON.parse(fs.readFileSync(path.join(bridgeHome,'existing-chrome.json'),'utf8'))[alias]?.label
 need(typeof label==='string'&&label.length>=2&&label.length<=44&&!/[@\r\n]/.test(label),'Invalid existing pairing')
 return label
}
if(alias)existingLabel()

export function acquireTransport(a){
 if(!alias)return ()=>{}
 need(a===alias,'Select the configured account')
 const lock=new DatabaseSync(path.join(bridgeHome,'jobs.sqlite'))
 const id=randomUUID()
 try{
  lock.exec('PRAGMA busy_timeout=3000')
  const {changes}=lock.prepare('INSERT OR IGNORE INTO busy(account,pid,id) VALUES(?,?,?)').run(a,process.pid,id)
  need(changes===1,'Existing connector is busy. Finish its current job first.')
 }catch(e){lock.close();throw e}
 return ()=>{try{lock.prepare('DELETE FROM busy WHERE account=? AND pid=? AND id=?').run(a,process.pid,id)}finally{lock.close()}}
}
