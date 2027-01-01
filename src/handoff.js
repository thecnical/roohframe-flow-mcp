// Give focused skills a common view of a job. Never issue client actions.
export function handoff(job){
 const shots=job.shots.map((s,i)=>({shot:i+1,state:s.state,seconds:s.seconds,aspect:s.aspect}))
 const submitted=shots.filter(s=>s.state==='submitted').map(s=>s.shot)
 const completed=shots.filter(s=>s.state==='done').map(s=>s.shot)
 const local=job.engine==='local'
 const done=job.stage==='done'&&completed.length===shots.length
 let role='flow-producer',next='flow_wait',reason='Check status before any action.'
 if(done){
  role='flow-reviewer';next='flow_verify';reason='Review verified shots before delivery or editing.'
 }else if(local){
  role='flow-editor';next='flow_status';reason='Check original inputs. A local import cannot be generated.'
 }else if(job.stage==='paused'||job.hold){
  if(submitted.length){
   next='flow_collect';reason='After the worker releases the job, collect existing shots only. Never resubmit.'
  }else{
   next='flow_status';reason='Paused. Check the issue, previous approval and remaining cap. Do not auto-resume.'
  }
 }
 return {id:job.id,stage:job.stage,local,completed,submitted,shots,role,next,reason,canAuthorizeSpend:false,
  credits:{limit:job.maxCredits,reserved:job.reserved,remaining:job.maxCredits-job.reserved}}
}
