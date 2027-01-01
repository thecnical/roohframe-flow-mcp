import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { home, need, profile, account } from './core.js'
import path from 'node:path'
import fs from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

import {alias,bridgeHome} from './adapter.js'
export const db=new DatabaseSync(path.join(bridgeHome,'bridge.sqlite'))
if(alias)db.exec('PRAGMA busy_timeout=5000')
else db.exec('PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS peer(a TEXT PRIMARY KEY, owner TEXT, t INTEGER); CREATE TABLE IF NOT EXISTS rpc(id TEXT PRIMARY KEY,a TEXT,owner TEXT,expires INTEGER,args TEXT,result TEXT);')
export function status(a){
 const row=db.prepare('SELECT * FROM peer WHERE a=?').get(account.parse(a))
 return {account:a,mode:alias?'existing-v2':'chrome-extension',connected:(!alias||alias===a)&&!!row&&Date.now()-row.t<6500,extensionFolder:path.join(bridgeHome,'extension',a),lastSeen:(!alias||alias===a)&&row?new Date(row.t).toISOString():null}
}
export async function ask(a,op,data={},ms=30000){
 need(status(a).connected,'Extension offline for '+a+'. Load its folder in the signed-in Chrome profile. No Computer Use fallback.')
 const id=randomUUID(),expires=Date.now()+ms
 db.prepare('INSERT INTO rpc VALUES(?,?,NULL,?,?,NULL)').run(id,a,expires,JSON.stringify({op,...data}))
 try{
  while(Date.now()<expires){
   const r=db.prepare('SELECT result FROM rpc WHERE id=?').get(id)
   if(r?.result){const result=JSON.parse(r.result);need(result.ok,result.error||'Extension failed');return result.value}
   await sleep(300)
  }
  throw Error(op+' timed out. Never repeat an uncertain click.')
 }finally{db.prepare('DELETE FROM rpc WHERE id=?').run(id)}
}
