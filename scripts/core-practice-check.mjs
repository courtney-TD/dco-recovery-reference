import { randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import { DatabaseSync } from 'node:sqlite';

const hosted=Boolean(process.argv[2]);
const fixtureAccessCode=hosted?null:randomBytes(24).toString('hex');
const origin=process.argv[2]??'https://practice.test';
let dispatch, grant, legacyCookie;
let cookie='';
if(hosted){
  const lines=createInterface({input:process.stdin});
  grant=JSON.parse((await lines[Symbol.asyncIterator]().next()).value).grant;
  lines.close();
  dispatch=request=>fetch(request);
}else{
  const sql=new DatabaseSync(':memory:');
  const journal=JSON.parse(await readFile(new URL('../drizzle/meta/_journal.json',import.meta.url),'utf8'));
  for(const entry of journal.entries)sql.exec(await readFile(new URL('../drizzle/'+entry.tag+'.sql',import.meta.url),'utf8'));
  const DB={
    prepare(query){
      return {bind(...args){
        const statement=sql.prepare(query);
        return {first:()=>statement.get(...args),all:()=>({results:statement.all(...args)}),run:()=>({meta:statement.run(...args)})};
      }};
    },
    batch(statements){
      sql.exec('BEGIN');
      try{const list=statements.map(x=>x.run());sql.exec('COMMIT');return list}
      catch(error){sql.exec('ROLLBACK');throw error}
    }
  };
  const {default:worker}=await import('../dist/server/index.js');
  dispatch=request=>worker.fetch(request,{DB,DCO_INITIAL_ACCESS_CODE:fixtureAccessCode});
}
async function req(path,{data,expected=200,session=cookie,absorb=false}={}){
  const response=await dispatch(new Request(origin+path,{method:data?'POST':'GET',headers:{
    ...(session?{Cookie:session}:{}),...(data?{Origin:origin,'Content-Type':'application/json'}:{})
  },body:data?JSON.stringify(data):undefined}));
  const type=response.headers.get('content-type')??'';
  const result=type.includes('json')?await response.json():null;
  assert.equal(response.status,expected,path+' · '+(result?.error??''));
  const issued=response.headers.getSetCookie().find(x=>/^__Host-dco(?:-core)?=/.test(x))?.split(';')[0];
  if(absorb&&issued)cookie=issued;
  return {result,issued};
}
await req('/');
await req('/?workspace=operations');
await req('/core');
await req('/api/core/practice/open',{data:{},expected:403});
await req('/api/core/practice/open',{data:{grant:'00'.repeat(32)},expected:403});
if(!hosted){
  const auth=await req('/api/identify',{data:{designation:'MISSION-CONTROL',code:fixtureAccessCode}});
  legacyCookie=auth.issued;
}
const open=await req('/api/core/practice/open',{data:grant?{grant}:{},session:legacyCookie,absorb:true});
const op=open.result.operation;
assert.ok(op.startsWith('core-practice-'));
await req('/api/state',{expected:401});
await req('/api/core/state?op=initial',{expected:404});
const initialCookie=cookie;
const scoped=path=>'/api/core/'+path+'?op='+encodeURIComponent(op);
const state=()=>req(scoped('state')).then(r=>r.result);
const action=(name,data={},expected=200)=>req(scoped('command'),{data:{action:name,commandId:crypto.randomUUID(),...data},expected}).then(r=>r.result);
const switchActor=actor=>req(scoped('practice/switch'),{data:{actor},absorb:true});
let s=await state();
assert.equal(s.practice.primaryState,'invited');
const ids=Object.fromEntries(s.practice.identities.map(x=>[x.codename,x.id]));
const alder=ids.ALDER, birch=ids.BIRCH, cedar=ids.CEDAR, dogwood=ids.DOGWOOD, elm=ids.ELM, control=ids['Test Mission Control'];
await action('prepareTestRoster',{},409);
await action('enrol',{consent:true,voice:false,camera:false});
await action('prepareTestRoster',{},409);
await action('preference',{voice:false,camera:false,ranking:['RECON','COUNTER','TRACE']});
await action('prepareTestRoster');
await action('validate',{},403);
await switchActor(control);
await req(scoped('state'),{session:initialCookie,expected:401});
s=await state();
assert.equal(s.roster.filter(x=>x.state==='enrolled').length,5);
assert.equal(s.catalogue.filter(x=>x.approval_status==='approved').length,72);
await action('import',{csv:'Anything'},409);
await action('validate');
await action('authorise');
s=await state();
assert.equal(s.phase,'active');
assert.ok(s.practice.identities.filter(x=>x.role==='operative').every(x=>x.holdings.length===2));
assert.equal(new Set(s.practice.identities.flatMap(x=>x.holdings?.map(a=>a.type)??[])).size,7);
const same=await req('/api/core/practice/open',{data:grant?{grant}:{},session:grant?cookie:legacyCookie,absorb:true});
assert.equal(same.result.operation,op);
await req(scoped('practice/switch'),{data:{actor:'nonexistent-operative'},expected:404});
console.log('Passed journey setup: enrolment, required loadout preparation, role isolation, 72 synthetic approvals, and seven asset types.');

await switchActor(birch);
const birchState=await state();
assert.equal(birchState.targets.REASSIGN.find(t=>t.id===dogwood).reason,null);
await action('asset',{type:'REASSIGN',target:dogwood});
await switchActor(dogwood);
s=await state();
assert.ok(s.slots.every(x=>!birchState.slots.some(m=>m.id===x.id)));
const incoming=s.interventions.find(x=>x.canRespond);
assert.ok(incoming.divert.some(x=>x.id===cedar&&!x.reason));
await action('respond',{id:incoming.id,choice:'DIVERT',target:cedar});
await switchActor(cedar);
s=await state();
assert.ok(s.interventions.find(x=>x.id===incoming.id).counter);
await action('respond',{id:incoming.id,choice:'COUNTER'});
assert.equal((await state()).interventions.find(x=>x.id===incoming.id).status,'blocked');
await action('asset',{type:'DECOY'});
assert.equal((await state()).holdings.find(([type])=>type==='DECOY')[1],'armed');
await switchActor(elm);
await action('asset',{type:'RECON',target:cedar});
await switchActor(cedar);
s=await state();
assert.ok(s.notices.some(x=>x.subject==='Decoy transmitted'));
assert.ok(s.notices.some(x=>x.subject==='Anonymous investigation'));
assert.ok(!s.holdings.some(([type])=>type==='DECOY'));
await switchActor(birch);
await action('asset',{type:'RECON',target:elm});
await switchActor(elm);
s=await state();
await action('asset',{type:'TRACE',id:s.trace[0].id});
assert.ok((await state()).intel.some(x=>x.blurb.includes('BIRCH')));
await switchActor(dogwood);
s=await state();
const slot=s.slots.find(x=>x.redeploy);
await action('asset',{type:'REDEPLOY',slot:slot.id});
assert.equal((await state()).slots.find(x=>x.id===slot.id).history.length,1);
assert.equal((await state()).practice.used.length,7);
console.log('Passed all seven assets: reassignment, redirect, counter, decoy consumption, both recon paths, trace and own-mission replacement.');

await switchActor(alder);
s=await state();
await action('resupply',{optIn:true,ranking:['REDEPLOY','TRACE']});
await action('qualify',{answer:'ORBIT'});
assert.equal((await state()).resupply.qualified,true);
await action('advanceTestClock',{checkpoint:'resupply'});
s=await state();
assert.ok(s.resupply.result);
assert.equal(s.holdings.length,3);
assert.ok(s.resupply.exchange);
await action('exchange',{type:s.holdings.find(([type])=>type!==s.resupply.result)[0]});
assert.ok((await state()).practice.exchange);
s=await state();
const mission=s.slots.find(x=>x.report&&x.targets===1);
await action('claim',{slot:mission.id,revision:mission.revision,actual:s.serverTime,witnesses:[birch]});
await switchActor(birch);
const claim=(await state()).claims.find(x=>x.respond);
await action('answerClaim',{id:claim.id,answer:'confirm'});
await switchActor(alder);
assert.equal((await state()).score,1);
await action('advanceTestClock',{checkpoint:'close'});
s=await state();
assert.equal(s.phase,'verification');
assert.equal(s.canPlay,false);
await action('checkIn');
await action('advanceTestClock',{checkpoint:'verification'});
assert.equal((await state()).phase,'debrief');
await switchActor(control);
await action('archive');
assert.equal((await state()).phase,'archived');
await req('/api/core/disconnect',{data:{}});
await req(scoped('state'),{expected:401});
if(legacyCookie)assert.equal((await req('/api/state',{session:legacyCookie})).result.op.name,'QUIET SIGNAL');
console.log('Passed qualification, resupply, exchange, confirmed mission, test clock, check-in, conclusion, archive and recruitment isolation.');
