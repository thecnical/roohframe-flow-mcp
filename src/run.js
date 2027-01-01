import {Store} from './core.js'
import {start} from './jobs.js'
import * as bridge from './background.js'
const db=new Store(),id=process.argv[2]
const j=db.get(id)
if(j.engine!=='extension')throw Error('Not an extension batch')
if(j.stage!=='done')await start(db,id,{collectOnly:process.argv[3]==='collect',initial:process.argv[3]==='initial'},bridge)
