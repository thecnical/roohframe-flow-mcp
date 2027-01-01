import {status} from './link.js'
import {account} from './core.js'
export function login(a){return status(a)}
if(process.argv[1]&&/[/\\]login\.js$/i.test(process.argv[1]))console.log(login(account.parse(process.argv[2])))
