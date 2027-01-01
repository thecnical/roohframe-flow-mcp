const $=id=>document.getElementById(id)
const el=(tag,text,cls)=>{
 const node=document.createElement(tag)
 if(text!==undefined)node.textContent=text
 if(cls)node.className=cls
 return node
}
function row(parent,left,right){
 const box=el('div',undefined,'row')
 box.append(left,right)
 parent.append(box)
 return box
}
let data=null,prev='',loading=false
let focusId=location.hash.slice(1)
function showJobs(){
 if(!data)return
 const filter=$('filter').value,search=$('search').value.toLowerCase()
 const items=data.jobs.filter(j=>(filter==='all'||(filter==='active'?!['done','paused'].includes(j.stage):j.stage===filter))&&(j.key+' '+j.id).toLowerCase().includes(search))
 const list=$('jobs')
 list.replaceChildren()
 if(!items.length){
  const box=el('div',undefined,'empty')
  box.append(el('strong',data.jobs.length?'No matching jobs':'Ready for the first scene'),el('span',data.jobs.length?'Try another search or filter.':'Import your own clips or plan a Flow batch in your client.'))
  list.append(box)
 }
 for(const j of items){
  const a=el('article')
  row(a,el('strong',j.key,'name'),el('span',j.stage==='done'?'Completed':j.stage,'tag '+j.stage))
  a.append(el('div',j.account+'   /   '+new Date(j.created).toLocaleString()+'   /   '+j.id.slice(0,8),'muted'))
  const bar=el('progress');bar.max=j.progress.total;bar.value=j.progress.completed
  bar.setAttribute('aria-label',j.key+' progress')
  a.append(bar,el('div',j.progress.completed+' of '+j.progress.total+' clips  ·  '+(j.account==='local'?'Local import':j.reserved+' / '+j.maxCredits+' credits reserved'),'muted'))
  for(const e of j.edits)a.append(el('div','Edit '+e.id.slice(0,6)+'  ·  '+e.state+(e.total?'  '+e.done+'/'+e.total:''),'hint'))
  if(j.clips.length){
   const box=el('div',undefined,'clips')
   for(const clip of j.clips){
    const btn=el('button',clip.name)
    btn.onclick=()=>{
     $('watch').hidden=false
     $('player').onplaying=()=>{fetch('started/'+j.id).catch(()=>{})}
     $('player').src=clip.src
     $('saveclip').href=clip.src
     $('saveclip').download=j.key+'-'+clip.name.replaceAll(' ','-')+'.mp4'
     $('cliptitle').textContent=j.key+' / '+clip.name
     $('watch').scrollIntoView({block:'center'})
     $('player').play().catch(()=>{})
    }
    box.append(btn)
    if(j.id===focusId&&clip===j.clips[0]){
     focusId=''
     $('player').muted=true
     requestAnimationFrame(()=>btn.click())
    }
   }
   a.append(box)
  }
  list.append(a)
 }
}
function render(){
 const {jobs,profiles,cast,captions}=data
 const stats=[['Recent batches',jobs.length],['Verified clips',jobs.reduce((n,j)=>n+j.progress.completed,0)],['Needs attention',jobs.filter(j=>j.stage==='paused').length],['Reserved today',profiles.reduce((n,p)=>n+p.daily.reserved,0)]]
 $('stats').replaceChildren(...stats.map(([text,num])=>{const box=el('div');box.append(el('span',text),el('strong',num));return box}))
 showJobs()
 $('profiles').replaceChildren()
 for(const p of profiles){
  row($('profiles'),el('strong',p.name.toUpperCase()),el('span',p.connected?'Connected':p.configured?'Offline':'Unpaired',p.connected?'tag':'muted'))
  $('profiles').append(el('div','Last balance '+(p.balance??'—')+'  ·  Daily limit '+(p.daily.limit??'unset'),'muted'))
 }
 $('cast').replaceChildren()
 for(const c of cast)row($('cast'),el('span',c.name,'name'),el('span',c.ready?c.count+' refs':'Check images','muted'))
 if(!cast.length)$('cast').append(el('p','Save a look with flow_character_save. Its references stay local until you authorize a generation.','hint'))
 $('tracks').replaceChildren()
 for(const c of captions){
  const link=el(c.state==='done'?'a':'span',c.state==='done'?'Save SRT':c.state)
  if(c.state==='done'){link.href='captions-'+c.id+'.srt';link.download='captions-'+c.id+'.srt'}
  row($('tracks'),el('span',(c.draft?'Draft · ':'')+c.id.slice(0,8)+'  /  '+(c.count??'—')+' cues','muted'),link)
 }
 if(!captions.length)$('tracks').append(el('p','Transcripts and timed captions will appear here.','hint'))
}
async function refresh(){
 if(loading)return
 loading=true
 try{
  const res=await fetch('state',{cache:'no-store'})
  if(!res.ok)throw Error()
  const s=await res.text()
  if(s!==prev){data=JSON.parse(s);render();prev=s}
  $('time').textContent='Last update '+new Date().toLocaleTimeString()
  $('network').textContent='Local · Live';$('network').className='';$('error').hidden=true
 }catch{$('network').textContent='Offline';$('network').className='off';$('error').hidden=false}
 finally{loading=false}
}
$('close').onclick=()=>{$('player').pause();$('player').removeAttribute('src');$('player').load();$('watch').hidden=true}
$('search').oninput=showJobs
$('filter').onchange=showJobs
$('refresh').onclick=refresh
$('copy').onclick=async()=>{
 const prompt='Use roohframe-flow. Offline only. Run flow_health, list local audio in Input, and ask me which recording to plan. Do not open Google or spend credits.'
 try{await navigator.clipboard.writeText(prompt);$('copy').textContent='Copied ✓';setTimeout(()=>$('copy').textContent='Copy offline prompt',2000)}
 catch{window.prompt('Copy prompt',prompt)}
}
async function init(){
 if(!focusId){
  try{focusId=(await (await fetch('screening')).json()).focus||''}catch{}
 }
 await refresh()
}
init()
setInterval(()=>{if(!document.hidden)refresh()},4000)

