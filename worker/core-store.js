const coreTestSessionSeconds=60*60*24;
const coreId=value=>typeof value==='string'&&/^[a-zA-Z0-9-]{8,65}$/.test(value)?value:'';
const coreParse=row=>JSON.parse(row.state);
const coreTestCookie=(value='',age=0)=>'__Host-dco-core='+value+'; Path=/; Max-Age='+age+'; Secure; HttpOnly; SameSite=Strict';

async function coreIdentity(request,db) {
  const token=request.headers.get('cookie')?.match(/(?:^|;\s*)__Host-dco-core=([a-f0-9]{64})(?:;|$)/)?.[1];
  if(token){
    const account=await get(db,`SELECT a.*,s.token FROM core_test_sessions s
      JOIN core_test_accounts a ON a.id=s.actor WHERE s.token=? AND s.expires>?`,await digest(token),now());
    if(account)return {...account,test:true};
  }
  const account=await session(request,db);
  return account?{...account,test:false}:null;
}

async function coreTestLogin(request,env,input) {
  const db=env.DB;
  const designation=str(input.designation,45).toUpperCase();
  if(!/^CORE-QA-[A-F0-9]+-[0-6]$/.test(designation)){
    const result=await authenticate(request,env,input);
    result.headers.append('Set-Cookie',coreTestCookie());
    return result;
  }
  const key=await digest('core-login:'+ (request.headers.get('CF-Connecting-IP')??'unknown'));
  await limit(db,key,35);
  await limit(db,await digest(key+designation),8);
  const account=await get(db,'SELECT * FROM core_test_accounts WHERE designation=?',designation);
  const supplied=await digest(str(input.code,120));
  requireValue(account&&equal(supplied,account.code_digest),'Check your designation and access code.',401);
  const token=random(32);
  await db.batch([
    p(db,'DELETE FROM core_test_sessions WHERE expires<=?',now()),
    p(db,'INSERT INTO core_test_sessions(token,actor,expires) VALUES(?,?,?)',await digest(token),account.id,now()+coreTestSessionSeconds)
  ]);
  return json({role:account.role,codename:account.codename},200,{'Set-Cookie':coreTestCookie(token,coreTestSessionSeconds)});
}

async function coreBootstrap(env,input) {
  const key=str(input.grant,100);
  requireValue(CORE_BOOTSTRAP_DIGEST && /^[a-f0-9]{64}$/.test(key) && equal(await digest(key),CORE_BOOTSTRAP_DIGEST),
    'Test grant unavailable.',404);
  const db=env.DB;
  const grant=CORE_BOOTSTRAP_DIGEST.slice(0,12);
  const id='core-qa-'+grant;
  const short=grant.slice(0,8).toUpperCase();
  const names=['QA MISSION CONTROL','QA ALDER','QA BIRCH','QA CEDAR','QA DOGWOOD','QA ELM'];
  const accounts=await Promise.all(names.map(async(codename,index)=>{
    // The one-time grant independently derives high-entropy synthetic codes for a safe retry calculation.
    const code=await digest(key+':test-identity:'+index);
    return {id:id+'-'+index,codename,designation:'CORE-QA-'+short+'-'+index,code,codeDigest:await digest(code),role:index?'agent':'admin'};
  }));
  const s=coreNew(id,accounts[0].id,'Core multiplayer verification',input,true);
  for(const a of accounts.slice(1))s.members[a.id]=coreMemberRecord(a.id,a.codename);
  try{
    await db.batch([
      p(db,'INSERT INTO core_test_grants(id,used) VALUES(?,?)',grant,Date.now()),
      p(db,'INSERT INTO core_operations(id,state,test_only) VALUES(?,?,1)',id,JSON.stringify(s)),
      ...accounts.map(a=>p(db,`INSERT INTO core_test_accounts(id,op,designation,code_digest,codename,role) VALUES(?,?,?,?,?,?)`,
        a.id,id,a.designation,a.codeDigest,a.codename,a.role))
    ]);
  }catch(failure){
    if(await get(db,'SELECT 1 FROM core_test_grants WHERE id=?',grant))throw error(409,'This one-time test grant has been used.');
    throw failure;
  }
  return {operation:id,accounts:accounts.map(({codeDigest,...a})=>a)};
}

async function coreRowsFor(db,user) {
  if(user.test)return rows(db,'SELECT * FROM core_operations WHERE id=? AND test_only=1',user.op);
  return rows(db,`SELECT * FROM core_operations WHERE json_extract(state,'$.admin')=? OR json_extract(state,'$.adjudicator')=? OR EXISTS
    (SELECT 1 FROM json_each(state,'$.members') WHERE key=?) ORDER BY rowid DESC LIMIT 24`,user.id,user.id,user.id);
}
async function coreGetScoped(db,user,id) {
  const row=await get(db,'SELECT * FROM core_operations WHERE id=?',coreId(id));
  requireValue(row&&(!user.test||user.op===row.id&&row.test_only===1),'Operation unavailable.',404);
  const s=coreParse(row);
  requireValue(s.admin===user.id||s.adjudicator===user.id||Object.hasOwn(s.members,user.id),'Operation unavailable.',404);
  return row;
}

async function coreStore(db,row,s,ctx,receipt=null,identity=null) {
  coreTransmissionSync(s,ctx);
  const commit=uuid();
  const version=row.version+1;
  const opId=row.id;
  const at=ctx.at;
  const entitlement=identity?identity.test?
    ' AND EXISTS(SELECT 1 FROM core_test_sessions t JOIN core_test_accounts a ON a.id=t.actor WHERE t.token=? AND t.expires>? AND a.op=core_operations.id AND a.id=?)':
    ' AND EXISTS(SELECT 1 FROM sessions t JOIN users u ON u.id=t.user WHERE t.token=? AND t.expires>? AND u.revoked=0 AND u.generation=t.generation AND u.id=?)':'';
  const args=identity?[identity.token,now(),identity.id]:[];
  const statements=[p(db,`UPDATE core_operations SET state=?,next_due=?,version=?,commit_token=?
    WHERE id=? AND version=?`+entitlement,JSON.stringify(s),coreNextDue(s),version,commit,opId,row.version,...args)];
  if(receipt)statements.push(p(db,`INSERT INTO core_commands(op,actor,id,request_hash,receipt)
    SELECT id,?,?,?,? FROM core_operations WHERE id=? AND commit_token=?`,
    ctx.actor,receipt.id,receipt.hash,JSON.stringify(receipt.data),opId,commit));
  for(let i=0;i<ctx.events.length;i++){
    const event=ctx.events[i];
    statements.push(p(db,`INSERT INTO core_events(op,version,number,type,actor,at,detail)
      SELECT id,?,?,?,?,?,? FROM core_operations WHERE id=? AND commit_token=?`,
      version,i,event.type,ctx.actor,at,JSON.stringify(event.detail),opId,commit));
  }
  if(typeof dcoSlackStatements==='function')statements.push(...dcoSlackStatements(db,row,s,commit,at));
  const result=await db.batch(statements);
  return Boolean(changes(result[0]));
}

async function coreSweep(db,at,source) {
  const due=await rows(db,`SELECT o.* FROM core_operations o LEFT JOIN core_due_failures f ON f.op=o.id
    WHERE o.next_due<=? AND (f.retry_at IS NULL OR f.retry_at<=?) ORDER BY o.next_due LIMIT 12`,at,at);
  let failures=0;
  let processed=0;
  let issued=0;
  for(const row of due){
    const s=coreParse(row);
    const ctx={actor:'scheduler:'+source,at,events:[]};
    const priorNoticeCount=s.notices.length;
    try{
      coreAdvance(s,at,ctx,source);
      coreTransmissionSync(s,ctx);
      if(ctx.events.length&&await coreStore(db,row,s,ctx)){
        processed++;
        issued+=s.notices.length-priorNoticeCount;
        await run(db,'DELETE FROM core_due_failures WHERE op=? AND failed_at<=?',s.id,at);
      }
    }catch(failure){
      failures++;
      await run(db,`INSERT INTO core_due_failures(op,failed_at,retry_at,reason) VALUES(?,?,?,?)
        ON CONFLICT(op) DO UPDATE SET attempts=attempts+1,failed_at=excluded.failed_at,
        retry_at=excluded.failed_at+min(900000,30000*(1<<min(attempts,5))),reason=excluded.reason`,
        s.id,at,at+30000,failure.status?'Operation rules require review.':'Scheduled work could not be committed.');
    }
  }
  return {processed,issued,failures};
}

async function coreRunCommand(db,user,row,input) {
  const receiptId=coreId(input.commandId);
  requireValue(receiptId,'A command ID is required.');
  const hash=await digest(JSON.stringify(input));
  for(let attempt=0;attempt<8;attempt++){
    const previous=await get(db,'SELECT request_hash,receipt FROM core_commands WHERE op=? AND actor=? AND id=?',row.id,user.id,receiptId);
    if(previous){
      requireValue(previous.request_hash===hash,'This command ID was already used for another action.',409);
      return JSON.parse(previous.receipt);
    }
    const s=coreParse(row);
    const ctx={actor:user.id,at:corePracticeTime(s,Date.now())+(s.practice?1000:0),events:[]};
    coreAdvance(s,ctx.at,ctx,'activity');
    let result;
    if(archiveActions.has(input.action))result=archiveCommand(s,user,input,ctx);
    else if(corePracticeActions.has(input.action))result=corePracticeCommand(s,user,input,ctx);
    else if(coreTxActions.has(input.action))result=coreTxCommand(s,user,input,ctx.at,ctx);
    else if(coreAdminActions.has(input.action))result=coreAdminCommand(s,user,input,ctx.at,ctx);
    else result=corePlayerCommand(s,user.id,input,ctx.at,ctx);
    if(s.practice){
      s.practice.clock=ctx.at;
      const used=input.action==='asset'?input.type:input.action==='respond'?input.choice:null;
      if(CORE_ASSETS.includes(used)&&!s.practice.used.includes(used))s.practice.used.push(used);
      if(input.action==='exchange')s.practice.exchange=true;
    }
    coreAdvance(s,ctx.at,ctx,'activity');
    coreAssess(s,ctx.at,ctx);
    if(typeof result==='string')result={message:result};
    coreEmit(ctx,'command.'+input.action);
    if(await coreStore(db,row,s,ctx,{id:receiptId,hash,data:result},user)){
      if(input.action==='retryDelivery')await run(db,'DELETE FROM core_due_failures WHERE op=?',s.id);
      return result;
    }
    row=await coreGetScoped(db,user,row.id);
  }
  throw error(409,'The operation changed while you were submitting. Refresh and try again.');
}

const coreEligiblePersonnel=`revoked=0 AND demo=0 AND
  NOT EXISTS (SELECT 1 FROM transmission_scheduler_checks qa WHERE qa.agent=users.id)`;

async function coreInvite(db,user,row,input) {
  const s=coreParse(row);
  coreAdminOnly(s,user);
  requireValue(!user.test,'The synthetic operation has a fixed test roster.',409);
  const id=coreId(input.id);
  const account=await get(db,'SELECT id,codename FROM users WHERE id=? AND '+coreEligiblePersonnel,id);
  requireValue(account&&account.id!==s.admin&&account.id!==s.adjudicator,'Choose a current identity other than the adjudicator.',404);
  const history=await rows(db,`SELECT DISTINCT x.value AS objective FROM core_operations o,
    json_each(o.state,'$.members') m, json_each(m.value,'$.exposed') x WHERE m.key=? AND o.id<>?`,id,row.id);
  return {...input,id,codename:account.codename,exposed:history.map(x=>x.objective)};
}

async function coreAPI(request,env,url) {
  const db=env.DB, route=url.pathname, method=request.method;
  if(route==='/api/core/test-bootstrap'&&method==='POST')return json(await coreBootstrap(env,await readJSON(request)),201);
  if(route==='/api/core/practice/open'&&method==='POST')return corePracticeOpen(request,env,await readJSON(request));
  if(route==='/api/core/identify'&&method==='POST')return coreTestLogin(request,env,await readJSON(request));
  const user=await coreIdentity(request,db);
  requireValue(user,'Identification required.',401);
  if(await coreCompeting(db,user)&&!user.test)user.platformCompeting=true;
  if(route==='/api/core/disconnect'&&method==='POST'){
    await run(db,user.test?'DELETE FROM core_test_sessions WHERE token=?':'DELETE FROM sessions WHERE token=?',user.token);
    return json({},200,{'Set-Cookie':user.test?coreTestCookie():sessionCookie()});
  }
  if(route==='/api/core/operations'&&method==='GET'){
    const all=await coreRowsFor(db,user);
    return json({role:user.role,codename:user.codename,test:user.test,operations:all.map(row=>{
      const s=coreParse(row);
      return {id:s.id,name:s.name,phase:s.phase,status:corePhaseNames[s.phase],role:s.admin===user.id?'control':s.adjudicator===user.id?'adjudicator':'operative',practice:!!s.practice};
    })});
  }
  if(route==='/api/core/operations'&&method==='POST'){
    requireValue(!user.test&&user.role==='admin'&&!user.platformCompeting,'Mission Control access required.',403);
    const input=await readJSON(request);
    const id=uuid();
    let template=null;
    if(input.copyFrom){
      const source=await coreGetScoped(db,user,input.copyFrom);
      template=coreParse(source);
      coreAdminOnly(template,user);
      requireValue(!source.test_only&&['debrief','archived'].includes(template.phase),'Choose a completed operation you administer.',409);
    }
    const s=coreNew(id,user.id,required(input.name,90,'Operation name'),
      {...input,supplement:template?.resupply.supplement},false);
    if(template){
      const old=coreTxSetup(template);const tx=coreTxSetup(s);tx.revealEmbedded=old.revealEmbedded;
      tx.templates=old.templates.map(t=>({...t,id:uuid(),people:[],status:'draft',at:null,attachments:[]}));
      s.catalogue=template.catalogue.filter(m=>m.approval_status==='approved');
      if(template.resupply.qualification)s.resupply.qualification=template.resupply.qualification;
    }
    await coreInheritMedia(db,s);
    if(template?.catalogueRelease){s.catalogueRelease={...template.catalogueRelease,imported:Date.now(),importedBy:user.id,approved:null};for(const m of s.catalogue)m.approval_status='draft'}
    await run(db,'INSERT INTO core_operations(id,state,test_only) VALUES(?,?,0)',id,JSON.stringify(s));
    return json({id},201);
  }
  let row=await coreGetScoped(db,user,url.searchParams.get('op'));
  const scopedState=coreParse(row);
  if(coreCombinedController(scopedState,user)){user.platformCompeting=false;user.coreControlView=url.searchParams.get('view')==='control'}
  if(route==='/api/core/slack')return dcoSlackAPI(request,env,user,row);
  if(route==='/api/core/media')return coreMediaAPI(request,env,user,row,url);
  if(route==='/api/core/archive')return archiveAPI(request,env,user,row,url);
  if(route==='/api/core/transmission-preview'&&method==='POST'){
    const s=coreParse(row);coreAdminOnly(s,user);requireValue(user.id===s.admin&&!user.platformCompeting,'Operation administration required.',403);
    const input=await readJSON(request),person=s.members[input.recipient];requireValue(person,'Choose an operation recipient.',404);
    const projected=await coreProjection(env,{...user,id:person.id,role:'agent',test:true},row,corePracticeTime(s,Date.now()));
    return json({recipient:person.codename,notices:projected.notices,requests:projected.requests,claims:projected.claims,interventions:projected.interventions});
  }
  if(route==='/api/core/practice/switch'&&method==='POST')return corePracticeSwitch(db,user,row,await readJSON(request));
  if(route==='/api/core/state'&&method==='GET'){
    const at=corePracticeTime(coreParse(row),Date.now());
    if(row.next_due!==null&&row.next_due<=at){
      const s=coreParse(row);
      const ctx={actor:'scheduler:activity',at,events:[]};
      coreAdvance(s,at,ctx,'activity');
      coreTransmissionSync(s,ctx);
      if(ctx.events.length){
        await coreStore(db,row,s,ctx);
        row=await coreGetScoped(db,user,row.id);
      }
    }
    return json(await coreProjection(env,user,row,at));
  }
  if(route==='/api/core/command'&&method==='POST'){
    let input=await readJSON(request);
    if(coreTxActions.has(input.action)||coreAdminActions.has(input.action))requireValue(!user.platformCompeting,'Competing administrators use their operative interface.',403);
    if(input.action==='invite')input=await coreInvite(db,user,row,input);
    if(input.action==='appointAdjudicator'){
      const s=coreParse(row);coreAdminOnly(s,user);
      const personnel=await get(db,'SELECT id,codename FROM users WHERE id=? AND revoked=0 AND demo=0',coreId(input.target));
      input={...input,personnel};
    }
    if(input.action==='associateMedia')input=await coreMediaAssociation(db,user,row,input);
    if(input.action==='saveCorrespondence')input=await coreCustomAttachments(db,user,row,input);
    return json(await coreRunCommand(db,user,row,input));
  }
  throw error(404,'Core terminal address unavailable.');
}
