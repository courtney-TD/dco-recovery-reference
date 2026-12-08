// Register the supplied files into the durable local rehearsal using the normal private API.
// Explicitly loopback-only. Never uploads to Sites or changes a real operation.
import {readFile,open} from 'node:fs/promises';
import path from 'node:path';
const origin='http://localhost:'+Number(process.env.DCO_DEV_PORT??4173);
const folder=process.env.DCO_MEDIA_DIR;if(!folder)throw Error('Set DCO_MEDIA_DIR to the supplied Transmisions folder.');
const code=(await readFile(new URL('../.local-data/access-code',import.meta.url),'utf8')).trim();let cookie='';
async function call(route,data,raw,method){
 const r=await fetch(origin+route,{method:method??(data!==undefined||raw?'POST':'GET'),headers:{Cookie:cookie,...(data!==undefined?{'Content-Type':'application/json'}:{})},body:raw??(data!==undefined?JSON.stringify(data):undefined)});
 if(!r.ok)throw Error(route+' '+r.status+' '+await r.text());if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];
 return r.headers.get('content-type')?.includes('json')?r.json():r;
}
await call('/api/identify',{designation:'MISSION-CONTROL',code});
const {operation:op}=await call('/api/core/practice/open',{});let state=await call('/api/core/state?op='+op);
if(!state.test||!state.practice)throw Error('Only isolated Greenlight rehearsals are permitted.');
await call('/api/core/practice/switch?op='+op,{actor:state.practice.identities.find(i=>i.role==='control').id});
state=await call('/api/core/state?op='+op);
const manifest=JSON.parse(await readFile(new URL('../release/DCO_Media_Manifest_v1.json',import.meta.url),'utf8'));
for(const m of manifest.recordings.filter(m=>m.role==='primary')){
 if(state.transmissions.media[m.id]?.sha256&&(!m.sha256||state.transmissions.media[m.id].sha256===m.sha256)){console.log('Already registered:',m.id);continue}
 const file=await open(path.join(folder,m.filename));try{
  const {size}=await file.stat(),base='/api/core/media?op='+op;
  const upload=await call(base+'&action=begin',{reference:m.id,filename:m.filename,bytes:size});
  for(let offset=0,part=1;offset<size;offset+=upload.chunkSize,part++){
   if(upload.parts?.includes(part))continue;
   const bytes=Buffer.alloc(Math.min(upload.chunkSize,size-offset));await file.read(bytes,0,bytes.length,offset);
   await call(base+'&id='+upload.id+'&part='+part,undefined,bytes,'PUT');
  }
  await call(base+'&id='+upload.id+'&action=complete',{});
  await call('/api/core/command?op='+op,{action:'associateMedia',commandId:crypto.randomUUID(),media:upload.id});
  console.log('Registered private recording:',m.id,size,'bytes');
 }finally{await file.close()}
}
state=await call('/api/core/state?op='+op);
console.log(JSON.stringify({operation:op,recordings:Object.keys(state.transmissions.media).length,heldArtwork:state.transmissions.missing.filter(x=>x.hold).map(x=>x.id),unassociatedRecordings:state.transmissions.missing.filter(x=>!x.hold).length}));
