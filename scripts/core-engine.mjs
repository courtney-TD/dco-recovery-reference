import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const files=['security','core-calendar','core-catalogue','core-game',...process.argv.slice(2)];
const source=(await Promise.all(files.map(f=>readFile(new URL('../worker/'+f+'.js',import.meta.url),'utf8')))).join('\n');
// The Worker uses shared file scope and a dependency-free build. Expose only the pure engine to these tests.
const api=new Function(source+`
const int = (value,min,max,label) => {
  const number=Number(value);
  requireValue(Number.isInteger(number)&&number>=min&&number<=max,label);
  return number;
};
const choose=(value,options,label)=>{requireValue(options.includes(value),label);return value};
return {coreNew,coreReviewCSV,coreAllocate,coreStart,coreCreateClaim,coreAnswerClaim,coreSuspect,coreAnswerSuspicion,
  coreAssess,coreFreeze,coreFinish,coreCutoff,coreWorking,coreAddWorking,coreCalendar,coreCurrent,coreScore,
  ...(typeof coreAsset==='function'?{coreAsset,coreExpire,coreResupply,coreRespond,coreTargetOptions,coreNextDue,coreAdvance}:{})};
`)();
const {coreNew,coreReviewCSV,coreAllocate,coreStart,coreCreateClaim,coreAnswerClaim,coreSuspect,coreAnswerSuspicion,
  coreAssess,coreFinish,coreCutoff,coreWorking,coreAddWorking,coreCalendar,coreCurrent,coreScore}=api;
const ts=Date.parse, start=ts('2026-12-07T06:00Z'), end=ts('2026-12-11T15:00Z');
const options={starts:start,ends:end,resupplyAt:start+25*3600000};
const ctx={events:[]};
const s=coreNew('test','qa','QA',options);
assert.equal(new Date(coreCutoff(s,16)).toISOString(),'2026-12-10T06:00:00.000Z');
assert.equal(new Date(coreCutoff(s,8)).toISOString(),'2026-12-10T14:00:00.000Z');
assert.equal(coreWorking(coreCalendar,ts('2026-12-11T14:00Z'),ts('2026-12-14T07:00Z')),7200000);
assert.equal(coreAddWorking(coreCalendar,ts('2026-12-11T14:00Z'),7200000),ts('2026-12-14T07:00Z'));
for(let i=1;i<=5;i++)s.members['a'+i]={id:'a'+i,codename:'QA-'+i,state:'enrolled',chat:true,voice:i<5,camera:i===1,exposed:[],ranking:[],autoCounter:true,incoming:0,cooldown:0};
const head='reference,revision,objective,success_condition,difficulty,channel,family,medium,target_count,camera_required,recon_clue,approval_status,legacy_reference,mission_type';
const csv=[head,...Object.entries({Accessible:16,Standard:20,Stretch:11}).flatMap(([difficulty,count])=>Array.from({length:count},(_,i)=>
  [difficulty.slice(0,3).toUpperCase()+'-'+i,'1','Synthetic '+difficulty+' '+i,'Return acknowledgement '+i,difficulty,'Chat','Family '+i%8,'Internal chat',i===0?2:1,'no','Clue '+difficulty+' '+i,'draft','','field'].join(',')))].join('\n');
assert.equal(coreReviewCSV(s,csv).added,47);
assert.equal(coreReviewCSV(s,csv).added,0);
assert.throws(()=>coreAllocate(s),/approved catalogue/);
for(const mission of s.catalogue)mission.approval_status='approved';
assert.deepEqual(coreAllocate(s).hand,coreAllocate(s).hand);
coreStart(s,start,ctx);
const slots=Object.values(s.slots);
assert.equal(slots.length,30);
assert.equal(new Set(slots.map(x=>coreCurrent(x).mission)).size,30);
assert.ok(Object.values(s.inventory).every(x=>Object.keys(x).length===2));
function submit(slot,actual,at){
  const revision=coreCurrent(slot).mission;
  const count=s.catalogue.find(m=>m.id===revision).target_count;
  coreCreateClaim(s,slot.owner,{slot:slot.id,revision,actual,witnesses:Object.keys(s.members).filter(x=>x!==slot.owner).slice(0,count)},at,ctx);
  return Object.values(s.claims).at(-1);
}
const first=slots.find(x=>x.owner==='a1');
const claim=submit(first,start+1000,start+1001);
assert.throws(()=>coreAnswerClaim(s,'a1',{id:claim.id,answer:'confirm'},start+1002,ctx),/unavailable/);
for(const actor of claim.witnesses)coreAnswerClaim(s,actor,{id:claim.id,answer:'confirm'},start+1003,ctx);
assert.equal(coreScore(s,'a1').length,1);
assert.throws(()=>submit(first,start+1000,start+1004),/already/);
const other=slots.find(x=>x.owner==='a2');
coreSuspect(s,'a3',{target:'a2',interaction:'Practice conversation'},start+2000,ctx);
const challenge=Object.values(s.suspicions).at(-1);
assert.throws(()=>coreSuspect(s,'a3',{target:'a2',interaction:'Practice conversation'},start+2000,ctx),/already/);
coreAnswerSuspicion(s,'a2',{id:challenge.id,answer:'caught',slot:other.id},start+2001,ctx);
assert.equal(other.catch.actual,start+2000);
assert.throws(()=>submit(other,start+2001,start+2002),/caught/);
for(const slot of slots.filter(x=>x.owner==='a1'&&x!==first).slice(0,2)){
  const claim=submit(slot,start+2001,start+2100);
  for(const actor of claim.witnesses)coreAnswerClaim(s,actor,{id:claim.id,answer:'confirm'},start+2200,ctx);
}
coreAssess(s,start+2200,ctx);
assert.equal(s.phase,'verification');
coreFinish(s,s.freeze.limit,ctx);
assert.deepEqual(s.winners,['a1']);
console.log('Foundation passed: working calendar, validated CSV, unique 30-slot allocation, witness permission, duplicate review, suspicion, scoring and freeze.');

if(api.coreAsset){
  const {coreAsset,coreExpire,coreResupply,coreRespond,coreTargetOptions,coreAdvance}=api;
  const t=coreNew('test2','qa','QA 2',options);
  t.catalogue=structuredClone(s.catalogue);
  for(const a of Object.values(s.members))t.members[a.id]={...a,exposed:[],incoming:0,cooldown:0};
  coreStart(t,start,ctx);
  const give=(id,type)=>{t.inventory[id]={...t.inventory[id],[type]:'held'}};
  const take=(id,type)=>{delete t.inventory[id][type]};
  const at=start+120_000;
  give('a1','REASSIGN');
  assert.throws(()=>coreAsset(t,'a1',{type:'REASSIGN',target:'a1'},at,ctx),/another enrolled/);
  assert.equal(t.inventory.a1.REASSIGN,'held');
  coreAsset(t,'a1',{type:'REASSIGN',target:'a2'},at,ctx);
  const item=Object.values(t.incidents)[0];
  const old=coreCurrent(t.slots[item.slot]).mission;
  give('a2','DIVERT');
  assert.ok(coreTargetOptions(t,'a2','DIVERT',at+1000,item).some(x=>x.id==='a1'&&!x.reason));
  coreRespond(t,'a2',{id:item.id,choice:'DIVERT',target:'a1'},at+1000,ctx);
  assert.equal(item.target,'a1');
  assert.notEqual(item.due,at+8*3600000);
  assert.equal(t.slots[Object.keys(t.slots).find(id=>t.slots[id].versions[0].mission===old)].versions.length,1);
  assert.throws(()=>coreRespond(t,'a1',{id:item.id,choice:'DIVERT',target:'a3'},at+2000,ctx),/already been redirected/);
  give('a1','COUNTER');
  coreExpire(t,item,item.due,ctx);
  assert.equal(item.status,'blocked');
  assert.equal(t.inventory.a1.COUNTER,'spent');
  give('a3','DECOY');give('a3','TRACE');give('a4','RECON');give('a5','RECON');
  coreAsset(t,'a3',{type:'DECOY'},at+1000,ctx);
  coreAsset(t,'a4',{type:'RECON',target:'a3'},at+1100,ctx);
  assert.equal(t.inventory.a3.DECOY,'spent');
  assert.throws(()=>coreAsset(t,'a5',{type:'RECON',target:'a3'},at+1200,ctx),/already been investigated/);
  assert.equal(t.inventory.a5.RECON,'held');
  const recon=Object.values(t.incidents).find(x=>x.kind==='recon');
  assert.throws(()=>coreAsset(t,'a5',{type:'TRACE',id:recon.id},at+2000,ctx),/available asset/);
  coreAsset(t,'a3',{type:'TRACE',id:recon.id},at+2200,ctx);
  assert.ok(t.intel.some(x=>x.to==='a3'&&x.blurb.includes('QA-4')));
  assert.ok(!t.notices.some(x=>x.to==='a4'&&x.subject.includes('TRACE')));
  give('a5','REDEPLOY');
  const own=Object.values(t.slots).find(x=>x.owner==='a5');
  coreAsset(t,'a5',{type:'REDEPLOY',slot:own.id},at+3300,ctx);
  assert.equal(own.versions.length,2);
  assert.throws(()=>coreCreateClaim(t,'a5',{slot:own.id,revision:coreCurrent(own).mission,actual:at,witnesses:['a2']},at+4000,ctx),/not assigned/);
  const previous=own.versions[0].mission;
  const needed=t.catalogue.find(m=>m.id===previous).target_count;
  coreCreateClaim(t,'a5',{slot:own.id,revision:previous,actual:at,witnesses:['a2','a3'].slice(0,needed)},at+4000,ctx);
  const oldClaim=Object.values(t.claims).at(-1);
  for(const id of oldClaim.witnesses)coreAnswerClaim(t,id,{id:oldClaim.id,answer:'confirm'},at+4100,ctx);
  assert.equal(own.credit,oldClaim.id);
  assert.equal(t.inventory.a5.REDEPLOY,'spent');
  for(const [id,a] of Object.entries(t.members)){a.resupply=true;a.resupplyRank=['RECON'];if(id==='a3')a.qualified=true}
  take('a4','RECON');
  const eligible=Object.keys(t.members).filter(id=>Object.values(t.inventory[id]).filter(status=>status==='held'||status==='armed').length<3).length;
  coreResupply(t,t.resupply.at,ctx);
  assert.equal(t.resupply.closed,true);
  assert.equal(t.resupply.shortfall,undefined);
  assert.equal(Object.values(t.members).filter(a=>a.resupplied).length,eligible);
  t.offlineCheck={recipient:'a3',due:t.resupply.at+1000,status:'armed'};
  coreAdvance(t,t.resupply.at+2000,ctx,'activity');
  assert.equal(t.offlineCheck.status,'armed');
  coreAdvance(t,t.resupply.at+2000,ctx,'sites');
  coreAdvance(t,t.resupply.at+2000,ctx,'sites');
  assert.equal(t.notices.filter(n=>n.subject==='Private delivery check').length,1);
  console.log('Tactics passed: invalid spend, redirect, automatic defence, anonymous decoy and trace, historical revision credit, resupply and idempotent offline check.');
}

if(api.coreAsset){
  const {coreAsset,coreExpire}=api;
  const t=coreNew('test3','qa','QA 3',options);
  t.catalogue=structuredClone(s.catalogue);
  for(const a of Object.values(s.members))t.members[a.id]={...a,exposed:[],incoming:0,cooldown:0,autoCounter:false};
  coreStart(t,start,ctx);
  const at=start+1000;
  t.inventory.a1.REASSIGN='held';
  coreAsset(t,'a1',{type:'REASSIGN',target:'a2'},at,ctx);
  const item=Object.values(t.incidents)[0];
  const slot=t.slots[item.slot];
  const revision=coreCurrent(slot).mission;
  const count=t.catalogue.find(m=>m.id===revision).target_count;
  coreCreateClaim(t,'a2',{slot:slot.id,revision,actual:at+1000,witnesses:['a3','a4'].slice(0,count)},at+1001,ctx);
  coreExpire(t,item,item.due,ctx);
  assert.equal(item.heldByClaim,true);
  const claim=Object.values(t.claims)[0];
  for(const person of claim.witnesses)coreAnswerClaim(t,person,{id:claim.id,answer:'confirm'},item.due+1000,ctx);
  assert.equal(item.status,'superseded');
  assert.equal(slot.versions.length,1);
  const secondAt=coreAddWorking(t.calendar,item.due+1000,8*3600000)+1000;
  t.inventory.a3.REASSIGN='held';
  coreAsset(t,'a3',{type:'REASSIGN',target:'a2'},secondAt,ctx);
  const second=Object.values(t.incidents).at(-1);
  assert.equal(t.members.a2.incoming,2);
  assert.ok(t.intel.some(x=>x.to==='a2'&&x.type==='Exposure clue'));
  coreExpire(t,second,second.due,ctx);
  assert.equal(second.status,'replaced');
  assert.equal(t.inventory.a3.REASSIGN,'spent');
  assert.equal(t.slots[second.slot].versions.length,2);
  assert.equal(t.intel.filter(x=>x.to==='a2'&&x.type==='Exposure clue').length,1);
  const thirdActual=start+15000;
  for(const person of ['a4','a5']){
    for(const mission of Object.values(t.slots).filter(x=>x.owner===person).slice(0,3)){
      const revision=coreCurrent(mission).mission;
      const count=t.catalogue.find(m=>m.id===revision).target_count;
      coreCreateClaim(t,person,{slot:mission.id,revision,actual:thirdActual,witnesses:['a1','a2'].slice(0,count)},second.due+100,ctx);
      const award=Object.values(t.claims).at(-1);
      for(const witness of award.witnesses)coreAnswerClaim(t,witness,{id:award.id,answer:'confirm'},second.due+200,ctx);
    }
    coreAssess(t,second.due+200,ctx);
  }
  coreFinish(t,t.freeze.limit,ctx);
  assert.deepEqual(t.winners.sort(),['a4','a5']);
  console.log('Chronology passed: expiry held by claim, successful claim cancels replacement, incoming cap/exposure, timeout replacement and genuine tie.');
}
