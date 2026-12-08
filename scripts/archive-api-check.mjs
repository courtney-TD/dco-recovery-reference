import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomBytes,randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {memoryBucket} from './memory-bucket.mjs';
import worker from '../dist/server/index.js';

const sql=new DatabaseSync(':memory:');
for(const {tag} of JSON.parse(await readFile(new URL('../drizzle/meta/_journal.json',import.meta.url),'utf8')).entries)sql.exec(await readFile(new URL('../drizzle/'+tag+'.sql',import.meta.url),'utf8'));
const DB={prepare(q){return {bind(...args){return {first:async()=>sql.prepare(q).get(...args),all:async()=>({results:sql.prepare(q).all(...args)}),run:async()=>({meta:sql.prepare(q).run(...args)}),execute:()=>({meta:sql.prepare(q).run(...args)})}}}},async batch(ss){sql.exec('BEGIN');try{const r=ss.map(s=>s.execute());sql.exec('COMMIT');return r}catch(e){sql.exec('ROLLBACK');throw e}}};
const env={DB,BUCKET:memoryBucket(),DCO_INITIAL_ACCESS_CODE:randomBytes(24).toString('hex')};
const origin='https://archive.test';let cookie='';
async function request(path,{data,bytes,expected=200,session=cookie}={}){
 const response=await worker.fetch(new Request(origin+path,{method:bytes?'PUT':data?'POST':'GET',headers:{...(session?{Cookie:session}:{}),...(bytes?{'Content-Type':'image/png',Origin:origin}:data?{'Content-Type':'application/json',Origin:origin}:{})},body:bytes??(data?JSON.stringify(data):undefined)}),env);
 assert.equal(response.status,expected,path+' · '+(response.ok?'':await response.clone().text()));
 const issued=response.headers.getSetCookie().find(x=>/^__Host-dco(?:-core)?=/.test(x));if(issued)cookie=issued.split(';')[0];
 return response;
}
const getJSON=async(path,opts)=>await(await request(path,opts)).json();
await getJSON('/api/identify',{data:{designation:'MISSION-CONTROL',code:env.DCO_INITIAL_ACCESS_CODE}});
const {operation:op}=await getJSON('/api/core/practice/open',{data:{}});
const query='?op='+encodeURIComponent(op);
const state=()=>getJSON('/api/core/state'+query);
const command=(action,data={},expected=200)=>getJSON('/api/core/command'+query,{data:{action,commandId:randomUUID(),...data},expected});
const actor=async id=>getJSON('/api/core/practice/switch'+query,{data:{actor:id}});
const page=(id,n)=>'/api/core/archive'+query+'&id='+id+'&page='+n;
const manifest=JSON.parse(await readFile(new URL('../release/DCO_Archive_Manifest_v1.json',import.meta.url),'utf8'));
const initial=await state(),ids=Object.fromEntries(initial.practice.identities.map(x=>[x.codename,x.id]));
await command('enrol',{consent:true,voice:false,camera:false});await command('preference',{ranking:['RECON','COUNTER','TRACE']});await command('prepareTestRoster');
await actor(ids['Test Mission Control']);
assert.equal((await state()).classifiedArchive.records.length,13);
await command('archiveEnable',{enabled:true});
await command('archivePublishAll',{},409);
const artwork=new Map();
for(const r of manifest.records)for(const p of r.pages){
 const bytes=await readFile(new URL('../release/archive-assets/'+p.filename,import.meta.url));artwork.set(r.id+':'+p.number,bytes);
 await request(page(r.id,p.number),{bytes});
}
await command('archivePublishAll');
await command('validate');await command('authorise');
await actor(ids.ALDER);
let s=await state();assert.equal(s.phase,'active');assert.ok(s.classifiedArchive.records.some(x=>x.id==='ARC-003'));
await request(page('ARC-012',1),{expected:404});await request(page('ARC-019',1),{expected:404});await request(page('ARC-019',2),{expected:404});await request(page('ARC-003',1),{bytes:artwork.get('ARC-003:1'),expected:403});
assert.equal((await command('archiveSearch',{query:'TS/93/041'})).record,undefined);
const actual=await request(page('ARC-003',1));assert.equal(actual.headers.get('cache-control'),'private, no-store');
assert.deepEqual(Buffer.from(await actual.arrayBuffer()),artwork.get('ARC-003:1'));
await actor(ids['Test Mission Control']);
await command('archiveRelease',{id:'ARC-006'});
await command('archiveRelease',{id:'ARC-004'});
await command('archiveRelease',{id:'ARC-012'},409);
await actor(ids.ALDER);
for(const [query,id] of [['ts /93/041','ARC-019'],['AR/87/116','ARC-020'],['AR/87/116 A','ARC-021'],['D/63/04','ARC-022'],['FR/74/018','ARC-008'],['AS/214/09','ARC-017']]){
 assert.equal((await command('archiveSearch',{query})).record,id);await command('archiveRead',{id});
 await request(page(id,1));
}
await request(page('ARC-019',2));
await actor(ids.BIRCH);
await request(page('ARC-019',1),{expected:404});await request(page('ARC-022',1),{expected:404});
assert.ok(!(await state()).classifiedArchive.records.some(x=>x.id==='ARC-019'));
await actor(ids.ALDER);assert.ok((await state()).classifiedArchive.records.some(x=>x.id==='ARC-022'&&x.read));
await actor(ids['Test Mission Control']);
await request(page('ARC-003',1),{bytes:artwork.get('ARC-003:1')});
assert.equal((await state()).classifiedArchive.records.find(x=>x.id==='ARC-003').status,'review');
await actor(ids.ALDER);await request(page('ARC-003',1));
await actor(ids['Test Mission Control']);await command('archivePublish',{id:'ARC-003'});
await command('advanceTestClock',{checkpoint:'close'});
await actor(ids.ALDER);await request(page('ARC-012',1),{expected:404});
await actor(ids['Test Mission Control']);await command('advanceTestClock',{checkpoint:'verification'});
await actor(ids.ALDER);s=await state();assert.equal(s.phase,'debrief');
assert.equal(s.classifiedArchive.records.length,13);await request(page('ARC-012',1));
await request(page('ARC-019',2),{session:'',expected:401});
await actor(ids['Test Mission Control']);await command('archive');await actor(ids.ALDER);
assert.equal((await state()).phase,'archived');await request(page('ARC-022',1));
console.log('Passed: 18 real artwork uploads, test activation, private image bytes, independent discovery, role switching, admin write protection, review versions, final gating, and persistent archive access.');

// Optional loopback preview of the same disposable integration fixture.
if(process.env.DCO_ARCHIVE_PREVIEW==='1'){
 await actor(ids['Test Mission Control']);
 const {createServer}=await import('node:http');
 createServer(async(req,res)=>{
  try{
   const chunks=[];for await(const chunk of req)chunks.push(chunk);
   const body=Buffer.concat(chunks);
   const headers={...req.headers,cookie,origin};
   const response=await worker.fetch(new Request(origin+req.url,{method:req.method,headers,...(body.length?{body}: {})}),env);
   const issued=response.headers.getSetCookie().find(x=>/^__Host-dco(?:-core)?=/.test(x));if(issued)cookie=issued.split(';')[0];
   res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
  }catch(e){res.writeHead(500);res.end(String(e))}
 }).listen(4183,'127.0.0.1',()=>console.log('Isolated archive preview: http://127.0.0.1:4183/?workspace=operations'));
}
