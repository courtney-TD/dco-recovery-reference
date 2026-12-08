// Optional local-only verification against the finished production folder.
// No hosted connection or production database is used.
import {open,readFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes} from 'node:crypto';
import {memoryBucket} from './memory-bucket.mjs';
import worker from '../dist/server/index.js';
const folder=process.env.DCO_MEDIA_DIR;
if(!folder)throw Error('Set DCO_MEDIA_DIR to the finished Transmisions folder. This test only uses an in-memory database and bucket.');
const sql=new DatabaseSync(':memory:');
for(const {tag} of JSON.parse(await readFile(new URL('../drizzle/meta/_journal.json',import.meta.url),'utf8')).entries)sql.exec(await readFile(new URL('../drizzle/'+tag+'.sql',import.meta.url),'utf8'));
const DB={prepare(q){return {bind(...args){return {first:async()=>sql.prepare(q).get(...args),all:async()=>({results:sql.prepare(q).all(...args)}),run:async()=>({meta:sql.prepare(q).run(...args)}),execute:()=>({meta:sql.prepare(q).run(...args)})}}}},async batch(statements){sql.exec('BEGIN');try{const r=statements.map(s=>s.execute());sql.exec('COMMIT');return r}catch(e){sql.exec('ROLLBACK');throw e}}};
const env={DB,BUCKET:memoryBucket(),DCO_INITIAL_ACCESS_CODE:randomBytes(24).toString('hex')};
let cookie;
async function request(url,data,raw,method){
 const r=await worker.fetch(new Request('https://synthetic.test'+url,{method:method??(data!==undefined||raw?'POST':'GET'),headers:{...(cookie?{Cookie:cookie}:{}),...(data!==undefined?{'Content-Type':'application/json'}:{})},body:raw??(data!==undefined?JSON.stringify(data):undefined)}),env);
 assert.equal(r.status,200,url+' '+(r.ok?'':await r.clone().text()));if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];
 return r.headers.get('content-type')?.includes('json')?r.json():r;
}
await request('/api/identify',{designation:'MISSION-CONTROL',code:env.DCO_INITIAL_ACCESS_CODE});
const {operation:op}=await request('/api/core/practice/open',{});
const view=await request('/api/core/state?op='+op);
await request('/api/core/practice/switch?op='+op,{actor:view.practice.identities.find(i=>i.role==='control').id});
const manifest=JSON.parse(await readFile(new URL('../release/DCO_Media_Manifest_v1.json',import.meta.url),'utf8'));
const registered=[];
for(const media of manifest.recordings.filter(m=>m.role==='primary')){
 // 022B arrived with an .mp3 name but contains AAC/M4A bytes; use its verified source under the approved media filename.
 const source=media.id==='022B'?process.env.DCO_022B_FILE??path.join(folder,'022B — Intercepted conversation.mp3'):path.join(folder,media.filename);
 const file=await open(source),stat=await file.stat();
 const base='/api/core/media?op='+op;
 const upload=await request(base+'&action=begin',{reference:media.id,filename:media.filename,bytes:stat.size});
 for(let offset=0,part=1;offset<stat.size;offset+=upload.chunkSize,part++){
  const bytes=Buffer.alloc(Math.min(upload.chunkSize,stat.size-offset));await file.read(bytes,0,bytes.length,offset);
  await request(base+'&id='+upload.id+'&part='+part,undefined,bytes,'PUT');
 }
 await file.close();
 const verified=await request(base+'&id='+upload.id+'&action=complete',{});
 assert.match(verified.sha256,/^[a-f0-9]{64}$/);if(media.sha256)assert.equal(verified.sha256,media.sha256);
 await request('/api/core/command?op='+op,{commandId:crypto.randomUUID(),action:'associateMedia',media:upload.id});
 const preview=await request(base+'&id='+upload.id,undefined,undefined,'HEAD');assert.equal(preview.headers.get('content-length'),String(stat.size));
 registered.push({id:upload.id,reference:media.id});
 console.log('Verified private multipart upload and association:',media.id,stat.size,'bytes',media.sha256?'manifest checksum matched':'new checksum computed');
}
console.log('Passed: all 15 primary production recordings, including the recruitment video. Playback decoding remains a browser/hosted check.');

// A fresh rehearsal reuses recordings inside the same owner's synthetic scope.
const fresh=await request('/api/core/practice/open',{fresh:true}),next=fresh.operation;
let ns=await request('/api/core/state?op='+next);
await request('/api/core/command?op='+next,{action:'enrol',commandId:crypto.randomUUID(),consent:true});
await request('/api/core/practice/switch?op='+next,{actor:ns.practice.identities.find(i=>i.role==='control').id});
ns=await request('/api/core/state?op='+next);
assert.equal(Object.keys(ns.transmissions.media).length,15);
for(const asset of registered)await request('/api/core/media?op='+next+'&id='+asset.id,undefined,undefined,'HEAD');
await request('/api/core/command?op='+next,{action:'saveCorrespondence',commandId:crypto.randomUUID(),title:'SYNTHETIC inherited preview',body:'Synthetic',people:[next+'-1'],media:[registered[0].id]});
console.log('Passed: all 15 recordings reused and privately previewed in a fresh same-owner rehearsal; inherited recording accepted by correspondence editor.');
