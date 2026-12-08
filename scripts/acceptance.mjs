import { randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import worker from '../dist/server/index.js';

const sql = new DatabaseSync(':memory:');
for (const migration of ['0000_directorate','0001_visual_archive','0002_quiet_signal','0003_blind_draw','0004_optional_report_target','0005_transmissions','0006_delivery_scheduler','0007_core_operations','0008_core_media','0009_slack_notifications']) {
  if(migration==='0002_quiet_signal'){
    sql.prepare("INSERT INTO operations(id,name,reference,status) VALUES(?,?,?,'Completed')").run('legacy','Don’t Get Got','DCO-OLD');
  }
  sql.exec(await readFile(new URL('../drizzle/'+migration+'.sql',import.meta.url),'utf8'));
}
const prepare = query => ({
  bind: (...values) => ({
    first: async () => sql.prepare(query).get(...values),
    all: async () => ({results:sql.prepare(query).all(...values)}),
    run: async () => ({meta:sql.prepare(query).run(...values)})
  })
});
const DB = {
  prepare,
  async batch(statements) {
    sql.exec('BEGIN');
    try{
      const results=[];
      for(const statement of statements)results.push(await statement.run());
      sql.exec('COMMIT');
      return results;
    }
    catch(error){sql.exec('ROLLBACK');throw error}
  }
};
const files=new Map();
const BUCKET={
  async put(key,body,{httpMetadata}) {files.set(key,{body,httpMetadata})},
  async head(key) {return files.get(key)},
  async get(key) {return files.get(key)}
};
const env={DB,BUCKET,DCO_INITIAL_ACCESS_CODE:randomBytes(24).toString('hex')};
const origin='https://test.chatgpt.site';
async function req(path,{data,cookie,raw,status=200,ip='192.0.2.1'}={}){
  const r=await worker.fetch(new Request(origin+path,{
    method:data===undefined?'GET':'POST',
    headers:{'CF-Connecting-IP':ip,...(cookie?{Cookie:cookie}:{}),...(data===undefined?{}:{Origin:origin,'Content-Type':raw?'image/png':'application/json'})},
    body:data===undefined?undefined:raw?data:JSON.stringify(data)
  }),env);
  assert.equal(r.status,status,path+' '+(r.status===status?'':await r.clone().text()));
  return {body:r.headers.get('content-type').includes('json')?await r.json():undefined,
    cookie:r.headers.get('set-cookie')?.split(';')[0],headers:r.headers};
}
const identify=(designation,code,status=200)=>req('/api/identify',{data:{designation,code},status});
const state=(cookie,op='')=>req('/api/state'+(op?'?op='+op:''),{cookie}).then(r=>r.body);
const admin=(action,cookie,op,data={},status=200)=>req('/api/control',{cookie,data:{...data,op,action},status}).then(r=>r.body);
const field=(action,cookie,op,data={},status=200)=>req('/api/field',{cookie,data:{...data,op,action},status}).then(r=>r.body);

await req('/');
await req('/api/state',{status:401});
await identify('MISSION-CONTROL','wrong',401);
const {cookie:control,headers}=await identify('MISSION-CONTROL',env.DCO_INITIAL_ACCESS_CODE);
assert.match(headers.get('set-cookie'),/Secure; HttpOnly; SameSite=Strict/);
let d=await state(control);
const op=d.op.id;
assert.equal(d.op.name,'QUIET SIGNAL');
const legacy=d.operations.find(operation=>operation.id==='legacy');
assert.equal(legacy.name,'QUIET SIGNAL');
assert.equal(legacy.reference,'DCO-OLD');
assert.equal(legacy.status,'Completed');
assert.equal(d.library.length,12);
const {credentials}=await admin('recruitDemo',control,op);
assert.equal(credentials.length,3);
const [a,b,c]=await Promise.all(credentials.map(async x=>({...x,cookie:(await identify(x.designation,x.code)).cookie})));
const extra=await admin('saveAgent',control,op,{real_name:'Example agent',codename:'PULSE'});
await admin('revoke',control,op,{id:extra.id});
await identify(extra.designation,extra.code,401);
await admin('plan',control,op,{mode:'auto'});
await admin('settings',control,op,{...d.op,repeats:false});
const denied=await admin('plan',control,op,{mode:'auto'},400);
assert.match(denied.error,/needs 18 eligible mission files.*12/);
await admin('settings',control,op,{...d.op,repeats:true});
const importMission={reference:'QA-IMPORT',title:'Review',objective:'Test imported objective'};
assert.deepEqual(await admin('import',control,op,{missions:[importMission,importMission]}),{imported:1,skipped:1});
assert.deepEqual(await admin('import',control,op,{missions:[{...importMission,title:'Changed title'}]}),{imported:0,skipped:1});
assert.equal((await state(control,op)).library.find(m=>m.reference===importMission.reference).title,'Review');
d=await state(control);
assert.equal(d.library.length,13);
const [plannedA,plannedB]=[a,b].map(x=>d.assignments.filter(r=>r.agent===x.id));
assert.equal(plannedA.length,6);
assert.notDeepEqual(plannedA.map(m=>m.mission),plannedB.map(m=>m.mission));
assert.equal((await state(a.cookie)).missions.length,0);
await admin('transition',control,op,{status:'Active'});
const scheduled=(await state(control,op)).op;
const expired=new Date(Date.now()-60_000).toISOString();
await admin('settings',control,op,{...scheduled,ends:expired.replace('T',' ').slice(0,19)});
const afterClose=await state(a.cookie,op);
assert.equal(afterClose.op.status,'Active');
assert.equal(afterClose.op.can_submit,false);
assert.equal(afterClose.op.ends,expired.slice(0,19)+'.000Z');
assert.ok(afterClose.targets.every(target=>!('designation' in target)));
await field('report',a.cookie,op,{id:afterClose.missions[0].id,target:b.id,description:'Outside reporting window'},409);
const futureStart=new Date(Date.now()+60_000).toISOString();
await admin('settings',control,op,{...scheduled,starts:futureStart});
assert.equal((await state(a.cookie,op)).op.can_submit,false);
await admin('settings',control,op,scheduled);
assert.equal((await state(a.cookie,op)).op.can_submit,true);
const aState=await state(a.cookie);
const bState=await state(b.cookie);
assert.equal(aState.missions.length,6);
assert.equal(bState.missions.length,6);
assert.equal(aState.profile.id,a.id);
assert.ok(!JSON.stringify(aState).includes(bState.profile.real_name));
assert.ok(!JSON.stringify(aState).includes(bState.missions[0].id));
const [am1,am2,am3,am4]=aState.missions;
const [bm1,bm2,bm3]=bState.missions;
await admin('send',control,op,{agent:a.id,subject:'Private',classification:'Restricted',content:'Restricted test transmission'});
assert.equal((await state(a.cookie)).messages.some(m=>m.subject==='Private'),true);
assert.equal((await state(b.cookie)).messages.some(m=>m.subject==='Private'),false);
await field('report',a.cookie,op,{id:bm1.id,target:b.id,description:'Unauthorised'},404);
await admin('send',a.cookie,op,{},403);
const png=Uint8Array.from([137,80,78,71,13,10,26,10,0]);
const uniqueMission=plannedA.find(m=>!plannedB.some(other=>other.mission===m.mission));
assert.ok(uniqueMission);
const existingMission=d.library.find(m=>m.id===uniqueMission.mission);
const {body:archiveUpload}=await req('/api/upload?kind=mission&title=Archive%20sample',{cookie:control,data:png,raw:true});
await req('/api/upload?kind=mission',{cookie:a.cookie,data:png,raw:true,status:403});
await req('/api/file?key='+encodeURIComponent(archiveUpload.key),{cookie:a.cookie,status:404});
await admin('saveMission',control,op,{...existingMission,image:archiveUpload.key});
assert.ok((await state(control)).missionImages.some(image=>image.key===archiveUpload.key));
const changedAssignment=(await state(a.cookie)).missions.find(m=>m.id===uniqueMission.id);
assert.equal(changedAssignment.image,archiveUpload.key);
assert.equal(changedAssignment.objective,uniqueMission.objective);
await req('/api/file?key='+encodeURIComponent(archiveUpload.key),{cookie:a.cookie});
await req('/api/file?key='+encodeURIComponent(archiveUpload.key),{cookie:b.cookie,status:404});
await admin('saveMission',control,op,{...existingMission,image:'archive:signals'});
assert.equal((await state(a.cookie)).missions.find(m=>m.id===uniqueMission.id).image,'archive:signals');
await admin('saveMission',control,op,{...existingMission,image:''});
assert.equal((await state(a.cookie)).missions.find(m=>m.id===uniqueMission.id).image,null);
const {body:transmission}=await req('/api/upload?kind=transmission',{cookie:control,data:png,raw:true});
await admin('send',control,op,{agent:a.id,subject:'Archive attachment',classification:'Restricted',content:'Image included.',image:transmission.key});
assert.ok((await state(a.cookie)).messages.some(message=>message.image===transmission.key));
await req('/api/file?key='+encodeURIComponent(transmission.key),{cookie:a.cookie});
await req('/api/file?key='+encodeURIComponent(transmission.key),{cookie:b.cookie,status:404});
await req('/api/file?key='+encodeURIComponent(transmission.key),{status:401});
const {body:upload}=await req('/api/upload?kind=evidence',{cookie:a.cookie,data:png,raw:true});
await field('report',a.cookie,op,{id:am1.id,description:'First report',evidence:upload.key});
await req('/api/file?key='+encodeURIComponent(upload.key),{cookie:a.cookie});
await req('/api/file?key='+encodeURIComponent(upload.key),{cookie:b.cookie,status:404});
assert.equal((await state(a.cookie)).missions[0].status,'Awaiting verification');
d=await state(control);
const r1=d.reports.find(r=>r.assignment===am1.id);
assert.equal(r1.target,null);
assert.equal(r1.target_name,null);
assert.equal((await state(a.cookie)).reports[0].id,r1.id);
await admin('decide',control,op,{id:r1.id,outcome:'information',response:'Clarify the response.'});
await field('followup',a.cookie,op,{id:am1.id,report:r1.id,description:'Additional detail.'});
await admin('decide',control,op,{id:r1.id,outcome:'approve'});
assert.equal((await state(a.cookie)).missions[0].status,'Accomplished');
const shared=plannedB.find(m=>m.mission===plannedA[0].mission);
if(shared)assert.equal((await state(b.cookie)).missions.find(m=>m.id===shared.id).status,'Active');

await field('compromise',a.cookie,op,{id:am4.id});
await field('report',a.cookie,op,{id:am4.id,target:b.id,description:'Too late'},409);
await admin('transition',control,op,{status:'Suspended'});
await field('report',a.cookie,op,{id:am2.id,target:b.id,description:'Suspended'},409);
await admin('transition',control,op,{status:'Active'});
for(const [agent,target,mission] of [[a,b,am2],[a,b,am3],[b,a,bm1],[b,a,bm2],[b,a,bm3]]){
  await field('report',agent.cookie,op,{id:mission.id,target:target.id,description:'Verified test attempt'});
}
d=await state(control);
const reportFor=mission=>d.reports.find(r=>r.assignment===mission.id).id;
for(const m of [am2,bm1,bm2])await admin('decide',control,op,{id:reportFor(m),outcome:'approve'});
const race=await Promise.allSettled([am3,bm3].map(m=>admin('decide',control,op,{id:reportFor(m),outcome:'approve'})));
assert.equal(race.filter(x=>x.status==='fulfilled').length,1);
d=await state(control);
assert.equal(d.op.status,'Completed');
assert.ok([a.id,b.id].includes(d.op.winner));
assert.equal(d.messages.filter(m=>m.subject==='ELITE OPERATIVE STATUS').length,1);
assert.ok(!(await state(c.cookie)).debrief);
await field('compromise',c.cookie,op,{id:(await state(c.cookie)).missions[0].id},409);
await admin('publish',control,op,{publish:true});
assert.ok((await state(c.cookie)).debrief.some(x=>x.codename===a.codename));
const reset=await admin('resetCode',control,op,{id:c.id});
await req('/api/state',{cookie:c.cookie,status:401});
await identify(c.designation,c.code,401);
const newC=await identify(c.designation,reset.code);
await req('/api/disconnect',{cookie:newC.cookie,data:{}});
await req('/api/state',{cookie:newC.cookie,status:401});
const {op:blindOp}=await admin('newOperation',control,op,{name:'Blind Operation'});
await admin('enlist',control,blindOp,{id:a.id});
await admin('enlist',control,blindOp,{id:b.id});
const beforeBlind=await state(control,blindOp);
await admin('settings',control,blindOp,{...beforeBlind.op,repeats:false,win_count:2});
assert.deepEqual(await admin('blindDraw',control,blindOp),{drawn:12});
let sealed=await state(control,blindOp);
assert.equal(sealed.op.blind_draw,1);
assert.equal(sealed.op.auto_verify,1);
assert.equal(sealed.assignments.length,12);
assert.ok(sealed.assignments.every(row=>Object.keys(row).sort().join(',')==='agent,status'));
assert.equal((await state(a.cookie,blindOp)).missions.length,0);
await admin('plan',control,blindOp,{mode:'auto'},409);
await admin('assign',control,blindOp,{mode:'apply',plan:{}},409);
await admin('settings',control,blindOp,{...sealed.op,repeats:false,auto_verify:false});
assert.equal((await state(control,blindOp)).op.auto_verify,1);
await admin('transition',control,blindOp,{status:'Active'});
await admin('blindDraw',control,blindOp,{},409);
const blindA=await state(a.cookie,blindOp);
const blindB=await state(b.cookie,blindOp);
assert.equal(blindA.missions.length,6);
assert.equal(blindB.missions.length,6);
assert.equal(new Set([...blindA.missions,...blindB.missions].map(m=>m.reference)).size,12);
assert.equal(blindA.standings.length,2);
assert.ok(blindA.standings.every(row=>Object.keys(row).sort().join(',')==='codename,completed,own'));
assert.equal(blindA.standings.find(row=>row.own).codename,a.codename);
const tx=(action,values={},status=200)=>req('/api/transmissions',{cookie:control,status,data:{...values,op:blindOp,action}}).then(r=>r.body);
const txInbox=cookie=>state(cookie,blindOp).then(d=>d.messages);
const draft={title:'QA note',subject:'For {{codename}}',format:'Written',classification:'Handler communication',content:'# Field note\n\nKeep this dossier private.'};
const individual=await tx('send',{...draft,config:{audience:'selected',people:[a.id],ack:true}});
assert.equal(individual.issued,1);
const received=(await txInbox(a.cookie)).find(m=>m.subject==='For '+a.codename);
assert.equal(received.metadata.ack,true);
assert.ok(!(await txInbox(b.cookie)).some(m=>m.id===received.id));
await field('ack',a.cookie,blindOp,{id:received.id});
assert.ok((await txInbox(a.cookie)).find(m=>m.id===received.id).acknowledged);
assert.equal((await field('ack',b.cookie,blindOp,{id:received.id})).read,false);
await tx('save',{...draft,subject:'{{access_code}}'},400);
await req('/api/transmissions?op='+blindOp,{cookie:a.cookie,status:403});
const due=new Date(Date.now()-60_000).toISOString();
const fixed=await tx('activate',{...draft,subject:'Clock dispatch',config:{method:'fixed',at:due}});
await worker.scheduled({},env);
await worker.scheduled({},env);
assert.equal(sql.prepare('SELECT count(*) AS n FROM messages WHERE transmission=?').get(fixed.id).n,2);
await tx('activate',{...draft,subject:'Operation start dispatch',config:{method:'relative',anchor:'operationStart'}});
await tx('activate',{...draft,subject:'Milestone for {{codename}}',config:{method:'event',audience:'eventAgent',cadence:'agent',conditions:[{event:'completed',value:1},{event:'operationStart',value:1}]}});
// Only a matching authenticated scheduler can deliver its check, even when site traffic is active.
env.DCO_SCHEDULER_SECRET=randomBytes(32).toString('hex');
env.DCO_SCHEDULER_QA_SECRET=randomBytes(32).toString('hex');
env.DCO_SCHEDULER_OWNER='owner@example.test';
const cron=(path,secret,data={})=>worker.fetch(new Request(origin+path,{method:'POST',
  headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json'},body:JSON.stringify(data)
}),env);
assert.equal((await cron('/api/delivery-scheduler','c'.repeat(64))).status,401);
assert.equal((await cron('/api/delivery-scheduler/test',env.DCO_SCHEDULER_SECRET,{source:'external'})).status,401);
const qa=await (await cron('/api/delivery-scheduler/test',env.DCO_SCHEDULER_QA_SECRET,{source:'external'})).json();
const qaPlan=sql.prepare('SELECT plan,op,agent FROM transmission_scheduler_checks WHERE id=?').get(qa.id);
sql.prepare('UPDATE transmission_scheduler_checks SET due=? WHERE id=?').run(due,qa.id);
sql.prepare("UPDATE transmission_plans SET config=json_set(config,'$.at',?) WHERE id=?").run(due,qaPlan.plan);
const testControl=await state(control);
assert.ok(!testControl.operations.some(o=>o.id===qaPlan.op));
assert.ok(!testControl.people.some(a=>a.id===qaPlan.agent));
await worker.scheduled({},env);
assert.equal(sql.prepare('SELECT count(*) AS n FROM messages WHERE transmission=?').get(qaPlan.plan).n,0);
const cronResults=[await cron('/api/delivery-scheduler',env.DCO_SCHEDULER_SECRET),
  await cron('/api/delivery-scheduler',env.DCO_SCHEDULER_SECRET)];
assert.ok(cronResults.every(r=>r.ok),JSON.stringify({responses:await Promise.all(cronResults.map(r=>r.json())),plans:sql.prepare("SELECT status,error FROM transmission_plans WHERE id=?").get(qaPlan.plan)}));
assert.equal(sql.prepare('SELECT count(*) AS n FROM messages WHERE transmission=?').get(qaPlan.plan).n,1);
const qaProof=sql.prepare(`SELECT c.copies,c.scheduler_run,m.agent,m.op,r.source,r.status FROM transmission_scheduler_checks c
  JOIN transmission_scheduler_runs r ON r.id=c.scheduler_run JOIN messages m ON m.transmission=c.plan WHERE c.id=?`).get(qa.id);
assert.equal(qaProof.copies,1);
assert.equal(qaProof.agent,qaPlan.agent);
assert.equal(qaProof.op,qaPlan.op);
assert.equal(qaProof.source,'external');
assert.equal(qaProof.status,'Succeeded');
const mcp=await worker.fetch(new Request(origin+'/mcp',{method:'POST',
  headers:{'oai-authenticated-user-email':env.DCO_SCHEDULER_OWNER},
  body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'process_due_transmissions',arguments:{dry_run:false}}})
}),{...env,DCO_SITES_IDENTITY_VERIFIED:'true'});
assert.equal((await mcp.json()).result.structuredContent.failures,0);
const future=new Date(Date.now()+3600_000).toISOString();
const paused=await tx('activate',{...draft,subject:'Paused dispatch',config:{method:'fixed',at:future}});
await tx('pause',{id:paused.id});
await tx('cancel',{id:paused.id});
const queue=await req('/api/transmissions?op='+blindOp,{cookie:control}).then(r=>r.body);
assert.equal(queue.plans.find(p=>p.id===paused.id).status,'Cancelled');
assert.ok(queue.deliveries.some(d=>d.id===received.id&&d.acknowledged));
assert.ok((await txInbox(b.cookie)).some(m=>m.subject==='Operation start dispatch'));
const {body:blindEvidence}=await req('/api/upload?kind=evidence',{cookie:a.cookie,data:png,raw:true});
for(const assignment of blindA.missions.slice(0,2)){
  assert.deepEqual(await field('report',a.cookie,blindOp,{id:assignment.id,description:'Private blind report',evidence:blindEvidence.key}),{auto:true});
}
assert.equal((await txInbox(a.cookie)).filter(m=>m.subject==='Milestone for '+a.codename).length,1);
assert.ok(!(await txInbox(b.cookie)).some(m=>m.subject.startsWith('Milestone for')));
assert.deepEqual((await state(b.cookie,blindOp)).standings.map(row=>[row.codename,row.completed]),[[a.codename,2],[b.codename,0]]);
sealed=await state(control,blindOp);
assert.equal(sealed.op.status,'Completed');
assert.equal(sealed.op.winner,a.id);
assert.equal(sealed.reports.length,0);
assert.ok(sealed.assignments.every(row=>Object.keys(row).sort().join(',')==='agent,status'));
assert.ok(!sealed.activity.some(row=>row.action==='Mission automatically verified'));
await req('/api/file?key='+encodeURIComponent(blindEvidence.key),{cookie:control,status:404});
await req('/api/file?key='+encodeURIComponent(blindEvidence.key),{cookie:a.cookie});
await admin('publish',control,blindOp,{publish:true});
assert.equal((await state(control,blindOp)).reports.length,2);
// Core operation entry uses existing personnel. The combined inbox must retain
// the legacy recipient rules and the original read receipt.
const {op:correspondenceOp}=await admin('newOperation',control,op,{name:'Synthetic correspondence'});
const playerOne=await admin('saveAgent',control,correspondenceOp,{real_name:'Synthetic reader',codename:'READER'});
const playerTwo=await admin('saveAgent',control,correspondenceOp,{real_name:'Synthetic observer',codename:'OBSERVER'});
const [reader,observer]=await Promise.all([playerOne,playerTwo].map(async account=>({
  ...account,cookie:(await identify(account.designation,account.code)).cookie
})));
const schedule={starts:Date.UTC(2027,0,4,6),ends:Date.UTC(2027,0,8,15),resupplyAt:Date.UTC(2027,0,6,7),opens:8,closes:17};
const {body:coreDraft}=await req('/api/core/operations',{cookie:control,data:{name:'Synthetic preparation',...schedule},status:201});
const corePath='/api/core/state?op='+coreDraft.id;
const coreState=cookie=>req(corePath,{cookie}).then(r=>r.body);
const coreCommand=(cookie,action,data={},status=200)=>req('/api/core/command?op='+coreDraft.id,
  {cookie,data:{commandId:crypto.randomUUID(),action,...data},status}).then(r=>r.body);
await req(corePath,{cookie:reader.cookie,status:404});
assert.deepEqual((await coreState(control)).invitationChoices.map(x=>x.codename).sort(),['OBSERVER','READER']);
await coreCommand(control,'configure',{...schedule,opens:9,closes:16});
assert.equal((await coreState(control)).calendar.opens,9);
await coreCommand(control,'authorise',{},409);
await coreCommand(control,'invite',{id:reader.id});
await coreCommand(control,'invite',{id:observer.id});
assert.equal((await coreState(reader.cookie)).membership,'invited');
await coreCommand(reader.cookie,'enrol',{consent:true});
await coreCommand(reader.cookie,'invite',{id:observer.id},403);
await admin('enlist',control,correspondenceOp,{id:reader.id});
await admin('enlist',control,correspondenceOp,{id:observer.id});
await admin('send',control,correspondenceOp,{agent:reader.id,subject:'Private historical note',classification:'Restricted',content:'Synthetic message'});
const combined=(await coreState(reader.cookie)).correspondence.find(m=>m.subject==='Private historical note');
assert.ok(combined?.id&&!combined.read_at);
assert.ok(!(await coreState(observer.cookie)).correspondence.some(m=>m.id===combined.id));
const original=(await state(reader.cookie,correspondenceOp)).messages.find(m=>m.id===combined.id);
assert.deepEqual(original,combined);
await field('read',reader.cookie,correspondenceOp,{id:combined.id});
assert.ok((await coreState(reader.cookie)).correspondence.find(m=>m.id===combined.id).read_at);
console.log('Passed: core draft configuration, existing-account enrolment, recipient-scoped combined inbox and shared read receipt.');

await admin('removeDemo',control,op,{confirm:'REMOVE DEMO'});
assert.equal((await state(control)).people.filter(x=>x.demo).length,0);

for(let i=0;i<8;i++)await req('/api/identify',{ip:'192.0.2.2',data:{designation:'DCO-UNKNOWN',code:'wrong'},status:401});
await req('/api/identify',{ip:'192.0.2.2',data:{designation:'DCO-UNKNOWN',code:'wrong'},status:429});
console.log('Passed: sealed random draws, private reports and live standings, independent login, rate limiting, role and data isolation, private mission and transmission imagery, private evidence, three unique test agents, verification, suspension, single-winner race, debrief permissions, credential reset, logout and demo cleanup.');
