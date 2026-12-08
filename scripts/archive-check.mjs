import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const code=await readFile(new URL('../worker/core-archive.js',import.meta.url),'utf8');
const context=vm.createContext({requireValue:(v,m,status)=>{if(!v)throw Object.assign(Error(m),{status})},error:(status,m)=>Object.assign(Error(m),{status}),coreCombinedController:()=>false,coreEmit:()=>{}});
vm.runInContext(code,context);
vm.runInContext(`
const s={admin:'admin',testOnly:true,members:{a:{id:'a',state:'enrolled'},b:{id:'b',state:'enrolled'}},notices:[],transmissions:{decisions:{}},phase:'active'};
const a={id:'a'},b={id:'b'},admin={id:'admin'},ctx={at:100000,actor:'admin'};
const check=(v,m)=>{if(!v)throw Error(m)};
archiveCommand(s,admin,{action:'archiveEnable',enabled:true},ctx);
for(const r of CORE_ARCHIVE_RECORDS){archiveState(s).records[r.id]={status:'published',pages:Object.fromEntries(r.pages.map(p=>[p.number,{key:'private'}]))}}
check(archiveProjection(s,a).records.length===0,'No premature metadata');
check(!archiveCanRead(s,a,archiveRecord('ARC-012')),'Final gated');
check(!archiveCommand(s,a,{action:'archiveSearch',query:'TS/93/041'},ctx).record,'Prerequisite enforced');
s.notices.push({to:'a',reference:'020B'});
check(archiveProjection(s,a).records.length===5,'Earlier milestones caught up');
check(archiveProjection(s,b).records.length===0,'Recipient isolation');
for(const [q,id] of [['ts /93/041','ARC-019'],['AR/87/116','ARC-020'],['AR/87/116 A','ARC-021'],['D/63/04','ARC-022']]){
check(archiveCommand(s,a,{action:'archiveSearch',query:q},ctx).record===id,'Discover '+id);
check(!archiveCanRead(s,b,archiveRecord(id)),'Independent discoveries');
}
check(archiveCommand(s,a,{action:'archiveSearch',query:'FR/74/018'},ctx).record==='ARC-008','Candidate Easter egg');
check(archiveCommand(s,a,{action:'archiveSearch',query:'AS/214/09'},ctx).record==='ARC-017','Kettle Easter egg');
check(!archiveCanRead(s,a,archiveRecord('ARC-012')),'Investigation cannot bypass finale');
s.notices.push({to:'a',reference:'027'});check(archiveCanRead(s,a,archiveRecord('ARC-012')),'Final unlocked');
archiveCommand(s,a,{action:'archiveRead',id:'ARC-012'},ctx);
check(archiveProjection(s,a).records.find(r=>r.id==='ARC-012').read,'Read persists');
check(!JSON.stringify(archiveProjection(s,b)).includes('TS/93/041'),'No hidden reference leak');
let denied=false;try{archiveCommand(s,a,{action:'archivePublish',id:'ARC-003'},ctx)}catch{denied=true}check(denied,'Admin boundary');
for(let i=0;i<20;i++)archiveCommand(s,a,{action:'archiveSearch',query:'UNKNOWN'},ctx);
check(archiveCommand(s,a,{action:'archiveSearch',query:'CI/64'},ctx).message.includes('limit'),'Rate limited');
check(archiveCanRead(s,a,archiveRecord('ARC-012')),'Read access remains after search limit');
const cfg=archiveState(s).records['ARC-003'];
archivePublishVersion(cfg,ctx.at);
cfg.pages[1]={key:'new-private'};cfg.status='review';
check(archiveCanRead(s,a,archiveRecord('ARC-003')),'Approved copy remains accessible during review');
check(archivePublishedPages(s,archiveRecord('ARC-003'))[1].key==='private','Unapproved replacement withheld');
archiveCommand(s,admin,{action:'archivePublish',id:'ARC-003'},ctx);
check(archivePublishedPages(s,archiveRecord('ARC-003'))[1].key==='new-private','Approved replacement released');
check(cfg.history.length===1,'Previous approved version retained');
let liveBlocked=false;try{archiveCommand({...s,testOnly:false},admin,{action:'archiveEnable',enabled:true},ctx)}catch{liveBlocked=true}check(liveBlocked,'Live activation blocked');
s.members.a.state='withdrawn';check(archiveCanRead(s,a,archiveRecord('ARC-019')),'Earned access retained');
`,context);
assert.equal(vm.runInContext('typeof archiveRecord',context),'function');
console.log('Archive access, progression, hidden chain, Easter eggs, persistence, and admin boundaries passed.');

const browserArchive=await readFile(new URL('../worker/terminal-archive.js',import.meta.url),'utf8');
const normalizerLine=browserArchive.split('\n').find(line=>line.includes('const normalize='));
const normalizeReference=new Function(normalizerLine+';return normalize;')();
assert.equal(normalizeReference(' ci /63/041—r '),normalizeReference('CI/63/041-R'));
console.log('Archive reference matching tolerates spacing and dash variants.');
