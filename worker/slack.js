// Optional private delivery adapter. No Slack text is derived from private objective/body fields.
const dcoSlackKinds=['recruitment','activation','confirmation','suspicion','intervention','authored','resupply','verification','result'];
const dcoSlackDefaults={workingOnly:true,quietStart:null,quietEnd:null,reminderMinutes:0,kinds:dcoSlackKinds};
const dcoSlackUser=id=>typeof id==='string'&&/^[UW][A-Z0-9]{8,20}$/.test(id);
const dcoSlackConfig=row=>({...dcoSlackDefaults,...JSON.parse(row?.config??'{}')});
const dcoSlackTestAllowed=(env,id)=>dcoSlackUser(env.DCO_SLACK_TEST_RECIPIENT)&&id===env.DCO_SLACK_TEST_RECIPIENT;
function dcoSlackKind(n){
  const refs={'CORE-01':'recruitment','CORE-02':'recruitment','CORE-04':'activation','CORE-05':'confirmation','CORE-10':'suspicion','CORE-17':'intervention','CORE-22':'intervention','CORE-36':'resupply','CORE-42':'verification','CORE-44':'result'};
  return refs[n.reference]??(coreReleaseEntry(n.reference)?.delivery_mode==='working_time_milestone'||n.reference==='MANUAL'&&n.ackRequired?'authored':null);
}
function dcoSlackRelevant(s,n,kind,at){
  const me=s.members[n?.to];
  if(!n||!me||me.state==='withdrawn'||n.acknowledged||n.read)return false;
  if(kind==='recruitment')return n.reference==='CORE-01'?me.state==='invited':me.state==='enrolled'&&!me.ranking.length&&['enrolment','validated'].includes(s.phase);
  if(kind==='confirmation')return coreStateOpen(s)&&s.claims[n.ref]?.status==='pending'&&!s.claims[n.ref].answers[n.to];
  if(kind==='suspicion')return coreStateOpen(s)&&s.suspicions[n.ref]?.status==='pending'&&s.suspicions[n.ref].target===n.to;
  if(kind==='intervention')return ['active','paused'].includes(s.phase)&&s.incidents[n.ref]?.status==='pending'&&s.incidents[n.ref].target===n.to&&at<s.incidents[n.ref].due;
  if(kind==='resupply')return !s.resupply.closed&&!s.resupply.cancelled&&at<s.resupply.at&&!me.resupply;
  if(kind==='verification')return s.phase==='verification'&&!s.checks[n.to]&&at<s.freeze.limit;
  if(kind==='result')return ['debrief','archived'].includes(s.phase)&&!!s.finished;
  return !['draft','archived'].includes(s.phase);
}
function dcoSlackDeadline(s,n,kind){
  return kind==='intervention'?s.incidents[n.ref]?.due:kind==='resupply'?s.resupply.at:kind==='verification'?s.freeze?.limit:null;
}
function dcoSlackTime(s,config,at){
  for(let minute=0;minute<8*24*60;minute++){
    const t=at+minute*60000,local=new Date(t+CORE_SAST),hour=local.getUTCHours();
    if(config.workingOnly&&(!coreOpenDay(s.calendar,coreDay(t))||hour<s.calendar.opens||hour>=s.calendar.closes))continue;
    const a=config.quietStart,b=config.quietEnd;
    if(a!==null&&b!==null&&a!==b&&(a<b?hour>=a&&hour<b:hour>=a||hour<b))continue;
    return t;
  }
  return at+8*CORE_DAY;
}
// Every INSERT is guarded by the aggregate's successful commit token in the same DB batch.
function dcoSlackStatements(db,row,s,commit,at){
  const prior=new Set(coreParse(row).notices.map(n=>n.id));
  return s.notices.filter(n=>!prior.has(n.id)&&dcoSlackKind(n)).map(n=>p(db,`INSERT OR IGNORE INTO dco_slack_outbox
    (id,delivery_key,op,actor,notice,kind,slack_user,team_id,mapping_version,due,created)
    SELECT ?,?,o.id,?,?,?,l.slack_user,l.team_id,l.version,?,? FROM core_operations o
    JOIN dco_slack_settings c ON c.op=o.id AND c.enabled=1
    JOIN dco_slack_links l ON l.op=o.id AND l.actor=? AND l.enabled=1 AND l.team_id=c.team_id
    WHERE o.id=? AND o.commit_token=?`,uuid(),s.id+':'+n.id+':initial',n.to,n.id,dcoSlackKind(n),at,at,n.to,s.id,commit));
}
async function dcoSlackCall(env,method,data){
  requireValue(env.DCO_SLACK_BOT_TOKEN,'Slack bot secret is not configured.',409);
  let response;
  try{
    const read=method==='users.info';
    const url='https://slack.com/api/'+method+(read?'?'+new URLSearchParams(data).toString():'');
    response=await fetch(url,{method:read?'GET':'POST',headers:{Authorization:'Bearer '+env.DCO_SLACK_BOT_TOKEN,...(read?{}:{'Content-Type':'application/json; charset=utf-8'})},...(read?{}:{body:JSON.stringify(data)}),signal:AbortSignal.timeout(12000)});
  }
  catch{throw {slackCode:'transport_unconfirmed',uncertain:method==='chat.postMessage'}}
  if(response.status===429)throw {slackCode:'ratelimited',retry:Math.min(86400,Math.max(1,Number(response.headers.get('Retry-After'))||60))*1000};
  if(!response.ok)throw {slackCode:'http_'+response.status,uncertain:method==='chat.postMessage'&&response.status>=500};
  let result;try{result=await response.json()}catch{throw {slackCode:'invalid_response',uncertain:method==='chat.postMessage'}}
  if(!result.ok){const code=/^[a-z_]{1,50}$/.test(result.error)?result.error:'api_error';throw {slackCode:code,retry:['internal_error','fatal_error','service_unavailable'].includes(code)?30000:0,uncertain:method==='chat.postMessage'&&['internal_error','fatal_error'].includes(code)}}
  return result;
}
async function dcoSlackConnection(env){
  requireValue(/^T[A-Z0-9]{8,20}$/.test(env.DCO_SLACK_TEAM_ID??''),'Configure the expected Slack workspace ID.',409);
  const r=await dcoSlackCall(env,'auth.test',{});
  requireValue(r.team_id===env.DCO_SLACK_TEAM_ID&&r.bot_id&&r.user_id,'Slack bot or workspace does not match configuration.',409);
  return r;
}
async function dcoSlackVerifyUser(env,id){
  requireValue(dcoSlackUser(id),'Enter an exact Slack member ID.');
  const r=await dcoSlackCall(env,'users.info',{user:id});const u=r.user;
  requireValue(u&&u.id===id&&u.team_id===env.DCO_SLACK_TEAM_ID&&!u.deleted&&!u.is_bot&&!u.is_app_user&&!u.is_stranger,'Choose an active person in the configured Slack workspace.',409);
  return {id:u.id,name:str(u.profile?.display_name||u.real_name||u.name,100)};
}
async function dcoSlackStatus(env,s){
  const [setting,links,counts,failures,recent]=await Promise.all([
    get(env.DB,'SELECT * FROM dco_slack_settings WHERE op=?',s.id),
    rows(env.DB,'SELECT actor,slack_user,display_name,enabled,verified_at FROM dco_slack_links WHERE op=?',s.id),
    rows(env.DB,'SELECT state,count(*) AS total FROM dco_slack_outbox WHERE op=? GROUP BY state',s.id),
    rows(env.DB,"SELECT id,actor,state,last_error,created,attempts FROM dco_slack_outbox WHERE op=? AND state IN ('failed','uncertain','retry') ORDER BY created DESC LIMIT 12",s.id),
    rows(env.DB,'SELECT actor,state,created,delivered,last_error FROM dco_slack_outbox WHERE op=? ORDER BY created DESC LIMIT 12',s.id)
  ]);
  const connected=!!(env.DCO_SLACK_BOT_TOKEN&&setting?.verified_at&&setting.token_digest===await digest(env.DCO_SLACK_BOT_TOKEN)&&setting.team_id===env.DCO_SLACK_TEAM_ID);
  return {configured:!!env.DCO_SLACK_BOT_TOKEN,connected,enabled:!!setting?.enabled,team:setting?.team_id??null,bot:setting?.bot_user_id??null,verifiedAt:setting?.verified_at??null,config:dcoSlackConfig(setting),links,counts,failures,recent,testRecipientConfigured:dcoSlackUser(env.DCO_SLACK_TEST_RECIPIENT)};
}
async function dcoSlackAPI(request,env,user,row){
  const s=coreParse(row),db=env.DB;
  requireValue(s.admin===user.id&&!user.platformCompeting&&(!Object.hasOwn(s.members,user.id)||coreCombinedController(s,user)),'Operation control access required.',403);
  if(request.method==='GET')return json(await dcoSlackStatus(env,s));
  requireValue(request.method==='POST','Method unavailable.',405);
  const input=await readJSON(request),action=input.action,at=Date.now();
  try{
    if(action==='connect'){
      const r=await dcoSlackConnection(env);
      await run(db,`INSERT INTO dco_slack_settings(op,team_id,bot_id,bot_user_id,token_digest,verified_at,updated) VALUES(?,?,?,?,?,?,?)
        ON CONFLICT(op) DO UPDATE SET team_id=excluded.team_id,bot_id=excluded.bot_id,bot_user_id=excluded.bot_user_id,token_digest=excluded.token_digest,verified_at=excluded.verified_at,updated=excluded.updated,enabled=0`,s.id,r.team_id,r.bot_id,r.user_id,await digest(env.DCO_SLACK_BOT_TOKEN),at,at);
      return json({message:'Bot connection verified. Delivery remains disabled.'});
    }
    const setting=await get(db,'SELECT * FROM dco_slack_settings WHERE op=?',s.id);
    if(action==='settings'){
      const config={workingOnly:input.workingOnly!==false,quietStart:input.quietStart==null?null:int(input.quietStart,0,23,'Quiet start'),quietEnd:input.quietEnd==null?null:int(input.quietEnd,0,23,'Quiet end'),reminderMinutes:int(input.reminderMinutes??0,0,480,'Reminder interval'),kinds:input.kinds??dcoSlackKinds};
      requireValue(Array.isArray(config.kinds)&&config.kinds.every(k=>dcoSlackKinds.includes(k)),'Choose supported notification types.');
      requireValue((config.quietStart===null)===(config.quietEnd===null),'Set both quiet period hours.');
      // Ensure at least one delivery minute in the operation calendar.
      const probe=coreDayStart(coreDay(at));requireValue(dcoSlackTime(s,config,probe)<probe+8*CORE_DAY,'Quiet hours leave no delivery window.');
      if(input.enabled)requireValue((await dcoSlackStatus(env,s)).connected,'Verify the bot connection first.',409);
      await db.batch([p(db,`INSERT INTO dco_slack_settings(op,enabled,config,updated) VALUES(?,?,?,?) ON CONFLICT(op) DO UPDATE SET enabled=excluded.enabled,config=excluded.config,updated=excluded.updated`,s.id,input.enabled?1:0,JSON.stringify(config),at),...(!input.enabled?[p(db,"UPDATE dco_slack_outbox SET state='cancelled',last_error='delivery_disabled' WHERE op=? AND state IN ('pending','retry')",s.id)]:[])]);
      return json({message:input.enabled?'Slack delivery enabled.':'Slack delivery disabled.'});
    }
    if(action==='unlink'){
      requireValue(s.members[input.actor],'Choose an operative.');
      await db.batch([p(db,'DELETE FROM dco_slack_links WHERE op=? AND actor=?',s.id,input.actor),p(db,"UPDATE dco_slack_outbox SET state='cancelled',last_error='mapping_removed' WHERE op=? AND actor=? AND state IN ('pending','retry')",s.id,input.actor)]);
      return json({message:'Slack association removed.'});
    }
    if(action==='verify'||action==='link'){
      requireValue(setting&&setting.team_id===env.DCO_SLACK_TEAM_ID&&(await dcoSlackStatus(env,s)).connected,'Verify the connection first.',409);
      requireValue(s.members[input.actor],'Choose an operation member.');
      if(s.testOnly)requireValue(dcoSlackTestAllowed(env,input.slackUser),'Synthetic identities may only use the designated test recipient.',403);
      const u=await dcoSlackVerifyUser(env,input.slackUser);
      if(action==='verify')return json({verified:u});
      requireValue(input.confirmedUser===u.id&&input.confirmedName===u.name,'Verify and confirm this Slack identity first.',409);
      await db.batch([p(db,`INSERT INTO dco_slack_links(op,actor,slack_user,team_id,display_name,enabled,verified_at,version) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(op,actor) DO UPDATE SET slack_user=excluded.slack_user,team_id=excluded.team_id,display_name=excluded.display_name,enabled=excluded.enabled,verified_at=excluded.verified_at,version=excluded.version`,s.id,input.actor,u.id,setting.team_id,u.name,input.enabled===false?0:1,at,uuid()),p(db,"UPDATE dco_slack_outbox SET state='cancelled',last_error='mapping_changed' WHERE op=? AND actor=? AND state IN ('pending','retry')",s.id,input.actor)]);
      return json({message:'Verified Slack association saved.'});
    }
    if(action==='test'){
      requireValue((await dcoSlackStatus(env,s)).connected,'Verify the connection first.',409);
      const link=await get(db,'SELECT * FROM dco_slack_links WHERE op=? AND actor=? AND enabled=1',s.id,input.actor);
      requireValue(link&&dcoSlackTestAllowed(env,link.slack_user),'Tests are restricted to the designated verified recipient.',403);
      await dcoSlackVerifyUser(env,link.slack_user);
      const id=coreId(input.commandId);requireValue(id,'A test command ID is required.');
      await run(db,`INSERT OR IGNORE INTO dco_slack_outbox(id,delivery_key,op,actor,kind,stage,slack_user,team_id,mapping_version,due,created) VALUES(?,?,?,?,?,'test',?,?,?,?,?)`,uuid(),s.id+':test:'+id,s.id,link.actor,'test',link.slack_user,link.team_id,link.version,at,at);
      return json({message:'Private test queued for the designated recipient. Check delivery health.'});
    }
    if(action==='retry'){
      requireValue(input.confirm===true,'Confirm that retrying an uncertain delivery may create a duplicate.');
      await run(db,"UPDATE dco_slack_outbox SET state='retry',due=?,lease=NULL,locked_until=NULL,last_error='manual_retry' WHERE id=? AND op=? AND state IN ('failed','uncertain')",at,input.id,s.id);
      return json({message:'Delivery queued for an explicit retry.'});
    }
    throw error(400,'Slack action unavailable.');
  }catch(e){if(e.slackCode)throw error(502,'Slack connection failed ('+e.slackCode+'). Check configuration and delivery health.');throw e}
}
function dcoSlackText(s,n,job,origin){
  const lines={recruitment:'Your recruitment correspondence awaits in the Intelligence Network.',activation:'The operation is open. Access your private terminal.',confirmation:'A mission confirmation requires your response.',suspicion:'An interaction requires your response.',intervention:'A private intervention requires your response.',authored:'A priority transmission awaits in the Intelligence Network.',resupply:'Resupply participation is available.',verification:'Final verification requires your attention.',result:'The verified operation conclusion is available.',test:'This is an isolated notification test. No gameplay action is required.'};
  const due=n&&dcoSlackDeadline(s,n,job.kind),time=due?new Intl.DateTimeFormat('en-ZA',{timeZone:'Africa/Johannesburg',day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(due))+' SAST':null;
  const link=new URL('/',origin);link.search=new URLSearchParams({workspace:'operations',op:s.id,...(n?{notice:n.id}:{})}).toString();
  return '*DIRECTORATE OF COVERT OPERATIONS*\n\n'+(job.stage==='reminder'?'Reminder: ':'')+lines[job.kind]+(time?'\nResponse required before '+time+'.':'')+'\n\n<'+link.href+'|Access the Intelligence Network>';
}
async function dcoSlackDrain(env,at=Date.now()){
  if(!env?.DB||!env.DCO_SLACK_BOT_TOKEN||!env.DCO_SLACK_ORIGIN)return {sent:0,disabled:true};
  const origin=new URL(env.DCO_SLACK_ORIGIN);requireValue(origin.protocol==='https:'&&!origin.username&&!origin.password,'Configure an HTTPS terminal origin.');
  const db=env.DB;let sent=0;
  // A worker may have posted before losing its receipt. Do not automatically post again.
  await run(db,"UPDATE dco_slack_outbox SET state='uncertain',last_error='lease_expired_delivery_unconfirmed',lease=NULL WHERE state='inflight' AND locked_until<?",at);
  const due=await rows(db,"SELECT id FROM dco_slack_outbox WHERE state IN ('pending','retry') AND due<=? ORDER BY CASE kind WHEN 'confirmation' THEN 0 WHEN 'intervention' THEN 0 WHEN 'suspicion' THEN 0 ELSE 1 END,due LIMIT 8",at);
  for(const {id} of due){
    const lease=uuid();const result=await run(db,"UPDATE dco_slack_outbox SET state='inflight',lease=?,locked_until=?,attempts=attempts+1 WHERE id=? AND state IN ('pending','retry') AND due<=?",lease,at+90000,id,at);
    if(!changes(result))continue;
    const job=await get(db,'SELECT * FROM dco_slack_outbox WHERE id=? AND lease=?',id,lease);
    const finish=(state,code,due=at)=>run(db,'UPDATE dco_slack_outbox SET state=?,last_error=?,due=?,lease=NULL,locked_until=NULL WHERE id=? AND lease=?',state,code,due,id,lease);
    try{
      const [row,c,l]=await Promise.all([get(db,'SELECT * FROM core_operations WHERE id=?',job.op),get(db,'SELECT * FROM dco_slack_settings WHERE op=?',job.op),get(db,'SELECT * FROM dco_slack_links WHERE op=? AND actor=?',job.op,job.actor)]);
      const s=row&&coreParse(row),config=dcoSlackConfig(c),test=job.stage==='test',n=s?.notices.find(n=>n.id===job.notice);
      if(!s||!c||(!c.enabled&&!test)||!l?.enabled||l.version!==job.mapping_version||l.team_id!==job.team_id||l.team_id!==env.DCO_SLACK_TEAM_ID||c.team_id!==env.DCO_SLACK_TEAM_ID||c.token_digest!==await digest(env.DCO_SLACK_BOT_TOKEN)||s.testOnly&&!dcoSlackTestAllowed(env,job.slack_user)||test&&!dcoSlackTestAllowed(env,job.slack_user)) {await finish('cancelled','configuration_or_identity_changed');continue}
      if(!test&&(!config.kinds.includes(job.kind)||!dcoSlackRelevant(s,n,job.kind,at)||job.stage==='reminder'&&!config.reminderMinutes)){await finish('cancelled','resolved_or_not_relevant');continue}
      if(!test&&s.phase==='paused'){await finish('retry','operation_paused',at+5*60000);continue}
      const next=test?at:dcoSlackTime(s,config,at);if(next>at){await finish('retry','outside_delivery_hours',next);continue}
      const rate=await get(db,"SELECT max(until_ms) AS until_ms FROM dco_slack_rate_limits WHERE method IN ('chat.postMessage',?)",'user:'+job.slack_user);
      if(rate?.until_ms>at){await finish('retry','rate_wait',rate.until_ms);continue}
      const reserved=await run(db,'INSERT INTO dco_slack_rate_limits(method,until_ms) VALUES(?,?) ON CONFLICT(method) DO UPDATE SET until_ms=excluded.until_ms WHERE until_ms<=?', 'user:'+job.slack_user,at+1500,at);
      if(!changes(reserved)){await finish('retry','rate_wait',at+1500);continue}
      const dm=await dcoSlackCall(env,'conversations.open',{users:job.slack_user});
      requireValue(/^D[A-Z0-9]+$/.test(dm.channel?.id??''),'Slack did not return a private direct-message conversation.',502);
      const latest=await get(db,'SELECT state FROM core_operations WHERE id=?',job.op);
      const current=latest&&coreParse(latest);
      const freshNotice=current?.notices.find(n=>n.id===job.notice);
      const stillLinked=await get(db,'SELECT version,enabled FROM dco_slack_links WHERE op=? AND actor=?',job.op,job.actor);
      const stillEnabled=await get(db,'SELECT enabled FROM dco_slack_settings WHERE op=?',job.op);
      if(!stillLinked?.enabled||stillLinked.version!==job.mapping_version||!test&&(!stillEnabled?.enabled||!dcoSlackRelevant(current,freshNotice,job.kind,at))){await finish('cancelled','resolved_before_post');continue}
      const receipt=await dcoSlackCall(env,'chat.postMessage',{channel:dm.channel.id,text:dcoSlackText(s,n,job,origin),unfurl_links:false,unfurl_media:false,client_msg_id:job.id});
      requireValue(receipt.channel===dm.channel.id&&typeof receipt.ts==='string','Slack delivery receipt is incomplete.',502);
      await db.batch([p(db,"UPDATE dco_slack_outbox SET state='sent',delivered=?,channel=?,slack_ts=?,last_error=NULL,lease=NULL,locked_until=NULL WHERE id=? AND lease=?",at,receipt.channel,receipt.ts,id,lease),p(db,'INSERT INTO dco_slack_rate_limits(method,until_ms) VALUES(?,?) ON CONFLICT(method) DO UPDATE SET until_ms=max(until_ms,excluded.until_ms)','user:'+job.slack_user,at+1100)]);
      sent++;
      if(job.stage==='initial'&&['confirmation','suspicion','intervention','resupply','verification'].includes(job.kind)&&config.reminderMinutes){
        const due=dcoSlackTime(s,config,at+config.reminderMinutes*60000),deadline=dcoSlackDeadline(s,n,job.kind);
        if(!deadline||due<deadline)await run(db,`INSERT OR IGNORE INTO dco_slack_outbox(id,delivery_key,op,actor,notice,kind,stage,slack_user,team_id,mapping_version,due,created) VALUES(?,?,?,?,?,?,'reminder',?,?,?,?,?)`,uuid(),job.op+':'+job.notice+':reminder',job.op,job.actor,job.notice,job.kind,job.slack_user,job.team_id,job.mapping_version,due,at);
      }
    }catch(e){
      const code=e.slackCode??'delivery_receipt_unconfirmed';
      if(e.uncertain||!e.slackCode){await finish('uncertain',code)}
      else if(e.retry||code==='transport_unconfirmed'){
        const delay=e.retry||Math.min(900000,30000*2**Math.min(job.attempts,5));
        if(code==='ratelimited')await run(db,"INSERT INTO dco_slack_rate_limits(method,until_ms) VALUES('chat.postMessage',?) ON CONFLICT(method) DO UPDATE SET until_ms=max(until_ms,excluded.until_ms)",at+delay);
        await finish(job.attempts>=8?'failed':'retry',code,at+delay);
      }else await finish('failed',code);
    }
  }
  return {sent};
}
