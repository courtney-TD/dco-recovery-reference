const txSchedulerSources={external:'External scheduler',sites:'ChatGPT schedule',worker:'Hosted Worker'};
const txSchedulerNow=()=>new Date().toISOString();

async function txSchedulerAuthorize(request,secret){
  const supplied=request.headers.get('authorization')?.match(/^Bearer ([a-f0-9]{64})$/i)?.[1];
  const authorized=secret&&supplied&&equal(await digest(secret),await digest(supplied));
  requireValue(authorized,'Scheduler authorization required.',401);
}

async function txRunScheduler(db,source,env=null){
  const id=uuid(),started=txSchedulerNow();
  await run(db,`INSERT INTO transmission_scheduler_runs(id,source,started,status) VALUES(?,?,?,'Running')`,id,source,started);
  let issued=0,failures=0;
  try{
    ({issued,failures}=await txProcess(db,'','',source,id));
    const core=await coreSweep(db,Date.now(),source);
    issued+=core.issued;
    failures+=core.failures;
    if(env)await dcoSlackDrain(env);
    await run(db,`UPDATE transmission_scheduler_checks AS c SET
      delivered=(SELECT replace(created,' ','T')||'Z' FROM messages WHERE transmission=c.plan AND op=c.op AND agent=c.agent),
      scheduler_run=(SELECT scheduler_run FROM transmission_runs WHERE plan=c.plan AND occurrence='operation'), copies=1
      WHERE source=? AND delivered IS NULL AND
        (SELECT count(*) FROM messages WHERE transmission=c.plan)=1 AND
        EXISTS (SELECT 1 FROM messages m JOIN participants p ON p.op=m.op AND p.agent=m.agent
          WHERE m.transmission=c.plan AND m.op=c.op AND m.agent=c.agent AND julianday(m.created)>=julianday(c.due))`,source);
    await run(db,"DELETE FROM transmission_scheduler_runs WHERE id IN (SELECT id FROM transmission_scheduler_runs WHERE started < strftime('%Y-%m-%dT%H:%M:%fZ','now','-14 days') LIMIT 200)").catch(()=>{});
  }catch(err){
    failures++;
    console.error('Transmission scheduler failed',source,id,err.message);
  }
  await run(db,`UPDATE transmission_scheduler_runs SET finished=?,status=?,issued=?,failures=? WHERE id=?`,
    txSchedulerNow(),failures?'Failed':'Succeeded',issued,failures,id);
  return {issued,failures,run:id};
}

async function txSchedulerHealth(env){
  const [runs,summaries,checks]=await Promise.all([
    rows(env.DB,'SELECT * FROM transmission_scheduler_runs ORDER BY started DESC LIMIT 25'),
    rows(env.DB,`SELECT source,max(started) AS last_started,
      max(CASE WHEN status='Succeeded' THEN finished END) AS last_success
      FROM transmission_scheduler_runs GROUP BY source`),
    rows(env.DB,`SELECT source,due,delivered,copies,scheduler_run FROM transmission_scheduler_checks ORDER BY due DESC LIMIT 5`)
  ]);
  const epoch=Date.now();
  const sources=Object.entries(txSchedulerSources).map(([source,label])=>{
    const summary=summaries.find(item=>item.source===source);
    const latest=runs.find(item=>item.source===source);
    const externalMinutes=Number(env.DCO_EXTERNAL_SCHEDULER_MINUTES);
    const period=source==='sites'&&env.DCO_SITES_SCHEDULER_ENABLED==='true'&&env.DCO_SITES_SCHEDULER_START?60:
      source==='external'&&Number.isInteger(externalMinutes)&&externalMinutes>=1&&externalMinutes<=5?externalMinutes:0;
    const interval=period*60_000;
    const first=source==='sites'?Date.parse(env.DCO_SITES_SCHEDULER_START):0;
    const next=period&&Number.isFinite(first)?first+Math.max(0,Math.floor((epoch-first)/interval)+1)*interval:null;
    const overdue=next!==null&&epoch-first>=interval&&(!summary?.last_started||epoch-Date.parse(summary.last_started)>interval+120_000);
    const stalled=latest?.status==='Running'&&epoch-Date.parse(latest.started)>120_000;
    const enabled=period>0||source==='worker'&&env.DCO_WORKER_CRON_ENABLED==='true';
    const status=!enabled?'Inactive':overdue?'Overdue':stalled?'Stalled':latest?.status|| (period?'Awaiting first run':'Inactive');
    return {source,label,status,lastSuccess:summary?.last_success,next:next===null?null:new Date(next).toISOString(),period};
  });
  return {runs,sources,checks};
}

async function txArmSchedulerCheck(db,requestedSource){
  const source=choose(requestedSource,['external','sites'],'test scheduler');
  const pending=await get(db,'SELECT id,due FROM transmission_scheduler_checks WHERE source=? AND delivered IS NULL',source);
  if(pending)return pending;
  const id=uuid(),op='delivery-test-'+id,agent='delivery-test-'+id,plan=uuid();
  const due=new Date(Math.ceil((Date.now()+20_000)/1000)*1000).toISOString();
  const config=JSON.stringify({method:'fixed',audience:'selected',people:[agent],at:due,expiry:null,ref:'QA',conditions:[],cadence:'operation',offset:0,post:true});
  await db.batch([
    p(db,"INSERT INTO operations(id,name,reference,status) VALUES(?,?,?,'Completed')",op,'Delivery scheduler test','QA-'+id),
    p(db,"INSERT INTO users(id,designation,role,hash,salt,real_name,codename) VALUES(?,?,'agent',?,?,?,?)",
      agent,'QA-'+id,random(32),random(16),'Scheduler test operative','DELIVERY QA'),
    p(db,'INSERT INTO participants(op,agent) VALUES(?,?)',op,agent),
    p(db,`INSERT INTO transmission_plans(id,op,title,subject,sender,classification,priority,format,content,config,status)
      VALUES(?,?,'Delivery check','Private delivery check','Mission Control','Operational advisory','Routine','Written',?,?,'Scheduled')`,
      plan,op,'This record verifies an unattended delivery to the test operative.',config),
    p(db,'INSERT INTO transmission_scheduler_checks(id,source,op,agent,plan,due) VALUES(?,?,?,?,?,?)',id,source,op,agent,plan,due)
  ]);
  return {id,due};
}
