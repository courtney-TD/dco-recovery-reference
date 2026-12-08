import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes} from 'node:crypto';
import worker from '../dist/server/index.js';
const sql=new DatabaseSync(':memory:');
for(const {tag} of JSON.parse(await readFile(new URL('../drizzle/meta/_journal.json',import.meta.url),'utf8')).entries)sql.exec(await readFile(new URL('../drizzle/'+tag+'.sql',import.meta.url),'utf8'));
const DB={prepare(q){return {bind(...args){return {first:async()=>sql.prepare(q).get(...args),all:async()=>({results:sql.prepare(q).all(...args)}),run:async()=>({meta:sql.prepare(q).run(...args)}),execute:()=>({meta:sql.prepare(q).run(...args)})}}}},async batch(ss){sql.exec('BEGIN');try{const r=ss.map(s=>s.execute());sql.exec('COMMIT');return r}catch(e){sql.exec('ROLLBACK');throw e}}};
const env={DB,DCO_INITIAL_ACCESS_CODE:randomBytes(24).toString('hex')};let cookie='';
async function call(route,data){const r=await worker.fetch(new Request('https://interface.test/api/'+route,{method:data?'POST':'GET',headers:{Cookie:cookie,'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined}),env);assert.equal(r.status,200,await r.clone().text());if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];return r.json()}
await call('identify',{designation:'MISSION-CONTROL',code:env.DCO_INITIAL_ACCESS_CODE});const {operation:op}=await call('core/practice/open',{});
const state=()=>call('core/state?op='+op),command=(action,data={})=>call('core/command?op='+op,{action,commandId:crypto.randomUUID(),...data});
let prep=await state();await command('enrol',{consent:true});const enrolled=await state();await command('preference',{ranking:['RECON']});await command('prepareTestRoster');
const roles=prep.practice.identities;const switchRole=role=>call('core/practice/switch?op='+op,{actor:roles.find(x=>x.role===role).id});
await switchRole('control');await command('importRelease',{confirm:'IMPORT v3.2'});await command('approveRelease',{confirm:'APPROVE v3.2'});await command('validate');await command('authorise');const control=await state();
await switchRole('operative');const operative=await state();const directory=await call('core/operations');await switchRole('adjudicator');const judge=await state();await switchRole('control');await command('advanceTestClock',{checkpoint:'close'});await switchRole('operative');const verification=await state();await switchRole('control');await command('advanceTestClock',{checkpoint:'verification'});await switchRole('operative');const debrief=await state();
const base=(await readFile(new URL('../worker/terminal.js',import.meta.url),'utf8')).split('async function api(')[0];
const modules=await Promise.all(['terminal-interface','terminal-archive','terminal-audio','terminal-video','terminal-transmissions','terminal-core','terminal-core-transmissions','terminal-protocol-actions','terminal-practice','terminal-slack'].map(x=>readFile(new URL('../worker/'+x+'.js',import.meta.url),'utf8')));
const root={querySelectorAll:()=>[],querySelector:()=>null};const document={querySelector:()=>root,querySelectorAll:()=>[],addEventListener(){},hidden:false};
const api=new Function('document','window','location','setInterval',base+'\nconst preference=()=>null;const api=async route=>route==="core/operations"?cv.directory:cv.data;const dialog=(title,body)=>({title,body});\n'+modules.join('\n')+`
return {set(s,d){cv.data=s;cv.directory=d;cv.op=s.id},cv,protocolReference:cvProtocolReference,actions:cvDashboardActions,route:cvResolveRoute,collection:cvCollectionEntries,rank:cvRanks,count:cvTransmissionCount,protocol:cvProtocolDialog,read:cvReadVisible,async navigate(value){const render=cvRender;cvRender=()=>{};try{await cvAct({dataset:{core:'page',value},closest:()=>null});await cvRefresh(false)}finally{cvRender=render}},render:{command:cvCommand,missions:cvMissions,protocols:cvProtocols,inbox:cvTransmissions,personnel:cvPersonnel,preferences:cvPreferences,overview:cvControl,configuration:cvConfiguration,roster:cvRoster,catalogue:cvCatalogue,adjudication:cvReview,system:cvHealth,transmissions:cvTransmissionControl,archive:cvArchive,unifiedArchive:cvUnifiedArchive,classifiedArchive:cvClassifiedArchive,guide:cvGuide,practice:cvPracticeGuide}};`)(document,{addEventListener(){}},{pathname:'/',search:''},()=>{});
let count=0;
for(const [model,names] of [[operative,['command','inbox','personnel','preferences','archive','unifiedArchive','guide','practice']],[control,['overview','configuration','roster','catalogue','system','transmissions','classifiedArchive']],[judge,['adjudication']]]){
 api.set(model,directory);
 for(const name of names){const html=api.render[name](model,directory);assert.equal((html.match(/<h1(?:\s|>)/g)??[]).length,1,name+' heading');assert.ok(!html.includes('undefined'),name+' undefined');count++}
}
api.set(control,directory);for(const tab of ['Register','Sequences','Media','Delivery log','Compose']){api.cv.transmissionTab=tab;assert.ok(api.render.transmissions(control).includes('<h1'),tab);count++}
api.set(operative,directory);for(const filter of ['Messages','Waiting and history']){api.cv.filter=filter;assert.ok(api.render.inbox(operative).includes('Transmissions'));count++}
console.log('Passed: '+count+' actual-projection render contracts across operative, controller, adjudicator, transmission sections and inbox filters.');

for(const model of [prep,enrolled,operative,verification,debrief]){
 api.set(model,directory);const html=api.render.command(model);
 if(['enrolment','validated','scheduled','draft'].includes(model.phase)){assert.match(html,/Starting protocol preferences/);assert.ok(!html.includes('v3-mission-grid'),'no allocated missions during preparation');}
 else if(['active','paused','verification'].includes(model.phase)){assert.match(html,/Confirmed missions/);assert.match(html,/Your missions/);assert.match(html,/Issued protocols/);}
 else assert.match(html,/Verified result/);
 assert.equal((html.match(/<h1(?:\s|>)/g)??[]).length,1);
 assert.ok(!html.includes('A concise overview'));
 assert.ok(!html.includes('undefined'));
 assert.ok(!html.includes('dashboard-overview'));assert.ok(!html.includes('snapshot-row'));assert.ok(!html.includes('mission-segments'));
}
assert.ok(api.actions(prep).some(x=>x.action==='dashboardJoin'));
assert.ok(api.actions(enrolled).some(x=>x.action==='dashboardPreferences'));
assert.ok(api.actions(verification).some(x=>x.title==='Final check-in'));
assert.ok(api.actions(verification).some(x=>x.title==='Eligible mission reports'));

assert.ok(api.actions(debrief).some(x=>x.value==='Past operations|'));

const quiet=structuredClone(operative);quiet.resupply.signUp=false;quiet.notices.forEach(n=>{n.acknowledged=true});quiet.correspondence.forEach(n=>{n.acknowledged=true});
assert.equal(api.actions(quiet).length,0);assert.ok(api.render.command(quiet).includes('You’re up to date.'));
const urgent=structuredClone(quiet);urgent.interventions=[{id:'urgent-intervention',canRespond:true,incoming:true,status:'pending',person:'BIRCH',deadline:urgent.serverTime+60000}];urgent.claims=[{id:'confirmation',respond:true,actor:'CEDAR'}];
assert.equal(api.actions(urgent)[0].value,'Transmissions|urgent-intervention');
for(const model of [operative,control,judge]){
 api.set(model,directory);await api.navigate('Operation directory');assert.equal(api.cv.op,model.id);assert.equal(api.cv.data,model);assert.equal(api.cv.page,'Operation directory');
 await api.navigate(model.mode==='operative'?'Command Centre':model.mode==='control'?'Mission Control':'Review queue');assert.equal(api.cv.data,model);
}
const readModel=structuredClone(operative);const unread=readModel.notices.find(n=>!n.read&&n.type!=='action');assert.ok(unread);api.set(readModel,directory);api.cv.page='Transmissions';api.cv.selectedTransmission=unread.id;await api.read();assert.ok(unread.read);
const redeploy=structuredClone(operative);redeploy.holdings=[['REDEPLOY','held']];redeploy.slots.forEach(m=>{m.redeploy=true});api.set(redeploy,directory);const chosen=redeploy.slots[1];const modal=api.protocol(redeploy,'REDEPLOY',chosen.id);
assert.ok(modal.body.includes('name="slot" value="'+chosen.id+'"'));assert.ok(!modal.body.includes('Choose the mission to replace'));
console.log('Passed: lifecycle-specific workspaces, urgency, quiet dashboard, operation directory, read receipt and REDEPLOY context.');
api.set(operative,directory);
assert.equal(api.route('Missions','mission-section',operative).page,'Command Centre');
assert.equal(api.route('Protocols','asset-RECON',operative).page,'Command Centre');
assert.equal(api.route('Personnel','loadout-preferences',enrolled).page,'Preferences');
assert.match(api.rank(['RECON']),/v3-rank-number">1</);
assert.match(api.rank(['RECON']),/Get one partial clue/);
const fixture=structuredClone(quiet);
fixture.claims=[{id:'confirmation',actor:'CEDAR',own:false,objective:'Ask for a code name',condition:'Witness supplies a word',actual:fixture.serverTime,status:'pending',respond:true,waiting:[]}];
fixture.requests=[];
fixture.interventions=[{id:'urgent',incoming:true,person:'BIRCH',status:'pending',deadline:fixture.serverTime+60000,canRespond:true,accept:true,counter:false,divert:[]}];
fixture.intel=[{id:'private-clue',type:'RECON clue',blurb:'Synthetic recipient-only clue',at:fixture.serverTime,reference:'CORE-29'}];
fixture.notices=[{id:'notice',subject:'Routine correspondence',at:fixture.serverTime,body:'Routine message',read:null,type:'message',ackRequired:false}];
fixture.correspondence=[];
fixture.classifiedArchive={enabled:true,records:[{id:'REC-1',title:'Authorised document',reference:'FIXTURE/1',department:'Test',classification:'SECRET',date:'1993',read:false,pages:[{number:1,ready:true,kind:'document'},{number:2,ready:true,kind:'exhibit'}],clues:[]}]};
api.set(fixture,directory);api.cv.filter='Messages';api.cv.selectedTransmission='confirmation';
const inbox=api.render.inbox(fixture);
assert.ok(inbox.indexOf('data-value="urgent"')<inbox.indexOf('data-value="confirmation"'));
assert.ok(inbox.indexOf('data-value="confirmation"')<inbox.indexOf('data-value="notice"'));
assert.match(inbox,/Witness supplies a word/);assert.match(inbox,/Confirm interaction/);
assert.ok(!inbox.includes('data-value="Action required"'));assert.ok(!inbox.includes('data-value="Intelligence"'));
assert.equal(api.count(fixture),3);
assert.equal(api.route('Transmissions','private-clue',fixture).page,'Archive');
assert.equal(api.route('Transmissions','private-clue',fixture).focus,'intel:private-clue');
const collection=api.collection(fixture);
assert.deepEqual(collection.map(x=>x.type),['Document','Exhibit','Intelligence']);
const archive=api.render.unifiedArchive(fixture);
assert.ok(archive.includes('data-value="intel:private-clue"'));
assert.match(archive,/<article class="v3-archive-reader" id="v3-archive-reader"/,'collection has a persistent reader');
assert.match(archive,/data-core="archivePin"/,'reader has a contextual bookmark');
assert.match(archive,/<\/article><\/div>$/,'collection workspace closes after its reader');
fixture.holdings=[['RECON','held']];fixture.targets={RECON:[{id:fixture.people[0].id,codename:fixture.people[0].codename}]};fixture.canPlay=true;
assert.match(api.render.personnel(fixture),/data-core="targetProtocol"/);
const targeted=api.protocol(fixture,'RECON',null,fixture.people[0].id);assert.match(targeted.body,/name="target"/);assert.ok(!targeted.body.includes('Choose an operative'));
fixture.spentProtocols=['COUNTER'];assert.match(api.render.command(fixture),/Spent · COUNTER/);
assert.ok(!api.render.unifiedArchive(fixture).includes('Synthetic recipient-only clue'),'clue body requires inspection');
const other={...fixture,identity:'BIRCH',intel:[],classifiedArchive:{enabled:true,records:[]}};
api.set(other,directory);assert.equal(api.collection(other).length,0);assert.ok(!api.render.unifiedArchive(other).includes('REC-1'),'recipient isolation');
console.log('Passed: unified inbox, deadline priority, witness success condition, distinct navigation, ranked capabilities, archive collection and recipient-scoped display.');

// Setup forms must not compete with the task list in the resting page.
const setupControl={...control,phase:'enrolment',practice:false,catalogueRelease:{...control.catalogueRelease,approved:false}};
api.set(setupControl,directory);
const resting=html=>html.replace(/<template\b[^>]*>[\s\S]*?<\/template>/g,'');
const catalogue=resting(api.render.catalogue(setupControl));
assert.ok(!catalogue.includes('name="confirm"'),'catalogue confirmation opens on demand');
assert.equal((catalogue.match(/>Mission catalogue<\/h[12]>/g)??[]).length,1,'one catalogue heading');
assert.match(catalogue,/class="primary"[^>]*>Approve catalogue/,'approval is the page primary action');
assert.match(catalogue,/data-collection-select="core-catalogue-list"/,'catalogue status filter');assert.match(catalogue,/v3-register/);
const settings=resting(api.render.configuration(setupControl));
assert.equal((settings.match(/class="admin-setting-row"/g)??[]).length,4);
assert.ok(!settings.includes('<form'),'settings show current values before opening editors');
api.cv.transmissionTab='Media';
const media=resting(api.render.transmissions(setupControl));
assert.ok(!media.includes('type="file"'),'upload picker opens only on demand');
assert.ok(!media.includes('<select'),'media has no resting action dropdown');
assert.ok(!media.includes('Recordings awaiting association'),'missing items are directly visible');
assert.match(media,/data-core="uploadMediaFor"/,'missing media has a contextual upload action');
api.cv.transmissionTab='Sequences';
const sequence=resting(api.render.transmissions(setupControl));
assert.ok(!sequence.includes('<form'),'sequence edits open on demand');
assert.ok(sequence.includes('Delivery schedule'));
assert.match(api.render.overview(control),/Readiness and service status/);
assert.match(api.render.overview(control),/Operation schedule/);
assert.match(api.render.overview(control),/v3-control-split/);
api.set(operative,directory);
const guide=api.render.guide(operative);assert.match(guide,/v3-reference-row/);assert.ok(!guide.includes('<details'),'guide uses the approved compact reference rows');assert.match(guide,/data-core="protocolReference"/);
const reference=api.protocolReference();assert.equal((reference.match(/class="v3-reference-symbol"/g)??[]).length,7);assert.ok(!reference.includes('<details'));assert.match(reference,/eight working hours/);
assert.match(api.render.command(operative),/data-core="protocolReference"/);
const prefs=resting(api.render.preferences(enrolled));assert.match(prefs,/v3-preference-row/);assert.ok(!prefs.includes('<form'),'preferences use contextual editors');
console.log('Passed: readiness dashboard, catalogue action priority, settings value/edit rows, contextual media upload and sequence form isolation.');
