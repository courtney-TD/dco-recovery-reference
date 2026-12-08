import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const source=(await Promise.all(['security','core-calendar','core-catalogue','core-game','core-tactics','core-resupply','core-commands','core-release'].map(f=>readFile(new URL('../worker/'+f+'.js',import.meta.url),'utf8')))).join('\n');
const a=new Function(source+`
const int=(v,min,max,l)=>{const n=Number(v);requireValue(Number.isInteger(n)&&n>=min&&n<=max,l);return n};
const choose=(v,o,l)=>{requireValue(o.includes(v),l);return v};
return {coreNew,coreReviewCSV,coreAllocate,coreStart,coreCurrent,coreReserve,coreReplace,coreCompatible,coreRosterCompatible,coreWritten,coreMinimumTime,coreAdminCommand,CORE_CATALOGUE_RELEASE,coreAsset,coreRespond,coreFalseClueCompatible};`)();
const csv=await readFile(new URL('../release/DCO_Mission_Library_v3.2_release_candidate.csv',import.meta.url),'utf8');
const sha256=createHash('sha256').update(csv).digest('hex');assert.equal(sha256,'1fd8a35dc94c379cb62cca1f567a26073573e4c2220abb2ccd254f2f66ed0555');
const start=Date.parse('2026-12-07T06:00Z'),ends=Date.parse('2026-12-11T15:00Z');
function operation(){return a.coreNew('catalogue-test','control','Catalogue QA',{starts:start,ends,resupplyAt:start+25*3600000})}
const draft=operation();draft.phase='enrolment';const ctx={events:[]},user={id:'control'};
assert.throws(()=>a.coreAdminCommand(draft,{id:'intruder'},{action:'importRelease',confirm:'IMPORT v3.2'},start,ctx),/Impartial/);
assert.throws(()=>a.coreAdminCommand(draft,user,{action:'importRelease'},start,ctx),/Confirm/);
a.coreAdminCommand(draft,user,{action:'importRelease',confirm:'IMPORT v3.2'},start,ctx);
assert.equal(draft.catalogue.length,90);assert.ok(draft.catalogue.every(m=>m.approval_status==='draft'));
assert.throws(()=>a.coreAllocate(draft));
assert.throws(()=>a.coreAdminCommand(draft,user,{action:'approveRelease',confirm:'wrong'},start,ctx),/Confirm/);
const original=structuredClone(draft.catalogue);draft.catalogue[0].objective+=' altered';
assert.throws(()=>a.coreAdminCommand(draft,user,{action:'approveRelease',confirm:'APPROVE v3.2'},start,ctx),/differs/);draft.catalogue=original;
a.coreAdminCommand(draft,user,{action:'approveRelease',confirm:'APPROVE v3.2'},start,ctx);
assert.equal(draft.catalogueRelease.approved.scope,'isolated-test');
const mission=ref=>draft.catalogue.find(m=>m.reference===ref);
assert.equal(a.coreFalseClueCompatible(mission('M-228'),[mission('M-003')]),false);
assert.equal(a.coreFalseClueCompatible(mission('M-236'),[mission('M-096')]),false);
const profiles={text:[0,0,0,0,0],voice:[1,1,1,1,1],full:[2,2,2,2,2],mixed:[0,0,1,2,2],singleVoice:[0,0,0,0,1],singleCamera:[0,1,1,1,2]};
let allocations=0,replacements=0,minimumReserve=Infinity;
for(const [profile,levels] of Object.entries(profiles))for(let seed=0;seed<100;seed++){
 const s=operation();s.seed=profile+':'+seed;s.catalogue=structuredClone(draft.catalogue);
 for(let i=0;i<5;i++)s.members['p'+i]={id:'p'+i,codename:'QA '+i,state:'enrolled',chat:true,voice:levels[i]>0,camera:levels[i]>1,exposed:[],ranking:[],incoming:0,cooldown:0};
 a.coreStart(s,start,{events:[]});allocations++;
 const slots=Object.values(s.slots);assert.equal(slots.length,30);assert.equal(new Set(slots.map(x=>a.coreCurrent(x).mission)).size,30);
 for(const member of Object.values(s.members)){
  const missions=slots.filter(x=>x.owner===member.id).map(x=>s.catalogue.find(m=>m.id===a.coreCurrent(x).mission));
  for(const [d,n] of Object.entries({Accessible:2,Standard:3,Stretch:1}))assert.equal(missions.filter(m=>m.difficulty===d).length,n);
  assert.ok(missions.filter(m=>a.coreWritten(m,member)).length>=2);assert.ok(missions.filter(m=>m.camera_required).length<=1);
  for(const m of missions){assert.ok(a.coreRosterCompatible(s,m,{...member,exposed:[]}));assert.ok(missions.filter(x=>x.family===m.family).length<=2)}
 }
 for(const slot of slots){const reserves=a.coreReserve(s,slot,null,start);minimumReserve=Math.min(minimumReserve,reserves.length);assert.ok(reserves.length>0,profile+seed+slot.id)}
 // Exercise actual REASSIGN acceptance and REDEPLOY against the release catalogue.
 const live=structuredClone(s),liveCtx={events:[]};
 live.inventory.p0.REASSIGN='held';live.members.p1.autoCounter=false;
 a.coreAsset(live,'p0',{type:'REASSIGN',target:'p1'},start+1000,liveCtx);
 const incident=Object.values(live.incidents).at(-1);a.coreRespond(live,'p1',{id:incident.id,choice:'accept'},start+2000,liveCtx);assert.equal(incident.status,'replaced');
 const own=Object.values(live.slots).find(x=>x.owner==='p0');live.inventory.p0.REDEPLOY='held';
 a.coreAsset(live,'p0',{type:'REDEPLOY',slot:own.id},start+3000,liveCtx);assert.equal(own.versions.length,2);
 // Repeated real-engine REDEPLOY / REASSIGN effects, 15 replacements per run.
 for(const slot of slots.filter((_,i)=>i%2===0)){
  const before=s.catalogue.find(m=>m.id===a.coreCurrent(slot).mission),reserves=a.coreReserve(s,slot,null,start+1000);
  assert.ok(reserves.length,profile+': reserve exhausted');
  const next=reserves[seed%reserves.length];assert.equal(next.difficulty,before.difficulty);
  a.coreReplace(s,slot,next,start+1000,{events:[]});replacements++;
 }
 const slot=slots[0];const late=a.coreReserve(s,slot,null,ends-29*60000);assert.ok(late.every(m=>a.coreMinimumTime(m)===0));
 // An exposed revision is never proposed as a replacement.
 const reserve=a.coreReserve(s,slot,null,start)[0];if(reserve){s.members[slot.owner].exposed.push(reserve.objective.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,''));assert.ok(!a.coreReserve(s,slot,null,start).some(m=>m.id===reserve.id))}
}
const result={source:'DCO_Mission_Library_v3.2_release_candidate.csv',sha256,count:90,profiles:Object.keys(profiles),seedsPerProfile:100,allocations,replacements,protocolActions:allocations*2,minimumReserve,approval:'Explicit per-operation import and approval tested; source edits and unauthorised approval rejected',status:'passed'};
await writeFile(new URL('../release/CATALOGUE-VERIFICATION.json',import.meta.url),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
