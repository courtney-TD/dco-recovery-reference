import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const files=['security','core-calendar','core-catalogue','core-release','core-transmissions','core-media','core-game','core-tactics','core-resupply','core-commands','core-practice'];
const source=(await Promise.all(files.map(n=>readFile(new URL('../worker/'+n+'.js',import.meta.url),'utf8')))).join('\n');
const api=new Function(source+`
const coreId=v=>typeof v==='string'&&/^[a-zA-Z0-9-]{8,65}$/.test(v)?v:'';
function int(v,min,max,label){const n=Number(v);requireValue(Number.isInteger(n)&&n>=min&&n<=max,label);return n}
function choose(v,all,label){requireValue(all.includes(v),label);return v}
return {coreNew,coreStart,corePracticeCatalogue,coreMemberRecord,coreTransmissionSync,coreStory,coreStoryDue,coreAdvance,coreNextDue,
coreAdminCommand,corePlayerCommand,coreFreeze,coreFinish,coreAssess,coreCreateClaim,coreAnswerClaim,coreTxCommand,coreTxSetup,
coreTxDashboard,coreSHA256,coreWorking,coreAddWorking,coreCurrent,coreAllocate,coreReserve,CORE_MIX,coreReviewCSV,CORE_COLUMNS,CORE_RELEASE,CORE_MEDIA_MANIFEST,coreNativeBindings};`)();
const {coreNew,coreStart,corePracticeCatalogue,coreMemberRecord,coreTransmissionSync:sync,coreStory,coreStoryDue,
  coreAdvance,coreNextDue,coreAdminCommand,corePlayerCommand,coreFreeze,coreFinish,coreAssess,coreCreateClaim,coreAnswerClaim,coreTxCommand,
  coreTxSetup,coreTxDashboard,coreSHA256,coreWorking,coreAddWorking,coreCurrent,coreAllocate,coreReserve,CORE_MIX,CORE_RELEASE,CORE_MEDIA_MANIFEST,coreNativeBindings}=api;
const start=Date.parse('2026-12-07T07:00Z'),end=Date.parse('2026-12-11T15:00Z');
const admin={id:'controller',role:'admin'};
const ctx=(at,actor='controller')=>({at,actor,events:[]});
function fixture(){
 const s=coreNew('synthetic-operation','controller','SYNTHETIC transmission test',{starts:start,ends:end,resupplyAt:start+86400000,opens:9,closes:17});
 s.catalogue=corePracticeCatalogue(start);s.phase='enrolment';
 for(let n=1;n<=5;n++){const a=coreMemberRecord('player-'+n,'SYNTHETIC-'+n);a.state='enrolled';s.members[a.id]=a}
 const c=ctx(start);sync(s,c);coreStart(s,start,c);sync(s,c);return s;
}
const notes=(s,id,to='player-1')=>s.notices.filter(n=>n.to===to&&(n.reference===id||n.resultReference===id));
assert.equal(CORE_RELEASE.entries.length,99);assert.equal(new Set(CORE_RELEASE.entries.map(e=>e.id)).size,99);
assert.equal(Object.keys(coreNativeBindings).length,46);
assert.ok(CORE_RELEASE.entries.every(e=>e.delivery_enabled===false));
assert.equal(CORE_MEDIA_MANIFEST.recordings.filter(m=>m.role==='primary').length,15);
assert.deepEqual(CORE_RELEASE.canon,{present_year:1993,historic_incident:'November 1963'});
const s=fixture();
for(const id of ['CORE-02','CORE-03','CORE-04','A02','CORE-36'])assert.equal(notes(s,id).length,1,id);
assert.equal(notes(s,'CORE-02')[0].enrichment.id,'A01');
assert.equal(notes(s,'CORE-36')[0].enrichment.id,'A04');
assert.equal(notes(s,'CORE-34').length,0);
const supply=ctx(start+1000,'player-1');
corePlayerCommand(s,'player-1',{action:'resupply',optIn:true},supply.at,supply);sync(s,supply);
assert.equal(notes(s,'CORE-34').length,0,'No fabricated challenge');
s.resupply.qualification={prompt:'SYNTHETIC test code ORBIT',solution:'orbit'};
sync(s,supply);assert.equal(notes(s,'CORE-34')[0].enrichment.id,'A03');
for(const e of coreStory){
 const at=coreStoryDue(s,e),c=ctx(at);coreAdvance(s,at,c,'external');sync(s,c);sync(s,c);
 assert.equal(notes(s,e.id).length,1,e.id);
 assert.ok(notes(s,e.id)[0].body.length>100);
}
const count=s.notices.length;sync(s,ctx(end-1000));assert.equal(s.notices.length,count);
assert.ok(coreTxDashboard(s,end-1000).timeline.every(x=>x.status==='delivered'));
console.log('Passed: frozen 99-entry register, 46 native bindings, all seven working-time milestones, A01/A03/A04 guards and idempotent receipts.');

const delayed=fixture(),late=coreStoryDue(delayed,coreStory.find(e=>e.id==='009B'));
sync(delayed,ctx(late));assert.equal(coreStory.filter(e=>notes(delayed,e.id).length).length,1);
assert.equal(notes(delayed,'009B').length,1);
assert.equal(Object.values(delayed.transmissions.decisions).filter(d=>d.to==='player-1'&&d.status==='skipped').length,5);
const paused=fixture(),first=coreStoryDue(paused,coreStory[0]);
coreAdminCommand(paused,admin,{action:'pause'},start+3600000,ctx(start+3600000));
sync(paused,ctx(first));assert.equal(notes(paused,'004').length,0);
const resumeAt=Date.parse('2026-12-08T07:00Z');
coreAdminCommand(paused,admin,{action:'resume'},resumeAt,ctx(resumeAt));
const revised=coreStoryDue(paused,coreStory[0]);assert.ok(revised>first);
sync(paused,ctx(revised));assert.equal(notes(paused,'004').length,1);
const deliveredId=notes(paused,'004')[0].id;
coreAdminCommand(paused,admin,{action:'extend',ends:paused.ends+86400000,reason:'SYNTHETIC extension'},revised+1000,ctx(revised+1000));
sync(paused,ctx(revised+1000));assert.equal(notes(paused,'004')[0].id,deliveredId);
assert.ok(coreStoryDue(paused,coreStory[1])>coreStoryDue(fixture(),coreStory[1]));
assert.equal(coreWorking(s.calendar,Date.parse('2026-12-11T14:00Z'),Date.parse('2026-12-14T08:00Z')),2*3600000);
const weekend=fixture();weekend.ends+=4*86400000;coreAdvance(weekend,Date.parse('2026-12-12T12:00Z'),ctx(Date.parse('2026-12-12T12:00Z')),'external');sync(weekend,ctx(Date.parse('2026-12-12T12:00Z')));assert.equal(notes(weekend,'004').length,0);
assert.ok(coreNextDue(weekend)>Date.parse('2026-12-12T12:00Z'));
console.log('Passed: missed-run recovery without burst, pause/resumption, extension preserves history, weekend scheduling and SAST working hours.');

function award(s,actor,actual){
 for(const slot of Object.values(s.slots).filter(x=>x.owner===actor).slice(0,3)){
  const c=ctx(actual+1000,actor),m=s.catalogue.find(m=>m.id===coreCurrent(slot).mission),witnesses=Object.keys(s.members).filter(id=>id!==actor).slice(0,m.target_count);
  coreCreateClaim(s,actor,{slot:slot.id,revision:m.id,actual,witnesses},c.at,c);
  const claim=Object.values(s.claims).at(-1);for(const id of witnesses)coreAnswerClaim(s,id,{id:claim.id,answer:'confirm'},c.at,c);
  coreAssess(s,c.at,c);sync(s,c);
 }
}
for(const [outcome,winners,scheduled] of [['012',1,false],['A07',2,false],['016',0,true],['A08',0,false]]){
 const t=fixture();
 if(winners){award(t,'player-1',start+10000);if(winners===2)award(t,'player-2',start+10000)}
 else coreFreeze(t,scheduled?end:start+20000,scheduled?'scheduled conclusion':'manual conclusion',ctx(start+20000));
 sync(t,ctx(t.freeze.at));assert.equal(notes(t,'CORE-42')[0].enrichment.id,'A06');
 assert.equal(t.notices.filter(n=>['012','A07','016','A08'].includes(n.resultReference??n.reference)).length,0,'No provisional ending');
 const c=ctx(t.freeze.limit);coreFinish(t,c.at,c);sync(t,c);sync(t,c);
 assert.equal(t.winners.length,winners);assert.equal(notes(t,outcome).length,1,outcome);
 assert.equal(notes(t,'027').length,1);assert.ok(notes(t,'027')[0].at>notes(t,outcome)[0].at);
 const endings=t.notices.filter(n=>n.to==='player-1'&&['012','A07','016','A08'].includes(n.resultReference??n.reference));assert.equal(endings.length,1);
 assert.ok(coreTxDashboard(t,c.at).timeline.every(x=>x.status==='skipped'));
}
const disputed=fixture(),slot=Object.values(disputed.slots)[0],actor=slot.owner,m=disputed.catalogue.find(m=>m.id===coreCurrent(slot).mission),w=Object.keys(disputed.members).filter(id=>id!==actor).slice(0,m.target_count);
coreCreateClaim(disputed,actor,{slot:slot.id,revision:m.id,actual:start+1000,witnesses:w},start+2000,ctx(start+2000));
coreFreeze(disputed,end,'scheduled conclusion',ctx(end));coreFinish(disputed,disputed.freeze.limit,ctx(disputed.freeze.limit));sync(disputed,ctx(disputed.freeze.limit));
assert.equal(disputed.phase,'verification');assert.equal(disputed.freeze.awaitingReview,true);assert.equal(notes(disputed,'016').length,0);
assert.equal(coreNextDue(disputed),null);
const claim=Object.values(disputed.claims)[0];coreAdminCommand(disputed,admin,{action:'decideClaim',id:claim.id,decision:'reject',reason:'SYNTHETIC independent decision'},disputed.freeze.limit+1000,ctx(disputed.freeze.limit+1000));
coreAssess(disputed,disputed.freeze.limit+1000,ctx(disputed.freeze.limit+1000));sync(disputed,ctx(disputed.freeze.limit+1000));assert.equal(disputed.phase,'debrief');
console.log('Passed: four exclusive final outcomes, A06, revelation ordering, suppression after closure and unresolved-case adjudication gate.');

const manual=fixture(),c=ctx(start+1000);
coreTxCommand(manual,admin,{action:'saveCorrespondence',title:'SYNTHETIC private note',body:'SYNTHETIC receipt test',people:['player-1'],ack:true},c.at,c);
const template=manual.transmissions.templates[0];
coreTxCommand(manual,admin,{action:'sendCorrespondence',id:template.id,confirm:'ISSUE'},c.at,c);sync(manual,c);
assert.throws(()=>coreTxCommand(manual,admin,{action:'sendCorrespondence',id:template.id,confirm:'ISSUE'},c.at,c));
const n=manual.notices.find(n=>n.subject===template.title);
assert.throws(()=>corePlayerCommand(manual,'player-2',{action:'read',id:n.id},c.at,c),/unavailable/);
corePlayerCommand(manual,'player-1',{action:'read',id:n.id},c.at,c);assert.equal(n.acknowledged,null);
corePlayerCommand(manual,'player-1',{action:'ack',id:n.id},c.at+1,c);assert.equal(n.acknowledged,c.at+1);
coreTxCommand(manual,admin,{action:'saveCorrespondence',title:'SYNTHETIC timed note',body:'Timed',people:['player-2'],at:start+5000},c.at,c);
const timed=manual.transmissions.templates.at(-1);coreTxCommand(manual,admin,{action:'scheduleCorrespondence',id:timed.id},c.at,c);
sync(manual,ctx(start+5000));sync(manual,ctx(start+5000));assert.equal(manual.notices.filter(n=>n.subject===timed.title).length,1);
coreTxCommand(manual,admin,{action:'saveCorrespondence',title:'SYNTHETIC event note',body:'Triggered',people:['player-2'],trigger:'resupply.closed'},c.at,c);
const triggered=manual.transmissions.templates.at(-1);coreTxCommand(manual,admin,{action:'scheduleCorrespondence',id:triggered.id},c.at,c);
sync(manual,ctx(start+5001));assert.equal(triggered.status,'scheduled');
const trigger=ctx(start+5002);trigger.events.push({type:'resupply.closed',detail:{}});sync(manual,trigger);assert.equal(triggered.status,'delivered');
console.log('Passed: manual delivery confirmation, private group recipients, scheduled and native event templates, duplicate protection, immutable issued drafts and independent read/acknowledgement.');

for(const size of [0,1,55,56,63,64,65,1000,8*1024*1024+173]){
 const input=new Uint8Array(size).map((_,i)=>i%251),hash=coreSHA256();for(let i=0;i<size;i+=173)hash.update(input.slice(i,i+173));
 assert.equal(hash.finish(),createHash('sha256').update(input).digest('hex'),'streaming SHA-256 '+size);
}
for(let seed=0;seed<180;seed++){
 const t=fixture();t.seed='SYNTHETIC-STRESS-'+seed;
 for(const [index,m] of t.catalogue.entries()){const channel=index%24<3?'Voice':index%24===3?'Camera':index%24===4?'Flexible':'Chat';m.channel=channel;m.camera_required=channel==='Camera';m.medium=channel==='Voice'?'Synthetic call':channel==='Camera'?'Synthetic camera':'Synthetic chat'}
 for(const [index,a] of Object.values(t.members).entries()){a.exposed=[];a.voice=seed%4!==0&&(seed+index)%3===0;a.camera=a.voice&&seed%2===0}
 const allocation=coreAllocate(t),all=Object.values(allocation.hand).flat();assert.equal(new Set(all.map(m=>m.id)).size,30);
 for(const hand of Object.values(allocation.hand))for(const [difficulty,count] of Object.entries(CORE_MIX))assert.equal(hand.filter(m=>m.difficulty===difficulty).length,count);
 t.slots={};coreStart(t,start,ctx(start));for(const slot of Object.values(t.slots))assert.ok(coreReserve(t,slot).length);
}
console.log('Passed: incremental SHA-256 boundary and multipart sizes; 180 allocation seeds with mixed/text-only preferences, 30 unique assignments, exact difficulty mix and compatible replacements.');
