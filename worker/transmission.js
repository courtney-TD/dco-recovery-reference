const txDefaults=['Operational briefing','Handler communication','Mission Control directive','Operational advisory','Priority transmission','Intercepted intelligence','Internal correspondence','Personnel communication','Field assessment update','Mission notification','Operational debriefing'];
const txFormats=['Written','Voice','Video','Classified document','Multimedia'];
const txAnchors=['operationStart','operationEnd','activation','firstLogin','previous'];
const txEvents=['operationStart','activation','firstLogin','completed','compromised','percentCompleted','agentsCompleted','winner','operationEnd','operationConcluded'];
const txVariables=['codename','identification','operation','handler','starts','ends','completed','remaining','status','winner'];
const txPersonal=new Set(['codename','identification','completed','remaining','status']);
const txClosed=op=>['Completed','Terminated'].includes(op.status)||Boolean(op.ends && operationDate(op.ends)<=Date.now());
const txDate=value=>value?timeInput(value,'transmission date'):null;
const txTime=(h)=>typeof h==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(h)?h:'';
const txDecode=p=>({...p,config:JSON.parse(p.config),media:JSON.parse(p.media)});
const txPriority=['Routine','Priority','Urgent'];

function txValidateVariables(source,audience){
  for(const match of source.matchAll(/\{\{\s*([^{}]+?)\s*\}\}/g)){
    requireValue(txVariables.includes(match[1]),'Unknown transmission variable: '+match[1]+'.');
    requireValue(audience!=='command'||!txPersonal.has(match[1]),'Choose an operative audience for personal variables.');
  }
  requireValue(!/\{\{|\}\}/.test(source.replace(/\{\{\s*[^{}]+?\s*\}\}/g,'')),'Close each variable with two braces.');
}

async function txDraft(db,op,input,id){
  const cfg=input.config||{};
  const method=choose(cfg.method||'manual',['manual','fixed','relative','event'],'delivery method');
  const audience=choose(cfg.audience||'all',['all','selected','minimum','noneComplete','eventAgent','winner','command'],'recipient group');
  const people=Array.isArray(cfg.people)?[...new Set(cfg.people.map(value=>str(value,60)))].slice(0,100):[];
  if(audience==='selected'){
    requireValue(people.length,'Select at least one operative.');
    const allowed=await rows(db,'SELECT p.agent FROM participants p JOIN users u ON u.id=p.agent WHERE p.op=? AND u.revoked=0',op.id);
    requireValue(people.every(id=>allowed.some(a=>a.agent===id)),'Select current operatives in this operation.');
  }
  const format=choose(input.format||'Written',txFormats,'format');
  const classification=required(input.classification||txDefaults[0],90,'Classification');
  requireValue(txDefaults.includes(classification)||await get(db,'SELECT 1 FROM transmission_classifications WHERE name=?',classification),'Select a saved transmission classification.');
  const content=str(input.content,12000);
  const subject=required(input.subject,150,'Subject');
  const media=Array.isArray(input.media)?[...new Set(input.media.map(value=>str(value,60)))].slice(0,12):[];
  const mediaRecords=media.length?await rows(db,'SELECT id,type FROM transmission_media WHERE id IN (SELECT value FROM json_each(?))',JSON.stringify(media)):[];
  requireValue(mediaRecords.length===media.length,'Select media from the archive.');
  const external=str(input.external,1500);
  if(external){
    let url;
    try{url=new URL(external)}catch{}
    requireValue(url?.protocol==='https:'&&!url.username&&!url.password&&/\.(mp4|webm)$/i.test(url.pathname),'Use a direct HTTPS link to an MP4 or WebM video.');
  }
  const anchor=method==='relative'?choose(cfg.anchor,txAnchors,'schedule reference'):'';
  const previous=anchor==='previous'?required(cfg.previous,60,'Previous transmission'):'';
  if(previous){
    let cursor=previous;
    const seen=new Set(id?[id]:[]);
    while(cursor){
      requireValue(!seen.has(cursor),'Transmission dependencies must not form a loop.');
      seen.add(cursor);
      const item=await get(db,'SELECT config FROM transmission_plans WHERE op=? AND id=?',op.id,cursor);
      requireValue(item,'Choose a previous transmission from this operation.');
      cursor=JSON.parse(item.config).previous;
    }
  }
  const conditions=method==='event'&&Array.isArray(cfg.conditions)?cfg.conditions.slice(0,5).map(item=>({
    event:choose(item.event,txEvents,'trigger'),value:int(item.value||1,1,100,'Trigger threshold')
  })):[];
  requireValue(method!=='event'||conditions.length,'Add at least one trigger.');
  const condMode=cfg.logic==='or'?'or':'and';
  const at=method==='fixed'?txDate(cfg.at):null;
  requireValue(method!=='fixed'||at,'Choose a scheduled date and time.');
  const expiry=txDate(cfg.expiry);
  requireValue(!at||!expiry||expiry>at,'Expiry must follow delivery.');
  const windowFrom=txTime(cfg.windowFrom),windowTo=txTime(cfg.windowTo);
  requireValue(Boolean(windowFrom)===Boolean(windowTo)&&(!windowFrom||windowFrom!==windowTo),'Choose both delivery window times.');
  const priority=choose(input.priority||'Routine',txPriority,'priority');
  const sequence=str(input.sequence,60)||null;
  if(sequence)requireValue(await get(db,'SELECT 1 FROM transmission_sequences WHERE op=? AND id=?',op.id,sequence),'Choose a sequence from this operation.');
  const config={method,audience,people,anchor,previous,conditions,logic:condMode,at,expiry,windowFrom,windowTo,
    cadence:choose(cfg.cadence||'operation',['operation','agent','repeat'],'delivery frequency'),
    minimum:int(cfg.minimum||1,1,24,'Completion threshold'),
    offset:int(cfg.offset||0,method==='relative'?-43200:0,43200,'Delay in minutes'),
    post:Boolean(cfg.post),ack:Boolean(cfg.ack),notes:str(cfg.notes,4000),external};
  for(const value of [subject,content,input.sender||''])txValidateVariables(value,audience);
  return {title:required(input.title||subject,150,'Internal title'),subject,sender:str(input.sender,80)||'Mission Control',classification,priority,format,
    content,media,config,sequence,position:int(input.position||0,0,999,'Sequence position')};
}

function txReady(draft,media){
  const types=media.filter(item=>draft.media.includes(item.id)).map(item=>item.type);
  if(draft.format==='Written')requireValue(draft.content,'Add the written communication.');
  if(draft.format==='Voice')requireValue(types.some(t=>t.startsWith('audio/')),'Attach an audio recording.');
  if(draft.format==='Video')requireValue(draft.config.external||types.some(t=>t.startsWith('video/')),'Attach a video or enter a supported video link.');
  if(draft.format==='Classified document')requireValue(types.some(t=>t==='application/pdf'||t.startsWith('image/')),'Attach a PDF or image.');
  requireValue(draft.content||types.length||draft.config.external,'Add content or media.');
}

async function txSnapshot(db,op){
  const [roster,assignments,events,history,media]=await Promise.all([
    rows(db,`SELECT u.id,u.codename,u.designation,p.joined,MIN(i.created) AS first_login FROM participants p JOIN users u ON u.id=p.agent
      LEFT JOIN activity i ON i.user=u.id AND i.action='Identification'
      WHERE p.op=? AND u.revoked=0 GROUP BY u.id ORDER BY u.codename`,op.id),
    rows(db,'SELECT agent,status,closed,id FROM assignments WHERE op=?',op.id),
    rows(db,'SELECT id,action,created FROM activity WHERE op=? AND action IN (\'Operation Active\',\'Operation Completed\',\'Operation Terminated\',\'Operation reset\',\'Victory\') ORDER BY id',op.id),
    rows(db,'SELECT r.plan,r.occurrence,r.issued FROM transmission_runs r JOIN transmission_plans t ON t.id=r.plan WHERE t.op=? ORDER BY r.issued',op.id),
    rows(db,'SELECT id,name,type,bytes FROM transmission_media ORDER BY created DESC')
  ]);
  const successes=assignments.filter(a=>a.status==='Accomplished').sort((a,b)=>String(a.closed).localeCompare(String(b.closed))||a.id.localeCompare(b.id));
  const stats=new Map(roster.map(a=>[a.id,{completed:successes.filter(m=>m.agent===a.id).length,total:assignments.filter(m=>m.agent===a.id).length}]));
  const activated=events.find(event=>event.action==='Operation Active')?.created;
  const concluded=events.find(event=>['Operation Completed','Operation Terminated','Operation reset','Victory'].includes(event.action))?.created;
  const date=value=>value?operationDate(value).valueOf():NaN;
  const start=activated?Math.max(date(activated),op.starts?date(op.starts):0):NaN;
  return {roster,assignments,successes,stats,history,media,start,end:date(op.ends),concluded:date(concluded)};
}

const txMilestone=(time,key)=>Number.isFinite(time)?[{time,key}]:[];
function txEventMatches(rule,ctx,op,agent){
  const date=value=>value?operationDate(value).valueOf():NaN;
  const count=rule.value;
  switch(rule.event){
    case 'operationStart':return txMilestone(ctx.start,'start');
    case 'operationEnd':return txMilestone(ctx.end,'end');
    case 'operationConcluded':return txMilestone(ctx.concluded,'concluded');
    case 'winner':return op.winner?txMilestone(ctx.concluded,'winner:'+op.winner):[];
    case 'activation':return txMilestone(date(agent?.joined),'activation');
    case 'firstLogin':return txMilestone(agent?.first_login?Math.max(date(agent.first_login),date(agent.joined)):NaN,'first-login');
    case 'completed':return ctx.successes.filter(item=>item.agent===agent?.id).slice(count-1).flatMap(m=>txMilestone(date(m.closed),'complete:'+m.id));
    case 'compromised':return ctx.assignments.filter(m=>m.agent===agent?.id&&m.status==='Compromised').flatMap(m=>txMilestone(date(m.closed),'compromise:'+m.id));
    case 'percentCompleted':return ctx.assignments.length?
      ctx.successes.slice(Math.ceil(ctx.assignments.length*count/100)-1).flatMap(m=>txMilestone(date(m.closed),'percent:'+m.id)):[];
    case 'agentsCompleted':{
      const first=[...new Map(ctx.successes.toReversed().map(m=>[m.agent,m])).values()].sort((a,b)=>String(a.closed).localeCompare(String(b.closed)));
      return first.slice(count-1).flatMap(m=>txMilestone(date(m.closed),'agents:'+m.id));
    }
    default:return [];
  }
}

function txOccurrences(plan,ctx,op,agent){
  const cfg=plan.config;
  if(cfg.method==='manual')return [{key:'manual',time:0}];
  if(cfg.method==='fixed')return txMilestone(operationDate(cfg.at).valueOf(),'fixed');
  if(cfg.method==='relative'){
    if(cfg.anchor==='previous'){
      const earlier=ctx.history.find(r=>r.plan===cfg.previous);
      return earlier?txMilestone(operationDate(earlier.issued).valueOf(),'previous'):[];
    }
    return txEventMatches({event:cfg.anchor,value:1},ctx,op,agent);
  }
  const matches=cfg.conditions.map((rule,i)=>txEventMatches(rule,ctx,op,agent).map(event=>({...event,group:i,key:i+':'+event.key})));
  if(cfg.logic==='or')return matches.flat().sort((a,b)=>a.time-b.time||a.key.localeCompare(b.key));
  const events=matches.flat().sort((a,b)=>a.time-b.time||a.key.localeCompare(b.key));
  const satisfied=new Set();
  return events.filter(event=>{satisfied.add(event.group);return satisfied.size===matches.length});
}

function txRecipient(plan,ctx,op,agent,triggerAgent){
  const cfg=plan.config;
  switch(cfg.audience){
    case 'command':return !agent;
    case 'selected':return cfg.people.includes(agent?.id);
    case 'minimum':return (ctx.stats.get(agent?.id)?.completed||0)>=cfg.minimum;
    case 'noneComplete':return (ctx.stats.get(agent?.id)?.completed||0)===0;
    case 'eventAgent':return Boolean(agent)&&agent.id===triggerAgent?.id;
    case 'winner':return Boolean(agent)&&agent.id===op.winner;
    default:return Boolean(agent);
  }
}

function txMerge(plan,ctx,op,agent){
  const stats=ctx.stats.get(agent?.id);
  const date=value=>value?operationDate(value).toLocaleString('en-GB',{timeZone:'Africa/Johannesburg',dateStyle:'medium',timeStyle:'short'})+' SAST':'Unscheduled';
  const values={codename:agent?.codename,identification:agent?.designation,operation:op.name,handler:plan.sender,starts:date(op.starts),ends:date(op.ends),
    completed:stats?.completed,remaining:stats?stats.total-stats.completed:undefined,status:op.status,winner:ctx.roster.find(a=>a.id===op.winner)?.codename};
  const fill=text=>text.replace(/\{\{\s*([^{}]+?)\s*\}\}/g,(_,key)=>{
    requireValue(values[key]!==undefined,'Variable '+key+' is unavailable for this delivery.');
    return String(values[key]);
  });
  return {subject:fill(plan.subject),content:fill(plan.content),sender:fill(plan.sender)};
}

async function txIssue(db,plan,op,ctx,key,recipients,schedulerRun){
  if(!recipients.length||ctx.history.some(r=>r.plan===plan.id&&r.occurrence===key))return 0;
  const token=uuid();
  const cfg=plan.config;
  const attachments=plan.media.map(id=>ctx.media.find(item=>item.id===id)).filter(Boolean);
  const payload=recipients.map(agent=>{
    const merged=txMerge(plan,ctx,op,agent);
    return {id:uuid(),agent:agent?.id??null,subject:merged.subject,content:merged.content,
      meta:{sender:merged.sender,priority:plan.priority,format:plan.format,ref:cfg.ref,attachments,external:cfg.external,ack:cfg.ack,command:!agent}};
  });
  const guard=`EXISTS(SELECT 1 FROM transmission_plans q JOIN operations o ON o.id=q.op WHERE q.id=? AND q.version=? AND q.status IN ('Scheduled','Awaiting trigger')
    AND NOT EXISTS (SELECT 1 FROM transmission_sequences s WHERE s.id=q.sequence AND s.paused=1)
    AND (?=1 OR (o.status NOT IN ('Completed','Terminated') AND (o.ends IS NULL OR julianday(o.ends)>julianday('now'))))
    AND (? IS NULL OR julianday(?)>julianday('now')))`;
  const result=await db.batch([
    p(db,'INSERT OR IGNORE INTO transmission_runs(plan,occurrence,token,scheduler_run) SELECT ?,?,?,? WHERE '+guard,
      plan.id,key,token,schedulerRun,plan.id,plan.version,cfg.post?1:0,cfg.expiry,cfg.expiry),
    p(db,`INSERT INTO messages(id,op,agent,subject,content,classification,transmission,metadata,expires)
      SELECT value->>'id',?,value->>'agent',value->>'subject',value->>'content',?,?,value->>'meta',?
      FROM json_each(?) WHERE EXISTS(SELECT 1 FROM transmission_runs WHERE plan=? AND occurrence=? AND token=?)`,
      op.id,plan.classification,plan.id,cfg.expiry,JSON.stringify(payload),plan.id,key,token)
  ]);
  if(changes(result[0]))ctx.history.push({plan:plan.id,occurrence:key,issued:new Date().toISOString()});
  return changes(result[1]);
}

const txLocalClock=()=>new Date().toLocaleTimeString('en-GB',{timeZone:'Africa/Johannesburg',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
async function txProcess(db,onlyOp='',onlyId='',scheduler='',schedulerRun=null){
  const plans=await rows(db,`SELECT t.* FROM transmission_plans t LEFT JOIN transmission_sequences s ON s.id=t.sequence
    WHERE t.status IN ('Scheduled','Awaiting trigger') AND (?='' OR t.op=?) AND (?='' OR t.id=?)
    AND coalesce(s.paused,0)=0
    AND NOT EXISTS (SELECT 1 FROM transmission_scheduler_checks c WHERE c.plan=t.id AND (c.source<>? OR c.delivered IS NOT NULL))
    ORDER BY t.op,t.position,t.created`,onlyOp,onlyOp,onlyId,onlyId,scheduler);
  let issued=0;
  let failures=0;
  for(const opId of new Set(plans.map(plan=>plan.op))){
    const op=await opById(db,opId);
    const ctx=await txSnapshot(db,op);
    for(const plan of plans.filter(item=>item.op===opId).map(txDecode)){
      const cfg=plan.config;
      if(cfg.expiry&&operationDate(cfg.expiry)<=Date.now()){
        await run(db,"UPDATE transmission_plans SET status='Expired',version=version+1 WHERE id=? AND version=?",plan.id,plan.version);
        continue;
      }
      if(txClosed(op)&&!cfg.post){
        const next=ctx.history.some(event=>event.plan===plan.id)?'Transmitted':'Cancelled';
        await run(db,'UPDATE transmission_plans SET status=?,version=version+1 WHERE id=? AND version=?',next,plan.id,plan.version);
        continue;
      }
      const local=txLocalClock();
      if(cfg.windowFrom&&(cfg.windowFrom<cfg.windowTo?local<cfg.windowFrom||local>=cfg.windowTo:local<cfg.windowFrom&&local>=cfg.windowTo))continue;
      try{
        const perAgent=cfg.cadence==='agent'||cfg.audience==='eventAgent';
        const actorEvents=['activation','firstLogin','completed','compromised'];
        const actorBased=actorEvents.includes(cfg.anchor)||cfg.conditions.some(rule=>actorEvents.includes(rule.event));
        const actors=perAgent||actorBased?ctx.roster:[null];
        for(const actor of actors){
          const audience=cfg.audience==='command'?[null]:ctx.roster.filter(a=>(cfg.cadence!=='agent'||a.id===actor?.id)&&txRecipient(plan,ctx,op,a,actor));
          for(const event of txOccurrences(plan,ctx,op,actor)){
            if(event.time+cfg.offset*60000>Date.now())continue;
            const key=cfg.cadence==='repeat'?(actor?.id||'operation')+':'+event.key:perAgent?actor.id:'operation';
            issued+=await txIssue(db,plan,op,ctx,key,audience,schedulerRun);
            if(cfg.cadence!=='repeat')break;
          }
        }
        if(!perAgent&&cfg.cadence==='operation'&&ctx.history.some(event=>event.plan===plan.id)){
          await run(db,"UPDATE transmission_plans SET status='Transmitted',version=version+1 WHERE id=? AND version=?",plan.id,plan.version);
        }
      }catch(failure){
        failures++;
        await run(db,"UPDATE transmission_plans SET status='Failed',error=?,version=version+1 WHERE id=? AND version=?",str(failure.status?failure.message:'Delivery failed. Retry after checking the transmission.',250),plan.id,plan.version);
      }
    }
  }
  return {issued,failures};
}

async function txControl(env,user,input){
  const db=env.DB;
  const op=await opById(db,str(input.op,60));
  const action=choose(input.action,['save','activate','send','pause','cancel','delete','duplicate','classification','template','sequence','sequencePause','sequenceCopy','preview','process'],'transmission action');
  if(action==='process')return txProcess(db,op.id);
  if(action==='classification'){
    const name=required(input.name,90,'Classification');
    await run(db,'INSERT INTO transmission_classifications(name,sender,priority) VALUES(?,?,?) ON CONFLICT(name) DO UPDATE SET sender=excluded.sender,priority=excluded.priority',
      name,str(input.sender,80)||'Mission Control',choose(input.priority||'Routine',txPriority,'priority'));
    return {};
  }
  if(action==='sequence'){
    const id=uuid();
    await run(db,'INSERT INTO transmission_sequences(id,op,name) VALUES(?,?,?)',id,op.id,required(input.name,120,'Sequence name'));
    return {id};
  }
  const id=str(input.id,60);
  if(action==='sequencePause'){
    const result=await run(db,'UPDATE transmission_sequences SET paused=? WHERE id=? AND op=?',input.paused?1:0,id,op.id);
    requireValue(changes(result),'Sequence not found.',404);
    return {};
  }
  if(action==='sequenceCopy'){
    const source=await get(db,'SELECT * FROM transmission_sequences WHERE id=?',id);
    requireValue(source,'Sequence not found.',404);
    const originals=await rows(db,'SELECT * FROM transmission_plans WHERE sequence=? ORDER BY position,created',id);
    const ids=new Map(originals.map(row=>[row.id,uuid()]));
    const sequence=uuid();
    const copies=originals.map(row=>{
      const {config}=txDecode(row);
      config.previous=ids.get(config.previous)||'';
      config.people=[];
      if(config.audience==='selected')config.audience='all';
      if(config.method==='fixed'||(config.anchor==='previous'&&!config.previous))config.method='manual';
      config.at=null;config.expiry=null;
      return p(db,`INSERT INTO transmission_plans(id,op,title,subject,sender,classification,priority,format,content,media,config,sequence,position)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`,ids.get(row.id),op.id,row.title,row.subject,row.sender,row.classification,row.priority,row.format,row.content,row.media,JSON.stringify(config),sequence,row.position);
    });
    await db.batch([p(db,'INSERT INTO transmission_sequences(id,op,name,paused) VALUES(?,?,?,1)',sequence,op.id,source.name+' (copy)'),...copies]);
    return {id:sequence};
  }
  const existing=id?await get(db,'SELECT * FROM transmission_plans WHERE id=? AND op=?',id,op.id):null;
  if(id)requireValue(existing,'Transmission not found.',404);
  if(action==='delete'){
    requireValue(existing?.status==='Draft','Only a draft can be deleted.');
    requireValue(!(await get(db,"SELECT 1 FROM transmission_plans WHERE op=? AND json_extract(config,'$.previous')=?",op.id,id)),'Remove dependent transmissions before deleting this draft.');
    await run(db,"DELETE FROM transmission_plans WHERE id=? AND status='Draft'",id);
    return {};
  }
  if(['pause','cancel'].includes(action)){
    requireValue(existing&&!['Draft','Transmitted','Cancelled','Expired'].includes(existing.status),'This transmission is not pending.');
    const result=await run(db,'UPDATE transmission_plans SET status=?,version=version+1 WHERE id=? AND version=?',action==='pause'?'Paused':'Cancelled',id,existing.version);
    requireValue(changes(result),'This transmission changed. Reopen it and try again.',409);
    return {};
  }
  const draft=action==='duplicate'?txDecode(existing):await txDraft(db,op,input,id);
  draft.config.ref=str(input.ref||draft.config.ref,45);
  if(action==='duplicate')return txControl(env,user,{...draft,op:op.id,id:'',title:draft.title+' (copy)',ref:'',action:'save'});
  const ctx=await txSnapshot(db,op);
  if(action==='preview'){
    const agent=draft.config.audience==='command'?null:ctx.roster.find(a=>a.id===input.previewAgent)||ctx.roster[0];
    const merged=txMerge(draft,ctx,op,agent);
    return {message:{...merged,classification:draft.classification,metadata:{
      sender:merged.sender,format:draft.format,priority:draft.priority,attachments:draft.media.map(id=>ctx.media.find(item=>item.id===id)),external:draft.config.external,ack:draft.config.ack
    }}};
  }
  if(action==='template'){
    await run(db,'INSERT INTO transmission_templates(id,title,draft) VALUES(?,?,?)',uuid(),draft.title,JSON.stringify(draft));
    return {};
  }
  requireValue(!existing||['Draft','Scheduled','Awaiting trigger','Paused','Failed'].includes(existing.status),'Duplicate an issued transmission to start a revision.');
  if(action==='send'){draft.config.method='manual';draft.config.cadence='operation';draft.config.offset=0;draft.config.windowFrom='';draft.config.windowTo=''}
  if(action==='activate'||action==='send'){
    txReady(draft,ctx.media);
    requireValue(!txClosed(op)||draft.config.post,'Enable post-operation delivery for a closed operation.');
    requireValue(!draft.config.expiry||operationDate(draft.config.expiry)>Date.now(),'Choose a future expiry.');
    if(action==='activate')requireValue(draft.config.method!=='manual','Use Issue now for a manual transmission.');
    if(action==='send')requireValue(!draft.sequence||!(await get(db,'SELECT 1 FROM transmission_sequences WHERE id=? AND paused=1',draft.sequence)),'Resume the sequence before issuing.');
  }
  const status=['activate','send'].includes(action)?(draft.config.method==='event'||draft.config.method==='relative'?'Awaiting trigger':'Scheduled'):existing?.status==='Draft'||!existing?'Draft':'Paused';
  const key=id||uuid();
  if(!draft.config.ref)draft.config.ref='TX-'+key.slice(0,8).toUpperCase();
  const values=[draft.title,draft.subject,draft.sender,draft.classification,draft.priority,draft.format,draft.content,JSON.stringify(draft.media),JSON.stringify(draft.config),status,draft.sequence,draft.position];
  if(existing){
    const result=await run(db,`UPDATE transmission_plans SET title=?,subject=?,sender=?,classification=?,priority=?,format=?,content=?,media=?,config=?,status=?,
      sequence=?,position=?,updated=CURRENT_TIMESTAMP,version=version+1,error=NULL WHERE id=? AND version=?`,...values,id,existing.version);
    requireValue(changes(result),'This transmission changed. Reopen it and try again.',409);
  }else await run(db,`INSERT INTO transmission_plans(title,subject,sender,classification,priority,format,content,media,config,status,sequence,position,id,op)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,...values,key,op.id);
  if(action==='send')return {id:key,...await txProcess(db,op.id,key)};
  return {id:key};
}

async function txDashboard(env,op){
  const db=env.DB;
  const [plans,sequences,media,classes,templates,deliveries,milestones,scheduler]=await Promise.all([
    rows(db,'SELECT * FROM transmission_plans WHERE op=? ORDER BY position,created DESC',op),
    rows(db,'SELECT * FROM transmission_sequences ORDER BY name'),
    rows(db,'SELECT * FROM transmission_media ORDER BY created DESC'),
    rows(db,'SELECT * FROM transmission_classifications ORDER BY name'),
    rows(db,'SELECT * FROM transmission_templates ORDER BY title'),
    rows(db,`SELECT m.id,m.transmission,m.created,m.expires,u.codename,r.read_at,r.acknowledged
      FROM messages m LEFT JOIN users u ON u.id=m.agent LEFT JOIN message_reads r ON r.message=m.id AND r.agent=m.agent
      WHERE m.op=? AND m.transmission IS NOT NULL ORDER BY m.rowid DESC LIMIT 500`,op),
    rows(db,`SELECT id,action,created FROM activity WHERE op=? AND action IN
      ('Operation Active','Operation Completed','Operation Terminated','Operation reset','Victory','Field report approved','Mission compromised','Mission automatically verified','Report Approved')
      ORDER BY id DESC LIMIT 50`,op),
    txSchedulerHealth(env)
  ]);
  return {plans:plans.map(txDecode),sequences,media,classes,templates:templates.map(t=>({...t,draft:JSON.parse(t.draft)})),deliveries,milestones,scheduler};
}

const txMediaTypes=['image/jpeg','image/png','image/webp','application/pdf','audio/mpeg','audio/wav','audio/ogg','audio/mp4','video/mp4','video/webm'];
const txFour=(bytes,offset,n=4)=>String.fromCharCode(...bytes.subarray(offset,offset+n));
function txMediaSignature(type,b){
  if(type in fileTypes)return fileTypes[type].every((v,i)=>b[i]===v)&&(type!=='image/webp'||txFour(b,8)==='WEBP');
  if(type==='application/pdf')return txFour(b,0,5)==='%PDF-';
  if(type==='audio/mpeg')return txFour(b,0,3)==='ID3'||(b[0]===255&&(b[1]&224)===224);
  if(type==='audio/wav')return txFour(b,0)==='RIFF'&&txFour(b,8)==='WAVE';
  if(type==='audio/ogg')return txFour(b,0)==='OggS';
  if(type==='video/webm')return [26,69,223,163].every((v,i)=>b[i]===v);
  return txFour(b,4)==='ftyp';
}
async function txUpload(request,env,url){
  requireValue(env.BUCKET,'Media storage is unavailable.',503);
  const type=request.headers.get('content-type');
  requireValue(txMediaTypes.includes(type),'Use JPG, PNG, WebP, PDF, MP3, WAV, Ogg, M4A, MP4 or WebM.',415);
  const limit=24*1024*1024;
  requireValue(Number(request.headers.get('content-length'))<=limit,'Media must be 24 MB or smaller.',413);
  const reader=request.body?.getReader();
  requireValue(reader,'Choose a media file.');
  const chunks=[];
  let length=0;
  for(;;){
    const {done,value}=await reader.read();
    if(done)break;
    length+=value.length;
    if(length>limit){await reader.cancel();throw error(413,'Media must be 24 MB or smaller.')}
    chunks.push(value);
  }
  const bytes=new Uint8Array(length);
  let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length}
  requireValue(txMediaSignature(type,bytes),'The file does not match its declared format.',415);
  const id=uuid();
  const name=str(url.searchParams.get('title'),120)||'Archive attachment';
  await env.BUCKET.put('transmission-media/'+id,bytes,{httpMetadata:{contentType:type}});
  try{await run(env.DB,'INSERT INTO transmission_media(id,name,type,bytes) VALUES(?,?,?,?)',id,name,type,length)}
  catch(failure){await env.BUCKET.delete('transmission-media/'+id);throw failure}
  return {id,name,type,bytes:length};
}

async function txMedia(request,env,user,url){
  const id=str(url.searchParams.get('id'),60);
  const item=await get(env.DB,'SELECT * FROM transmission_media WHERE id=?',id);
  requireValue(item,'Attachment unavailable.',404);
  if(user.role!=='admin'){
    const allowed=await get(env.DB,`SELECT 1 FROM messages m JOIN participants p ON p.op=m.op AND p.agent=m.agent,
      json_each(m.metadata,'$.attachments') a WHERE m.agent=? AND json_extract(a.value,'$.id')=?
      AND (m.expires IS NULL OR julianday(m.expires)>julianday('now')) LIMIT 1`,user.id,id);
    requireValue(allowed,'Attachment unavailable.',404);
  }
  const range=request.headers.get('range');
  let selection;
  if(range){
    const match=/^bytes=(\d*)-(\d*)$/.exec(range);
    if(!match||(!match[1]&&!match[2]))return response(null,item.type,416,{'Content-Range':'bytes */'+item.bytes});
    const start=match[1]?Number(match[1]):Math.max(0,item.bytes-Number(match[2]));
    const end=match[1]&&match[2]?Math.min(item.bytes-1,Number(match[2])):item.bytes-1;
    if(start>end||start>=item.bytes)return response(null,item.type,416,{'Content-Range':'bytes */'+item.bytes});
    selection={offset:start,length:end-start+1};
  }
  const object=await env.BUCKET?.get('transmission-media/'+id,selection?{range:selection}:{});
  requireValue(object,'Attachment unavailable.',404);
  const headers={'Accept-Ranges':'bytes','Content-Length':String(selection?.length??item.bytes)};
  if(selection)headers['Content-Range']='bytes '+selection.offset+'-'+(selection.offset+selection.length-1)+'/'+item.bytes;
  if(item.type==='application/pdf')headers['Content-Disposition']='attachment; filename="classified-document.pdf"';
  return response(request.method==='HEAD'?null:object.body,item.type,selection?206:200,headers);
}

async function txMcp(request,env){
  const input=await request.json().catch(()=>null);
  const result=value=>json({jsonrpc:'2.0',id:input?.id??null,result:value});
  const reject=(code,message)=>json({jsonrpc:'2.0',id:input?.id??null,error:{code,message}});
  if(input?.method==='server/discover')return result({supportedVersions:['2026-07-28'],capabilities:{tools:{}}});
  if(input?.method==='tools/list')return result({tools:[{
    name:'process_due_transmissions',description:'Process approved DCO transmission rules and return aggregate delivery counts. Dry run counts eligible plans without delivering.',
    inputSchema:{type:'object',properties:{dry_run:{type:'boolean'}},additionalProperties:false}
  }]});
  if(input?.method!=='tools/call'||input.params?.name!=='process_due_transmissions')return reject(-32601,'Method unavailable.');
  const email=request.headers.get('oai-authenticated-user-email')?.toLowerCase();
  if(!env.DCO_SITES_IDENTITY_VERIFIED||env.DCO_SITES_IDENTITY_VERIFIED!=='true'||!email||email!==env.DCO_SCHEDULER_OWNER?.toLowerCase())return reject(-32003,'Site owner authorization required.');
  const data=input.params?.arguments?.dry_run
    ?await get(env.DB,"SELECT count(*) AS pending FROM transmission_plans WHERE status IN ('Scheduled','Awaiting trigger')")
    :await txRunScheduler(env.DB,'sites',env);
  return result({content:[{type:'text',text:JSON.stringify(data)}],structuredContent:data,...(data.failures?{isError:true}:{})});
}
