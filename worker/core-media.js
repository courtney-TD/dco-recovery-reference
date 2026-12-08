const CORE_MEDIA_CHUNK=8*1024*1024;
const CORE_MEDIA_LIMIT=512*1024*1024;
const coreMediaType=filename=>/\.mp3$/i.test(filename)?'audio/mpeg':/\.m4a$/i.test(filename)?'audio/mp4':/\.mp4$/i.test(filename)?'video/mp4':/\.png$/i.test(filename)?'image/png':/\.jpe?g$/i.test(filename)?'image/jpeg':null;

// Incremental SHA-256: verify large production videos without buffering them in a 128 MB Worker.
function coreSHA256(){
  const k=new Uint32Array([0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
  const h=new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]);
  const block=new Uint8Array(64),w=new Uint32Array(64);let used=0,total=0;
  const rot=(v,n)=>(v>>>n)|(v<<(32-n));
  function compress(){
    const v=new DataView(block.buffer);for(let i=0;i<16;i++)w[i]=v.getUint32(i*4);
    for(let i=16;i<64;i++){const a=w[i-15],b=w[i-2];w[i]=(w[i-16]+(rot(a,7)^rot(a,18)^(a>>>3))+w[i-7]+(rot(b,17)^rot(b,19)^(b>>>10)))>>>0}
    let [a,b,c,d,e,f,g,j]=h;
    for(let i=0;i<64;i++){const t=(j+(rot(e,6)^rot(e,11)^rot(e,25))+((e&f)^(~e&g))+k[i]+w[i])>>>0;
      const u=((rot(a,2)^rot(a,13)^rot(a,22))+((a&b)^(a&c)^(b&c)))>>>0;
      j=g;g=f;f=e;e=(d+t)>>>0;d=c;c=b;b=a;a=(t+u)>>>0}
    [a,b,c,d,e,f,g,j].forEach((v,i)=>h[i]=(h[i]+v)>>>0);
  }
  return {update(bytes){total+=bytes.length;for(const b of bytes){block[used++]=b;if(used===64){compress();used=0}}},
    finish(){const bits=total*8;block[used++]=128;if(used>56){block.fill(0,used);compress();used=0}block.fill(0,used,56);
      const v=new DataView(block.buffer);v.setUint32(56,Math.floor(bits/4294967296));v.setUint32(60,bits>>>0);compress();
      return Array.from(h,v=>v.toString(16).padStart(8,'0')).join('')}};
}
async function coreReadChunk(request,limit){
  const reader=request.body?.getReader();requireValue(reader,'Choose a file part.');
  const chunks=[];let size=0;
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>limit){await reader.cancel();throw error(413,'File part exceeds the upload limit.')}chunks.push(value)}
  const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length}return bytes;
}
async function coreMediaAPI(request,env,user,row,url){
  const s=coreParse(row),db=env.DB,method=request.method,id=coreId(url.searchParams.get('id'));
  const control=s.admin===user.id&&(coreCombinedController(s,user)||!coreMember(s,user.id)&&!await coreCompeting(db,user));
  if(['GET','HEAD'].includes(method)){
    const item=await get(db,"SELECT * FROM core_media_uploads WHERE id=? AND status='ready'",id);
    requireValue(item,'Attachment unavailable.',404);
    const permitted=control&&(item.op===s.id||Object.values(coreTxSetup(s).media).some(a=>a.id===id)) || s.notices.some(n=>n.to===user.id&&n.attachments?.some(a=>a.id===id));
    requireValue(permitted,'Attachment unavailable.',404);
    return coreServeMedia(request,env,item);
  }
  requireValue(control,'Operation administration required.',403);
  if(method==='POST'&&url.searchParams.get('action')==='begin'){
    requireValue(env.BUCKET?.createMultipartUpload,'Private multipart storage is unavailable.',503);
    const input=await readJSON(request),reference=str(input.reference,12),filename=required(input.filename,160,'Filename');
    const entry=coreReleaseEntry(reference),manifest=CORE_MEDIA_MANIFEST.recordings.find(x=>x.id===reference&&x.role==='primary');
    requireValue(entry&&(entry.media_filename||entry.attachment_candidate),'Choose a release media reference.');
    requireValue(!manifest||filename===manifest.filename,'Use the exact primary filename from the release manifest.');
    requireValue(!entry.media_filename||entry.media_filename===filename,'Use the exact approved primary filename.');
    const type=coreMediaType(filename);requireValue(type,'Choose MP3, M4A, MP4, PNG or JPEG.',415);
    requireValue(!entry.attachment_candidate||type.startsWith('image/'),'This reference is a document. Choose an optional PNG or JPEG image; its written version is already available.',415);
    const bytes=int(input.bytes,1,CORE_MEDIA_LIMIT,'File size');
    requireValue(!manifest?.bytes||manifest.bytes===bytes,'The file size does not match the release manifest.');
    const pending=await get(db,"SELECT id,parts FROM core_media_uploads WHERE op=? AND actor=? AND reference=? AND filename=? AND bytes=? AND status='uploading' AND json_extract(parts,'$._removed_at') IS NULL ORDER BY created DESC LIMIT 1",s.id,user.id,reference,filename,bytes);
    if(pending)return json({id:pending.id,chunkSize:CORE_MEDIA_CHUNK,parts:Object.keys(JSON.parse(pending.parts)).map(Number)});
    const uploadId=uuid(),key='core-media/'+uploadId;
    const upload=await env.BUCKET.createMultipartUpload(key,{httpMetadata:{contentType:type}});
    try{await run(db,`INSERT INTO core_media_uploads(id,op,actor,reference,filename,type,bytes,upload_id,created) VALUES(?,?,?,?,?,?,?,?,?)`,
      uploadId,s.id,user.id,reference,filename,type,bytes,upload.uploadId,Date.now())}
    catch(e){await upload.abort();throw e}
    return json({id:uploadId,chunkSize:CORE_MEDIA_CHUNK});
  }
  const item=await get(db,"SELECT *,json_extract(parts,'$._removed_at') AS removed_at FROM core_media_uploads WHERE id=? AND op=? AND actor=?",id,s.id,user.id);
  requireValue(item,'Upload unavailable.',404);
  const action=url.searchParams.get('action');
  if(method==='POST'&&['remove','restore'].includes(action)){
    if(action==='remove'){
      const used=await get(db,"SELECT 1 FROM core_operations,json_tree(core_operations.state) AS asset WHERE asset.key='id' AND asset.value=? LIMIT 1",id);
      requireValue(!used,'This file is already in use. Upload and associate a replacement; delivered attachments must remain available.',409);
      await run(db,"UPDATE core_media_uploads SET parts=json_set(parts,'$._removed_at',?,'$._removed_by',?) WHERE id=?",Date.now(),user.id,id);
    }else await run(db,"UPDATE core_media_uploads SET parts=json_remove(parts,'$._removed_at','$.\"_removed_by\"') WHERE id=?",id);
    return json({removed:action==='remove',restored:action==='restore'});
  }
  requireValue(!item.removed_at,'Restore this upload before using it.',409);
  requireValue(env.BUCKET?.createMultipartUpload,'Private multipart storage is unavailable.',503);
  if(method==='PUT'){
    requireValue(item.status==='uploading','This upload is closed.',409);
    const part=int(url.searchParams.get('part'),1,Math.ceil(item.bytes/CORE_MEDIA_CHUNK),'Part');
    const length=Math.min(CORE_MEDIA_CHUNK,item.bytes-(part-1)*CORE_MEDIA_CHUNK);
    const bytes=await coreReadChunk(request,length);requireValue(bytes.length===length,'Incomplete file part.');
    if(part===1)requireValue(txMediaSignature(item.type,bytes),'The file does not match its declared format.',415);
    const upload=env.BUCKET.resumeMultipartUpload('core-media/'+id,item.upload_id);
    const uploaded=await upload.uploadPart(part,bytes);
    const result=await run(db,`UPDATE core_media_uploads SET parts=json_set(parts,?,json(?)) WHERE id=? AND status='uploading'`,
      '$."'+part+'"',JSON.stringify({partNumber:part,etag:uploaded.etag,bytes:length}),id);
    requireValue(changes(result),'This upload changed. Refresh its status.',409);
    return json({part});
  }
  if(method==='POST'&&url.searchParams.get('action')==='abort'){
    requireValue(item.status==='uploading','Only an unfinished upload can be aborted.',409);
    await env.BUCKET.resumeMultipartUpload('core-media/'+id,item.upload_id).abort();
    await run(db,"UPDATE core_media_uploads SET status='cancelled' WHERE id=?",id);return json({cancelled:true});
  }
  if(method==='POST'&&url.searchParams.get('action')==='complete'){
    if(item.status==='ready')return json({id,sha256:item.sha256});
    requireValue(['uploading','verifying'].includes(item.status),'Upload unavailable.',409);
    const parts=Object.entries(JSON.parse(item.parts)).filter(([key])=>/^[1-9]\d*$/.test(key)).map(([,value])=>value).sort((a,b)=>a.partNumber-b.partNumber);
    requireValue(parts.length===Math.ceil(item.bytes/CORE_MEDIA_CHUNK)&&parts.every((p,i)=>p.partNumber===i+1)&&parts.reduce((sum,p)=>sum+p.bytes,0)===item.bytes,'Upload every file part first.',409);
    if(item.status==='uploading'){
      const claim=await run(db,"UPDATE core_media_uploads SET status='verifying' WHERE id=? AND status='uploading'",id);
      requireValue(changes(claim),'Upload verification already started. Retry completion.',409);
      try{await env.BUCKET.resumeMultipartUpload('core-media/'+id,item.upload_id).complete(parts)}
      catch(e){if(!await env.BUCKET.head('core-media/'+id)){await run(db,"UPDATE core_media_uploads SET status='uploading' WHERE id=?",id);throw e}}
    }
    if(!await env.BUCKET.head('core-media/'+id)){
      try{await env.BUCKET.resumeMultipartUpload('core-media/'+id,item.upload_id).complete(parts)}
      catch(e){await run(db,"UPDATE core_media_uploads SET status='uploading' WHERE id=?",id);throw e}
    }
    const object=await env.BUCKET.get('core-media/'+id),hash=coreSHA256();
    requireValue(object?.body,'Stored media unavailable.',503);
    const reader=object.body.getReader();let bytes=0;
    for(;;){const {done,value}=await reader.read();if(done)break;hash.update(value);bytes+=value.length}
    const sha256=hash.finish(),expected=CORE_MEDIA_MANIFEST.recordings.find(x=>x.id===item.reference&&x.role==='primary')?.sha256;
    const valid=bytes===item.bytes&&(!expected||equal(expected,sha256));
    await run(db,'UPDATE core_media_uploads SET status=?,sha256=? WHERE id=?',valid?'ready':'failed',sha256,id);
    requireValue(valid,'The stored file does not match the approved release checksum.',409);
    return json({id,sha256});
  }
  throw error(404,'Media action unavailable.');
}
async function coreServeMedia(request,env,item){
  const range=request.headers.get('range');let selection;
  if(range){
    const m=/^bytes=(\d*)-(\d*)$/.exec(range);
    const start=m?.[1]?Number(m[1]):m?.[2]?Math.max(0,item.bytes-Number(m[2])):NaN;
    const end=m?.[1]&&m[2]?Math.min(item.bytes-1,Number(m[2])):item.bytes-1;
    if(!Number.isSafeInteger(start)||start>end||start>=item.bytes)return response(null,item.type,416,{'Content-Range':'bytes */'+item.bytes});
    selection={offset:start,length:end-start+1};
  }
  const object=await env.BUCKET?.get('core-media/'+item.id,selection?{range:selection}:{});
  requireValue(object,'Attachment unavailable.',404);
  const headers={'Accept-Ranges':'bytes','Content-Length':String(selection?.length??item.bytes)};
  if(selection)headers['Content-Range']='bytes '+selection.offset+'-'+(selection.offset+selection.length-1)+'/'+item.bytes;
  return response(request.method==='HEAD'?null:object.body,item.type,selection?206:200,headers);
}
async function coreMediaAssociation(db,user,row,input){
  const s=coreParse(row);coreAdminOnly(s,user);
  const item=await get(db,"SELECT id,op,reference,filename,type,bytes,sha256 FROM core_media_uploads WHERE id=? AND op=? AND status='ready' AND json_extract(parts,'$._removed_at') IS NULL",coreId(input.media),s.id);
  requireValue(item,'Choose a completed, checksum-verified upload for this operation.',409);
  requireValue(!coreReleaseEntry(item.reference)?.attachment_candidate||item.type.startsWith('image/'),'Document references only accept PNG or JPEG artwork.',415);
  return {...input,verifiedAsset:item};
}

async function coreCustomAttachments(db,user,row,input){
  const s=coreParse(row);coreAdminOnly(s,user);requireValue(s.admin===user.id,'Operation administration required.',403);
  const ids=Array.isArray(input.media)?[...new Set(input.media)].slice(0,6):[];
  const assets=ids.length?await rows(db,"SELECT id,op,reference,filename,type,bytes,sha256 FROM core_media_uploads WHERE status='ready' AND json_extract(parts,'$._removed_at') IS NULL AND id IN (SELECT value FROM json_each(?))",JSON.stringify(ids)):[];
  requireValue(assets.length===ids.length&&assets.every(a=>a.op===s.id||Object.values(coreTxSetup(s).media).some(m=>m.id===a.id)),'Choose verified media from this operation.',409);
  for(const a of assets)if(['005B','020B','009B'].includes(a.reference))requireValue(coreTxSetup(s).media[a.reference]?.id===a.id,'Document artwork must pass copy and insignia verification first.',409);
  return {...input,verifiedAttachments:ids.map(id=>assets.find(a=>a.id===id))};
}

// Reuse only verified recordings from the same controller and isolation scope.
async function coreInheritMedia(db,s){
  const sources=s.practice?await rows(db,"SELECT state FROM core_operations WHERE test_only=1 AND json_extract(state,'$.practice.ownerScope')=? ORDER BY rowid DESC",s.practice.ownerScope):
    await rows(db,"SELECT state FROM core_operations WHERE test_only=? AND json_extract(state,'$.admin')=? ORDER BY rowid DESC",s.testOnly?1:0,s.admin);
  const tx=coreTxSetup(s);
  for(const row of sources){
    const prior=JSON.parse(row.state);
    for(const [reference,asset] of Object.entries(prior.transmissions?.media??{})){
      if(tx.media[reference]||!asset.type?.match(/^(audio|video)\//))continue;
      const ready=await get(db,"SELECT id FROM core_media_uploads WHERE id=? AND status='ready'",asset.id);
      if(ready)tx.media[reference]={...asset};
    }
  }
}
