import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes} from 'node:crypto';
const bundled=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {default:worker,dcoSlackDrain,dcoSlackTime,dcoSlackKind,dcoSlackRelevant,coreStore}=await import('data:text/javascript;base64,'+Buffer.from(bundled+'\nexport {dcoSlackDrain,dcoSlackTime,dcoSlackKind,dcoSlackRelevant,coreStore};').toString('base64'));
const sql=new DatabaseSync(':memory:');
for(const {tag} of JSON.parse(await readFile(new URL('../drizzle/meta/_journal.json',import.meta.url),'utf8')).entries)sql.exec(await readFile(new URL('../drizzle/'+tag+'.sql',import.meta.url),'utf8'));
const DB={prepare(q){return {bind(...args){return {first:async()=>sql.prepare(q).get(...args),all:async()=>({results:sql.prepare(q).all(...args)}),run:async()=>({meta:sql.prepare(q).run(...args)}),execute:()=>({meta:sql.prepare(q).run(...args)})}}}},async batch(ss){sql.exec('BEGIN');try{const r=ss.map(s=>s.execute());sql.exec('COMMIT');return r}catch(e){sql.exec('ROLLBACK');throw e}}};
const env={DB,DCO_INITIAL_ACCESS_CODE:randomBytes(24).toString('hex'),DCO_SLACK_BOT_TOKEN:'xoxb-'+randomBytes(28).toString('hex'),DCO_SLACK_TEAM_ID:'T0123456789',DCO_SLACK_TEST_RECIPIENT:'U0123456789',DCO_SLACK_ORIGIN:'https://synthetic.test'};
let cookie='',mode='',posts=[],calls=[];const realFetch=globalThis.fetch;
globalThis.fetch=async(url,init)=>{
 assert.ok(url.startsWith('https://slack.com/api/'));assert.equal(init.headers.Authorization,'Bearer '+env.DCO_SLACK_BOT_TOKEN);calls.push(url.split('/').at(-1));
 const endpoint=new URL(url),method=endpoint.pathname.split('/').at(-1),data=method==='users.info'?Object.fromEntries(endpoint.searchParams):JSON.parse(init.body);
 if(method==='users.info'){assert.equal(init.method,'GET');assert.equal(init.body,undefined);assert.equal(data.user,env.DCO_SLACK_TEST_RECIPIENT);}
 if(method==='auth.test')return Response.json({ok:true,team_id:mode==='wrong-team'?'T9999999999':env.DCO_SLACK_TEAM_ID,bot_id:'B0123456789',user_id:'U9999999999'});
 if(method==='users.info')return Response.json({ok:true,user:{id:data.user,team_id:env.DCO_SLACK_TEAM_ID,deleted:mode==='deleted',is_bot:false,real_name:'Synthetic Recipient',profile:{}}});
 if(method==='conversations.open'){assert.equal(data.users,env.DCO_SLACK_TEST_RECIPIENT);if(mode==='open-transport')throw Error('network');return Response.json({ok:true,channel:{id:'D0123456789'}})}
 assert.equal(method,'chat.postMessage');
 if(mode==='rate')return new Response('',{status:429,headers:{'Retry-After':'75'}});
 if(mode==='transport'){posts.push(data);throw Error('ambiguous external send')}
 if(mode==='revoked')return Response.json({ok:false,error:'token_revoked'});
 posts.push(data);return Response.json({ok:true,channel:data.channel,ts:'1796650000.123456'});
};
async function call(route,data,status=200,session=cookie){const r=await worker.fetch(new Request('https://synthetic.test/api/'+route,{method:data?'POST':'GET',headers:{Cookie:session,Origin:'https://synthetic.test','Content-Type':'application/json'},body:data?JSON.stringify(data):undefined}),env);assert.equal(r.status,status,(await r.clone().text()).slice(0,300));if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];return r.json()}
try{
 await call('identify',{designation:'MISSION-CONTROL',code:env.DCO_INITIAL_ACCESS_CODE});const owner=cookie;
 const {operation:op}=await call('core/practice/open',{});const playerCookie=cookie;
 let state=await call('core/state?op='+op);const player=state.practice.primary,roles=state.practice.identities,controller=roles.find(x=>x.role==='control').id,judge=roles.find(x=>x.role==='adjudicator').id;
 const command=(action,data={})=>call('core/command?op='+op,{action,commandId:crypto.randomUUID(),...data});
 const slack=(action,data={},status=200)=>call('core/slack?op='+op,{action,...data},status);
 await slack('connect',{},403);await command('enrol',{consent:true});await command('preference',{ranking:['RECON']});await command('prepareTestRoster');
 await call('core/practice/switch?op='+op,{actor:judge});await slack('connect',{},403);
 await call('core/practice/switch?op='+op,{actor:controller});
 const controlCookie=cookie;
 const disabled=await call('core/slack?op='+op);assert.equal(disabled.enabled,false);assert.ok(!JSON.stringify(disabled).includes(env.DCO_SLACK_BOT_TOKEN));
 mode='wrong-team';await slack('connect',{},409);mode='';await slack('connect');
 await slack('settings',{enabled:false,quietStart:0},400);
 await slack('verify',{actor:player,slackUser:'U1111111111'},403);
 mode='deleted';await slack('verify',{actor:player,slackUser:env.DCO_SLACK_TEST_RECIPIENT},409);mode='';
 const verified=await slack('verify',{actor:player,slackUser:env.DCO_SLACK_TEST_RECIPIENT});assert.equal(verified.verified.name,'Synthetic Recipient');
 await slack('link',{actor:player,slackUser:env.DCO_SLACK_TEST_RECIPIENT},409);
 const link={actor:player,slackUser:env.DCO_SLACK_TEST_RECIPIENT,confirmedUser:verified.verified.id,confirmedName:verified.verified.name,enabled:true};await slack('link',link);
 await slack('link',{...link,actor:roles.find(x=>x.role==='operative'&&x.id!==player).id},409);
 await slack('settings',{enabled:true,workingOnly:true,reminderMinutes:30});
 await command('importRelease',{confirm:'IMPORT v3.2'});await command('approveRelease',{confirm:'APPROVE v3.2'});await command('validate');await command('authorise');
 assert.ok(sql.prepare('SELECT count(*) AS n FROM dco_slack_outbox WHERE op=?').get(op).n>=1,'committed activation queues one mapped recipient');
 assert.ok(sql.prepare('SELECT * FROM dco_slack_outbox WHERE op=?').all(op).every(x=>x.actor===player&&x.slack_user===env.DCO_SLACK_TEST_RECIPIENT));
 let row=sql.prepare('SELECT * FROM core_operations WHERE id=?').get(op),s=JSON.parse(row.state),at=s.starts+60000;
 const stale={...row,version:row.version-1};const clone=structuredClone(s);clone.notices.push({id:crypto.randomUUID(),reference:'CORE-05',to:player,subject:'SECRET',body:'PRIVATE OBJECTIVE',at,ref:'nonexistent'});
 const before=sql.prepare('SELECT count(*) AS n FROM dco_slack_outbox').get().n;
 assert.equal(await coreStore(DB,stale,clone,{actor:controller,at,events:[]}),false);assert.equal(sql.prepare('SELECT count(*) AS n FROM dco_slack_outbox').get().n,before,'losing commit cannot queue');
 sql.prepare("UPDATE dco_slack_outbox SET state='cancelled'").run();
 const testCommand=crypto.randomUUID();await slack('test',{actor:player,commandId:testCommand});await slack('test',{actor:player,commandId:testCommand});
 const test=sql.prepare("SELECT * FROM dco_slack_outbox WHERE stage='test'").get();assert.equal(sql.prepare("SELECT count(*) AS n FROM dco_slack_outbox WHERE stage='test'").get().n,1);
 await Promise.all([dcoSlackDrain(env,Date.now()),dcoSlackDrain(env,Date.now())]);assert.equal(posts.length,1,'concurrent processors send once');
 assert.equal(sql.prepare('SELECT state FROM dco_slack_outbox WHERE id=?').get(test.id).state,'sent');assert.ok(posts[0].text.includes('isolated notification test'));assert.ok(!JSON.stringify(posts).includes('PRIVATE OBJECTIVE'));assert.equal(posts[0].unfurl_links,false);
 // Reuse this synthetic queue fixture to exercise delivery failures without contacting Slack.
 const reset=(kind='test',stage='test',notice=null)=>{sql.prepare('DELETE FROM dco_slack_rate_limits').run();sql.prepare("UPDATE dco_slack_outbox SET state='pending',attempts=0,due=0,lease=NULL,locked_until=NULL,kind=?,stage=?,notice=?,last_error=NULL WHERE id=?").run(kind,stage,notice,test.id)};
 reset();mode='rate';await dcoSlackDrain(env,at);let job=sql.prepare('SELECT * FROM dco_slack_outbox WHERE id=?').get(test.id);assert.equal(job.state,'retry');assert.equal(job.due,at+75000);assert.equal(posts.length,1);
 mode='';await dcoSlackDrain(env,at+74000);assert.equal(posts.length,1);await dcoSlackDrain(env,at+75001);assert.equal(posts.length,2);
 reset();mode='transport';await dcoSlackDrain(env,at);job=sql.prepare('SELECT * FROM dco_slack_outbox WHERE id=?').get(test.id);assert.equal(job.state,'uncertain');const count=posts.length;mode='';await dcoSlackDrain(env,at+100000);assert.equal(posts.length,count,'ambiguous send is not retried automatically');
 await slack('retry',{id:test.id},400);await slack('retry',{id:test.id,confirm:true});sql.prepare('DELETE FROM dco_slack_rate_limits').run();await dcoSlackDrain(env,Date.now());assert.equal(posts.length,count+1);
 reset();mode='open-transport';await dcoSlackDrain(env,at);assert.equal(sql.prepare('SELECT state FROM dco_slack_outbox WHERE id=?').get(test.id).state,'retry');mode='';
 reset();mode='revoked';await dcoSlackDrain(env,at);assert.equal(sql.prepare('SELECT state FROM dco_slack_outbox WHERE id=?').get(test.id).state,'failed');mode='';
 reset();sql.prepare("UPDATE dco_slack_outbox SET state='inflight',locked_until=? WHERE id=?").run(at-1,test.id);await dcoSlackDrain(env,at);assert.equal(sql.prepare('SELECT state FROM dco_slack_outbox WHERE id=?').get(test.id).state,'uncertain');
 reset();await slack('unlink',{actor:player});assert.equal(sql.prepare('SELECT state FROM dco_slack_outbox WHERE id=?').get(test.id).state,'cancelled');await slack('link',link);sql.prepare('UPDATE dco_slack_outbox SET mapping_version=(SELECT version FROM dco_slack_links WHERE op=? AND actor=?) WHERE id=?').run(op,player,test.id);
 // Genuine recipient-scoped witness action, cancelled after resolution; no mission text leaves server.
 row=sql.prepare('SELECT * FROM core_operations WHERE id=?').get(op);s=JSON.parse(row.state);
 const claimId=crypto.randomUUID(),noticeId=crypto.randomUUID();s.claims[claimId]={id:claimId,status:'pending',answers:{},witnesses:[player]};
 s.notices.push({id:noticeId,to:player,reference:'CORE-05',ref:claimId,at,read:null,subject:'SECRET MISSION',body:'SECRET OBJECTIVE'});
 sql.prepare('UPDATE core_operations SET state=? WHERE id=?').run(JSON.stringify(s),op);
 reset('confirmation','initial',noticeId);await dcoSlackDrain(env,at);assert.equal(sql.prepare('SELECT state FROM dco_slack_outbox WHERE id=?').get(test.id).state,'sent');
 const last=posts.at(-1);assert.ok(last.text.includes('confirmation'));assert.ok(!last.text.includes('SECRET'));assert.ok(last.text.includes('notice='+noticeId));
 assert.equal(sql.prepare("SELECT count(*) AS n FROM dco_slack_outbox WHERE stage='reminder'").get().n,1);
 s.claims[claimId].answers[player]='confirm';sql.prepare('UPDATE core_operations SET state=? WHERE id=?').run(JSON.stringify(s),op);await dcoSlackDrain(env,at+31*60000);
 assert.equal(sql.prepare("SELECT state FROM dco_slack_outbox WHERE stage='reminder'").get().state,'cancelled');
 const calendar={...s,calendar:{opens:8,closes:17,weekdays:[1,2,3,4,5]}};
 assert.equal(new Date(dcoSlackTime(calendar,{workingOnly:true,quietStart:null,quietEnd:null},Date.parse('2026-12-11T16:00Z'))).toISOString(),'2026-12-14T06:00:00.000Z');
 assert.equal(new Date(dcoSlackTime(calendar,{workingOnly:true,quietStart:8,quietEnd:10},Date.parse('2026-12-07T06:00Z'))).toISOString(),'2026-12-07T08:00:00.000Z');
 assert.equal(dcoSlackKind({reference:'CORE-29'}),null,'RECON clue remains terminal-only');
 assert.equal(dcoSlackKind({reference:'MANUAL',ackRequired:true}),'authored');
 assert.equal(dcoSlackRelevant({...s,phase:'active'}, {to:player,reference:'CORE-44'},'result',at),false);
 assert.equal(dcoSlackRelevant({...s,phase:'debrief',finished:at}, {to:player,reference:'CORE-44'},'result',at),true);
 reset();await slack('settings',{enabled:false});assert.equal(sql.prepare('SELECT state FROM dco_slack_outbox WHERE id=?').get(test.id).state,'cancelled');
 await call('core/practice/switch?op='+op,{actor:player});await call('core/slack?op='+op,undefined,403);await call('core/practice/switch?op='+op,{actor:controller});
 const publicJS=await worker.fetch(new Request('https://synthetic.test/terminal.js'),env);assert.ok(!(await publicJS.text()).includes(env.DCO_SLACK_BOT_TOKEN));
 const status=await call('core/slack?op='+op);assert.ok(!JSON.stringify(status).includes(env.DCO_SLACK_BOT_TOKEN));
 console.log('Passed: optional disabled adapter; bot/workspace/person verification; duplicate mapping and role denial; committed-event outbox and failed-CAS exclusion; concurrent leases; private generic payload and authenticated deep link; idempotent test commands; 429 Retry-After; transport/revocation handling; uncertain-send/manual recovery; expired lease; mapping/disable cancellation; one reminder and resolved-action cancellation; SAST/weekend/quiet preferences; secret exclusion. Slack API mocked; no live messages sent.');
}finally{globalThis.fetch=realFetch;sql.close()}
