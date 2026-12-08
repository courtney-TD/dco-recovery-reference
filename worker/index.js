const secureHeaders={
  'Cache-Control':'private, no-store',
  'X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'no-referrer',
  'X-Frame-Options':'DENY',
  'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; media-src 'self' https:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
};
function response(body,type='text/plain; charset=utf-8',status=200,headers={}){
  return new Response(body,{status,headers:{...secureHeaders,'Content-Type':type,...headers}});
}
function json(body,status=200,headers={}){
  return response(JSON.stringify(body),'application/json; charset=utf-8',status,headers);
}
// Draw the bowed glass behind the rectangular, fully interactive display.
const crtFace = 'M.067 .009 C.29 .001 .71 .001 .933 .009 Q.982 .012 .985 .079 C1 .31 1 .69 .985 .921 Q.982 .988 .933 .991 C.71 .999 .29 .999 .067 .991 Q.018 .988 .015 .921 C0 .69 0 .31 .015 .079 Q.018 .012 .067 .009Z';
const crtOptics = `<svg class="crt-optics" width="0" height="0" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true" focusable="false">
  <defs>
    <radialGradient id="phosphor-surface" cx=".48" cy=".5" r=".7">
      <stop offset="0" stop-color="#102517"/>
      <stop offset=".74" stop-color="#08160d"/>
      <stop offset="1" stop-color="#020705"/>
    </radialGradient>
    <linearGradient id="glass-rim" x1="0" y1="0" x2=".8" y2="1">
      <stop stop-color="#a9d8aa" stop-opacity=".72"/>
      <stop offset=".24" stop-color="#619769" stop-opacity=".42"/>
      <stop offset=".65" stop-color="#32603d" stop-opacity=".5"/>
      <stop offset="1" stop-color="#9bcc9c" stop-opacity=".65"/>
    </linearGradient>
  </defs>
  <path d="${crtFace}" fill="url(#phosphor-surface)" stroke="url(#glass-rim)" stroke-width="1.25" vector-effect="non-scaling-stroke"/>
</svg>`;
const documentHTML=`<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="#080f09">
<title>DCO Intelligence Network</title><link rel="stylesheet" href="/terminal.css?v=${assets['/terminal.css'].version}"><script src="/terminal.js?v=${assets['/terminal.js'].version}" defer></script></head>
<body><div class="monitor"><div class="bezel"><div class="glass">
<div id="terminal" class="terminal"><div class="initial" role="status">DCO SYSTEM ROM v2.6 <span class="cursor" aria-hidden="true"></span></div></div>
${crtOptics}
</div></div></div>
<div id="announcement" class="sr-only" aria-live="polite"></div><noscript>Enable JavaScript to operate this terminal.</noscript></body></html>`;

async function playerOperation(db,id,selected){
  return get(db,`SELECT o.* FROM operations o JOIN participants pa ON pa.op=o.id WHERE pa.agent=? AND (?='' OR o.id=?)
   ORDER BY CASE o.status WHEN 'Active' THEN 0 WHEN 'Suspended' THEN 1 WHEN 'Recruitment open' THEN 2 WHEN 'Preparing' THEN 3 ELSE 4 END,o.rowid DESC LIMIT 1`,id,selected,selected);
}
const hasOtherOperative=(db,op,agent)=>get(db,`SELECT 1 FROM participants p JOIN users u ON u.id=p.agent
  WHERE p.op=? AND u.id<>? AND u.revoked=0 LIMIT 1`,op,agent);

async function playerMessages(db, actor, operation=''){
  const messages=await rows(db,`SELECT m.id,m.subject,m.content,m.classification,m.created,m.image,m.agent IS NULL AS broadcast,
    r.read_at,r.acknowledged,m.metadata,o.name AS operation
    FROM messages m JOIN operations o ON o.id=m.op JOIN participants p ON p.op=m.op AND p.agent=?
    LEFT JOIN message_reads r ON r.message=m.id AND r.agent=p.agent
    WHERE (?='' OR m.op=?) AND (m.agent IS NULL OR m.agent=p.agent) AND coalesce(json_extract(m.metadata,'$.command'),0)=0
    AND (m.expires IS NULL OR julianday(m.expires)>julianday('now')) ORDER BY m.rowid DESC`+
    (operation?'':' LIMIT 60'),actor,operation,operation);
  return messages.map(message=>({...message,metadata:message.metadata?JSON.parse(message.metadata):null}));
}

async function player(db,user,selected){
  const op=await playerOperation(db,user.id,selected);
  const operations=await rows(db,'SELECT o.id,o.name,o.status FROM operations o JOIN participants p ON p.op=o.id WHERE p.agent=? ORDER BY o.rowid DESC',user.id);
  const profile=Object.fromEntries(personnelFields.split(',').filter(k=>k!=='demo').map(key=>[key,user[key]]));
  if(!op)return {role:'agent',profile,operations,op:null,missions:[],messages:[],targets:[],reports:[],standings:[]};
  const [missions,messages,targets,reports,debrief,standings]=await Promise.all([
    !['Preparing','Recruitment open'].includes(op.status)?rows(db,`SELECT a.id,a.reference,a.codename,a.title,a.objective,a.instructions,a.status,a.position,a.closed,m.category,m.image FROM assignments a LEFT JOIN missions m ON m.id=a.mission WHERE a.op=? AND a.agent=? ORDER BY a.position`,op.id,user.id):[],
    playerMessages(db,user.id,op.id),
    rows(db,`SELECT u.id,u.codename FROM participants p JOIN users u ON u.id=p.agent
      WHERE p.op=? AND u.id<>? AND u.revoked=0 ORDER BY u.codename`,op.id,user.id),
    rows(db,`SELECT r.id,r.assignment,r.description,r.evidence,r.status,r.response,r.submitted
      FROM reports r JOIN assignments a ON a.id=r.assignment
      WHERE a.op=? AND r.agent=? ORDER BY r.submitted DESC,r.rowid DESC`,op.id,user.id),
    op.published?rows(db,`SELECT u.codename,a.reference,a.codename AS mission_name,a.objective,a.status
      FROM assignments a JOIN users u ON u.id=a.agent WHERE a.op=? ORDER BY u.codename,a.position`,op.id):null,
    rows(db,`SELECT u.codename,COUNT(a.id) AS completed,u.id=? AS own
      FROM participants p JOIN users u ON u.id=p.agent
      LEFT JOIN assignments a ON a.op=p.op AND a.agent=p.agent AND a.status='Accomplished'
      WHERE p.op=? AND u.revoked=0 GROUP BY u.id
      ORDER BY completed DESC,u.codename COLLATE NOCASE,u.id`,user.id,op.id)
  ]);
  const winner=op.winner?await get(db,'SELECT codename FROM users WHERE id=?',op.winner):null;
  const selectedReports=op.published?await rows(db,`SELECT u.codename,a.codename AS mission_name,r.description,r.status
    FROM reports r JOIN assignments a ON a.id=r.assignment JOIN users u ON u.id=r.agent
    WHERE a.op=? AND r.featured=1 ORDER BY r.submitted`,op.id):[];
  return {role:'agent',profile,operations,op:{...op,winner_name:winner?.codename,can_submit:isRunning(op)},missions,messages,targets,reports,debrief,selectedReports,standings};
}

async function reportMission(env,user,input){
  const db=env.DB;
  const op=await playerOperation(db,user.id,str(input.op,60));
  requireValue(op&&isRunning(op),'Field submissions are closed.',409);
  const assignment=await get(db,'SELECT * FROM assignments WHERE id=? AND op=? AND agent=?',str(input.id,60),op.id,user.id);
  requireValue(assignment,'Mission file not found.',404);
  const action=choose(input.action,['report','compromise','followup'],'report action');
  if(action==='followup'){
    const description=required(input.description,5000,'Additional information');
    const result=await run(db,`UPDATE reports SET description=description||char(10)||char(10)||'Follow-up: '||?,status='Pending',submitted=CURRENT_TIMESTAMP,decision_key=NULL
      WHERE id=? AND assignment=? AND agent=? AND status='Needs information' AND EXISTS(SELECT 1 FROM assignments WHERE id=reports.assignment AND ${keepRunning})`,
      description,str(input.report,60),assignment.id,user.id);
    requireValue(changes(result),'The follow-up request is closed.',409);
    await db.batch([audit(db,op.id,user.id,'Follow-up submitted',assignment.reference)]);
    return {};
  }
  requireValue(assignment.status==='Active','This mission has already been reported.',409);
  if(action==='compromise'){
    const result=await db.batch([
      p(db,`UPDATE assignments SET status='Compromised',closed=CURRENT_TIMESTAMP WHERE id=? AND status='Active' AND ${keepRunning}`,assignment.id),
      p(db,`INSERT INTO activity(op,user,action,detail) SELECT ?,?,'Mission compromised',? WHERE changes()=1`,op.id,user.id,assignment.reference)
    ]);
    requireValue(changes(result[0]),'The assignment has already closed.',409);
    return {};
  }
  const target=str(input.target,60)||null;
  if(target){
    requireValue(target!==user.id,'Select another participating agent.');
    await participant(db,op.id,target);
  }else{
    requireValue(await hasOtherOperative(db,op.id,user.id),'A completion report requires another participating operative.',409);
  }
  const description=required(input.description,5000,'Field report');
  const evidence=str(input.evidence,140)||null;
  if(evidence)requireValue(evidence.startsWith('evidence/'+user.id+'/')&&await env.BUCKET?.head(evidence),'Upload supporting evidence first.');
  const id=uuid();
  const auto=Boolean(op.auto_verify);
  const statements=[
    p(db,`INSERT INTO reports(id,assignment,agent,target,description,evidence,status,decided)
      SELECT ?,id,agent,?,?,?,?,CASE WHEN ?=1 THEN CURRENT_TIMESTAMP ELSE NULL END
      FROM assignments WHERE id=? AND status='Active' AND ${keepRunning}`,
      id,target,description,evidence,auto?'Approved':'Pending',auto?1:0,assignment.id),
    p(db,`UPDATE assignments SET status=?,closed=CASE WHEN ?=1 THEN CURRENT_TIMESTAMP ELSE NULL END
      WHERE id=? AND EXISTS(SELECT 1 FROM reports WHERE id=?)`,auto?'Accomplished':'Awaiting verification',auto?1:0,assignment.id,id)
  ];
  if(auto)statements.push(p(db,`INSERT INTO messages(id,op,agent,subject,content) SELECT ?,?,?,'MISSION ACCOMPLISHED','Objective recorded. Operational record updated.' WHERE EXISTS(SELECT 1 FROM reports WHERE id=?)`,uuid(),op.id,user.id,id));
  statements.push(p(db,`INSERT INTO activity(op,user,action,detail) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM reports WHERE id=?)`,op.id,user.id,auto?'Mission automatically verified':'Mission report submitted',assignment.reference,id));
  const result=await db.batch(statements);
  requireValue(changes(result[0]),'The assignment or operation has closed.',409);
  return {auto};
}

async function markRead(db,user,input){
  const id=str(input.id,60);
  const allowed=await get(db,`SELECT m.id,json_extract(m.metadata,'$.ack') AS ack FROM messages m JOIN participants p ON p.op=m.op
    WHERE m.id=? AND p.agent=? AND (m.agent IS NULL OR m.agent=p.agent) AND coalesce(json_extract(m.metadata,'$.command'),0)=0
    AND (m.expires IS NULL OR julianday(m.expires)>julianday('now'))`,id,user.id);
  if(!allowed)return {read:false};
  if(input.action==='ack')requireValue(allowed.ack,'This transmission does not require acknowledgement.');
  await run(db,`INSERT INTO message_reads(message,agent,acknowledged) VALUES(?,?,CASE WHEN ?=1 THEN CURRENT_TIMESTAMP END)
    ON CONFLICT(message,agent) DO UPDATE SET acknowledged=coalesce(message_reads.acknowledged,excluded.acknowledged)`,id,user.id,input.action==='ack'?1:0);
  return {read:true};
}
async function txAfterChange(db){
  try{await txProcess(db)}catch(failure){console.error('Transmission delivery check:',failure.message)}
}

async function route(request,env){
  const url=new URL(request.url);
  const path=url.pathname;
  const method=request.method;
  if(method==='GET'||method==='HEAD'){
    if(path==='/'||path==='/core')return response(method==='HEAD'?null:documentHTML,'text/html; charset=utf-8');
    if(Object.hasOwn(assets,path)){
      const asset=assets[path];
      const body=path.endsWith('.webp')?Uint8Array.from(atob(asset.data),c=>c.charCodeAt(0)):asset.data;
      return response(method==='HEAD'?null:body,asset.type,200,{'Cache-Control':'public, max-age=300'});
    }
  }
  if(path==='/mcp'&&method==='POST')return txMcp(request,env);
  if(!path.startsWith('/api/'))return response('Terminal address not recognised.','text/plain',404);
  requireValue(env.DB,'The Directorate data connection is unavailable.',503);
  if(['POST','PUT','DELETE'].includes(method)){
    const origin=request.headers.get('origin');
    requireValue((!origin||origin===url.origin)&&request.headers.get('sec-fetch-site')!=='cross-site','Access denied.',403);
  }
  if(path.startsWith('/api/core/'))return coreAPI(request,env,url);
  if(path==='/api/delivery-scheduler'&&method==='POST'){
    await txSchedulerAuthorize(request,env.DCO_SCHEDULER_SECRET);
    const result=await txRunScheduler(env.DB,'external',env);
    return json(result,result.failures?500:200);
  }
  if(path==='/api/delivery-scheduler/test'&&method==='POST'){
    await txSchedulerAuthorize(request,env.DCO_SCHEDULER_QA_SECRET);
    const {source}=await readJSON(request);
    return json(await txArmSchedulerCheck(env.DB,source));
  }
  if(path==='/api/identify'&&method==='POST'){
    const identity=await authenticate(request,env,await readJSON(request));
    await txAfterChange(env.DB);
    return identity;
  }
  let user=await session(request,env.DB);
  if(user&&await coreCompeting(env.DB,user))user={...user,role:'agent',platformCompeting:true};
  requireValue(user,'Identification required.',401);
  if(path==='/api/state'&&method==='GET'){
    await txAfterChange(env.DB);
    const selected=str(url.searchParams.get('op'),60);
    if(user.role==='admin'){
      await ensureOperation(env.DB);
      return json(await control(env.DB,selected));
    }
    return json(await player(env.DB,user,selected));
  }
  if(path==='/api/transmissions'&&(method==='GET'||method==='POST')){
    requireValue(user.role==='admin','Mission Control clearance is required.',403);
    if(method==='POST')return json(await txControl(env,user,await readJSON(request)));
    const op=await opById(env.DB,str(url.searchParams.get('op'),60));
    return json(await txDashboard(env,op.id));
  }
  if(path==='/api/transmission-media'){
    if(['POST','PUT','DELETE'].includes(method)){
      requireValue(user.role==='admin','Mission Control clearance is required.',403);
      return json(await txUpload(request,env,url));
    }
    if(method==='GET'||method==='HEAD')return txMedia(request,env,user,url);
  }
  if(path==='/api/file'&&method==='GET')return privateFile(env,user,url);
  if(path==='/api/upload'&&method==='POST')return json(await upload(request,env,user,url.searchParams.get('kind')));
  if(path==='/api/disconnect'&&method==='POST'){
    await run(env.DB,'DELETE FROM sessions WHERE token=?',user.token);
    return json({},200,{'Set-Cookie':sessionCookie()});
  }
  if(path==='/api/control'&&method==='POST'){
    requireValue(user.role==='admin','Mission Control clearance is required.',403);
    const result=await operate(env,user,await readJSON(request));
    await txAfterChange(env.DB);
    return json(result);
  }
  if(path==='/api/field'&&method==='POST'){
    requireValue(user.role==='agent','An agent identity is required.',403);
    const input=await readJSON(request);
    if(input.action==='read'||input.action==='ack')return json(await markRead(env.DB,user,input));
    const result=await reportMission(env,user,input);
    await txAfterChange(env.DB);
    return json(result);
  }
  return json({error:'Terminal address not recognised.'},404);
}

export default {
  async scheduled(_event,env){
    const result=await txRunScheduler(env.DB,'worker',env);
    if(result.failures)throw new Error('Transmission delivery failed.');
  },
  async fetch(request,env,executionCtx){
    try { const response=await route(request,env);
      if(response.ok&&request.method==='POST'&&/^\/api\/core\/(command|slack)$/.test(new URL(request.url).pathname)&&executionCtx?.waitUntil)executionCtx.waitUntil(dcoSlackDrain(env).catch(()=>{}));
      return response; }
    catch (failure) {
      if(failure.status)return json({error:failure.message},failure.status);
      const detail=String(failure.message ?? '');
      if(detail.includes('UNIQUE constraint failed'))return json({error:'That record conflicts with an existing entry.'},409);
      console.error('Directorate request failed:',detail);
      return json({error:'Terminal request failed. Try again.'},500);
    }
  }
};
