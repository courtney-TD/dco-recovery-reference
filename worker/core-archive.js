// Private BLACKBIRD register. Never include this file in terminal.js.
const CORE_ARCHIVE_RECORDS=[{"id":"ARC-003","reference":"CI/63/041","title":"Original exercise authorisation","date":"November 1963","department":"Office of the Chief of Intelligence","classification":"SECRET","category":"shared","transmission":"A02","prerequisite":null,"pages":[{"number":1,"filename":"ARC-003-01.png","figmaNode":"2:3","kind":"document"},{"number":2,"filename":"ARC-003-02.png","figmaNode":"20:3","kind":"exhibit"}]},{"id":"ARC-004","reference":"CI/63/041-R","title":"Preliminary security findings","date":"November 1963","department":"Departmental Security Review","classification":"SECRET","category":"shared","transmission":"004","prerequisite":null,"pages":[{"number":1,"filename":"ARC-004-01.png","figmaNode":"2:39","kind":"document"},{"number":2,"filename":"ARC-004-02.png","figmaNode":"20:19","kind":"exhibit"}]},{"id":"ARC-005","reference":"SC/93/028","title":"Selection committee proceedings","date":"1993","department":"Selection Committee Secretariat","classification":"SECRET","category":"shared","transmission":"005B","prerequisite":null,"pages":[{"number":1,"filename":"ARC-005-01.png","figmaNode":"2:78","kind":"document"}]},{"id":"ARC-006","reference":"SEC-026/A","title":"Archive access audit","date":"1993","department":"Office of Internal Security","classification":"SECRET","category":"shared","transmission":"020B","prerequisite":null,"pages":[{"number":1,"filename":"ARC-006-01.png","figmaNode":"2:119","kind":"document"}]},{"id":"ARC-010","reference":"CI/87/063","title":"Records retention instruction","date":"1987","department":"Office of the Chief of Intelligence","classification":"SECRET","category":"shared","transmission":"020B","prerequisite":null,"pages":[{"number":1,"filename":"ARC-010-01.png","figmaNode":"11:95","kind":"document"}]},{"id":"ARC-007","reference":"SI/93/022","title":"Recording handling instruction","date":"1993","department":"Signals Intelligence","classification":"SECRET","category":"shared","transmission":"022B","prerequisite":null,"pages":[{"number":1,"filename":"ARC-007-01.png","figmaNode":"11:3","kind":"document"},{"number":2,"filename":"ARC-007-02.png","figmaNode":"20:35","kind":"exhibit"}]},{"id":"ARC-012","reference":"CI/64","title":"Founding recommendation","date":"January 1964","department":"Office of the Chief of Intelligence","classification":"SECRET","category":"shared","transmission":"027","prerequisite":null,"pages":[{"number":1,"filename":"ARC-012-01.png","figmaNode":"11:151","kind":"document"}]},{"id":"ARC-019","reference":"TS/93/041","title":"Maintenance exception report","date":"1993","department":"Technical Services","classification":"SECRET","category":"hidden","transmission":null,"prerequisite":"ARC-006","pages":[{"number":1,"filename":"ARC-019-01.png","figmaNode":"15:3","kind":"document"},{"number":2,"filename":"ARC-019-02.png","figmaNode":"20:51","kind":"exhibit"}]},{"id":"ARC-020","reference":"AR/87/116","title":"Disposal certificate","date":"1987","department":"Directorate Archives","classification":"SECRET","category":"hidden","transmission":null,"prerequisite":"ARC-019","pages":[{"number":1,"filename":"ARC-020-01.png","figmaNode":"15:33","kind":"document"},{"number":2,"filename":"ARC-020-02.png","figmaNode":"19:7","kind":"exhibit"}]},{"id":"ARC-021","reference":"AR/87/116-A","title":"Personal routing slip","date":"1987","department":"Directorate Archives","classification":"SECRET","category":"hidden","transmission":null,"prerequisite":"ARC-020","pages":[{"number":1,"filename":"ARC-021-01.png","figmaNode":"15:69","kind":"document"}]},{"id":"ARC-022","reference":"D/63/04","title":"Supplementary accession record","date":"1987–1993","department":"Directorate Archives","classification":"SECRET","category":"hidden","transmission":null,"prerequisite":"ARC-021","pages":[{"number":1,"filename":"ARC-022-01.png","figmaNode":"15:74","kind":"document"}]},{"id":"ARC-008","reference":"FR/74/018","title":"Historical candidate assessment","date":"1974","department":"Field Recruitment","classification":"CONFIDENTIAL","category":"optional","transmission":null,"prerequisite":"ARC-004","pages":[{"number":1,"filename":"ARC-008-01.png","figmaNode":"11:34","kind":"document"}]},{"id":"ARC-017","reference":"AS/214/09","title":"Missing kettle incident","date":"6 October 1989","department":"Administrative Services","classification":"INTERNAL","category":"optional","transmission":null,"prerequisite":"ARC-006","pages":[{"number":1,"filename":"ARC-017-01.png","figmaNode":"25:88","kind":"document"}]}];
const archiveRecord=id=>CORE_ARCHIVE_RECORDS.find(r=>r.id===id);
const archiveNormal=value=>String(value??'').trim().toUpperCase().replace(/[\s\-–—_]/g,'');
const archiveState=s=>s.classifiedArchive??={enabled:false,records:{},discoveries:{},read:{},limits:{},manual:{},audit:[]};
const archiveControl=(s,user)=>s.admin===user.id&&!user.platformCompeting&&(!coreCombinedController(s,user)||user.coreControlView===true);
const archiveMember=(s,user)=>Object.hasOwn(s.members,user.id)&&['enrolled','withdrawn'].includes(s.members[user.id].state);
const archiveActive=s=>s.classifiedArchive?.enabled===true;
const archiveConfig=(s,r)=>s.classifiedArchive?.records?.[r.id]??{};
const archiveReady=(s,r)=>r.pages.every(p=>archiveConfig(s,r).pages?.[p.number]?.key);
const archivePublishedPages=(s,r)=>{
  const cfg=archiveConfig(s,r);
  return cfg.publishedPages??(cfg.status==='published'?cfg.pages:undefined);
};
const archivePublished=(s,r)=>{
  const cfg=archiveConfig(s,r),pages=archivePublishedPages(s,r);
  return ['published','review'].includes(cfg.status)&&r.pages.every(p=>pages?.[p.number]?.key);
};
const archiveProgress=['004','005B','020B','022B','008B','009B','011B'];
function archiveDelivered(s,user,ref){
  const tx=s.transmissions;
  if(!tx)return false;
  const notices=s.notices??[];
  const delivered=reference=>notices.some(n=>n.to===user.id&&n.reference===reference)||
    Object.values(tx.decisions??{}).some(d=>d.to===user.id&&d.reference===reference&&d.status==='delivered');
  // A later delivered milestone safely backfills earlier archive records; the
  // finale remains gated on the actual revelation (including the approved embedded ending).
  const final=delivered('027')||(tx.revealEmbedded===true&&['debrief','archived'].includes(s.phase)&&
    tx.decisions?.['operation_closing:locked:'+user.id]?.status==='delivered');
  if(ref==='027')return final;
  if(ref==='A02')return delivered('A02')||final||archiveProgress.some(delivered);
  const i=archiveProgress.indexOf(ref);
  return delivered(ref)||final||(i>=0&&archiveProgress.slice(i+1).some(delivered));
}
function archiveCanRead(s,user,r){
  if(!archiveActive(s)||!archiveMember(s,user)||!r||!archivePublished(s,r))return false;
  if(r.category==='shared')return archiveDelivered(s,user,r.transmission)||
    (r.id!=='ARC-012'&&!!s.classifiedArchive?.manual?.[r.id]?.[user.id]);
  return !!s.classifiedArchive?.discoveries?.[user.id]?.[r.id];
}
function archiveSummary(s,user,r,control=false){
  const cfg=archiveConfig(s,r),pages=control?cfg.pages:archivePublishedPages(s,r);
  const clues=control?[]:[
    ...(r.id==='ARC-004'?['Cross-index entry: FR/74/018 — subsequent recruitment assessment.']:[]),
    ...(r.id==='ARC-006'?['Administrative cross-index: AS/214/09 — outstanding departmental property record.']:[])
  ];
  return {id:r.id,reference:r.reference,title:cfg.title??r.title,date:cfg.date??r.date,department:cfg.department??r.department,
    classification:cfg.classification??r.classification,category:r.category,read:!!s.classifiedArchive?.read?.[user.id]?.[r.id],clues,
    transmission:r.transmission,
    pages:r.pages.map(p=>({number:p.number,filename:control?p.filename:undefined,kind:p.kind,...(p.kind==='exhibit'?({"ARC-003":{title:'Directorate facility photograph',type:'Photograph'},"ARC-004":{title:'Personnel photograph',type:'Photograph'},"ARC-007":{title:'Intercepted cassette',type:'Recovered object'},"ARC-019":{title:'Archive equipment photograph',type:'Photograph'},"ARC-020":{title:'Retained package photograph',type:'Photograph'}}[r.id]??{}):{}),ready:!!pages?.[p.number]?.key})),
    ...(control?{status:cfg.status??'draft',transmission:r.transmission,prerequisite:r.prerequisite,ready:archiveReady(s,r),published:archivePublished(s,r),version:cfg.version??0,
      discoveries:Object.values(s.classifiedArchive?.discoveries??{}).filter(x=>x[r.id]).length}: {})};
}
function archiveProjection(s,user,control=false){
  if(control)return {enabled:archiveActive(s),records:CORE_ARCHIVE_RECORDS.map(r=>archiveSummary(s,user,r,true)),
    recipients:Object.values(s.members).filter(m=>['enrolled','withdrawn'].includes(m.state)).map(m=>({id:m.id,codename:m.codename,
      accessible:CORE_ARCHIVE_RECORDS.filter(r=>archiveCanRead(s,{id:m.id},r)).map(r=>r.id)})),
    audit:(s.classifiedArchive?.audit??[]).slice(-30).reverse()};
  return {enabled:archiveActive(s),records:CORE_ARCHIVE_RECORDS.filter(r=>archiveCanRead(s,user,r)).map(r=>archiveSummary(s,user,r))};
}
const archiveActions=new Set(['archiveSearch','archiveRead','archiveEnable','archivePublish','archiveWithdraw','archiveRelease','archiveTitle','archivePublishAll']);
function archiveAudit(s,ctx,action,id){const a=archiveState(s);a.audit.push({at:ctx.at,actor:ctx.actor,action,id});a.audit=a.audit.slice(-200);coreEmit(ctx,'archive.'+action,{id})}
function archiveCommand(s,user,input,ctx){
  const a=archiveState(s),action=input.action,r=archiveRecord(input.id);
  if(action==='archiveSearch'){
    requireValue(archiveActive(s)&&archiveMember(s,user),'Archive unavailable.',404);
    const previous=a.limits[user.id]??{since:0,count:0};
    const limit=ctx.at-previous.since>=60000?{since:ctx.at,count:0}:previous;
    if(limit.count>=12)return {message:'Archive query limit reached. Retry shortly.'};
    limit.count++;a.limits[user.id]=limit;
    const q=String(input.query??'').slice(0,100),normalized=archiveNormal(q);
    const existing=CORE_ARCHIVE_RECORDS.find(d=>archiveCanRead(s,user,d)&&archiveNormal(d.reference)===normalized);
    if(existing)return {message:'Record available.',record:existing.id};
    const found=CORE_ARCHIVE_RECORDS.find(d=>d.category!=='shared'&&archiveNormal(d.reference)===normalized);
    if(found&&archivePublished(s,found)&&s.members[user.id].state==='enrolled'&&archiveCanRead(s,user,archiveRecord(found.prerequisite))){
      const mine=a.discoveries[user.id]??={};mine[found.id]??=ctx.at;
      coreEmit(ctx,'archive.discovery',{id:found.id});return {message:'Record recovered.',record:found.id};
    }
    return {message:'No accessible record matches that reference.'};
  }
  if(action==='archiveRead'){
    requireValue(archiveCanRead(s,user,r),'Archive record unavailable.',404);
    (a.read[user.id]??={})[r.id]=ctx.at;return {message:'Record opened.'};
  }
  requireValue(archiveControl(s,user),'Operation administration required.',403);
  if(action==='archiveEnable'){const enabled=input.enabled===true||input.enabled==='1';requireValue(!enabled||s.testOnly===true,'Real-player archive activation is disabled for this release.',409);a.enabled=enabled;archiveAudit(s,ctx,a.enabled?'enabled':'disabled','');return {message:a.enabled?'Archive enabled for this operation.':'Archive suspended for this operation.'}}
  if(action==='archivePublishAll'){
    requireValue(CORE_ARCHIVE_RECORDS.every(d=>archiveReady(s,d)),'Upload every approved page before publishing the collection.',409);
    for(const d of CORE_ARCHIVE_RECORDS){const config=a.records[d.id];if(config.status!=='published'){archivePublishVersion(config,ctx.at);archiveAudit(s,ctx,'publish',d.id)}}
    return {message:'Reviewed archive collection published. Individual release rules remain in force.'};
  }
  requireValue(r,'Archive record unavailable.',404);
  const cfg=a.records[r.id]??={pages:{},status:'draft'};
  if(action==='archivePublish'){requireValue(archiveReady(s,r),'Upload every approved page first.',409);archivePublishVersion(cfg,ctx.at)}
  else if(action==='archiveWithdraw'){cfg.status='withdrawn'}
  else if(action==='archiveTitle'){
    const title=String(input.title??'').trim(),date=String(input.date??r.date).trim(),department=String(input.department??r.department).trim(),classification=String(input.classification??r.classification);
    requireValue(title.length>0&&title.length<=120&&date.length>0&&date.length<=60&&department.length>0&&department.length<=100,'Enter valid record metadata.');
    requireValue(['SECRET','CONFIDENTIAL','INTERNAL','RESTRICTED','TOP SECRET'].includes(classification),'Choose a valid classification.');
    Object.assign(cfg,{title,date,department,classification});
  }
  else if(action==='archiveRelease'){
    requireValue(r.category==='shared'&&r.id!=='ARC-012'&&archivePublished(s,r),'This record cannot be released manually.',409);
    const people=a.manual[r.id]??={};for(const m of Object.values(s.members).filter(m=>m.state==='enrolled'))people[m.id]??=ctx.at;
  }else throw error(404,'Archive action unavailable.');
  archiveAudit(s,ctx,action.slice(7).toLowerCase(),r.id);
  return {message:'Archive record updated.'};
}
function archivePublishVersion(cfg,at){
  if(cfg.status==='published'&&cfg.publishedPages)return;
  if(cfg.publishedPages){(cfg.history??=[]).push({version:cfg.version??1,at:cfg.publishedAt,pages:cfg.publishedPages})}
  cfg.publishedPages=Object.fromEntries(Object.entries(cfg.pages).map(([number,page])=>[number,{...page}]));
  cfg.version=(cfg.version??0)+1;cfg.publishedAt=at;cfg.status='published';
}
async function archiveAPI(request,env,user,row,url){
  const s=coreParse(row),r=archiveRecord(url.searchParams.get('id')),number=Number(url.searchParams.get('page'));
  requireValue(r&&Number.isInteger(number)&&r.pages.some(p=>p.number===number),'Archive record unavailable.',404);
  const control=archiveControl(s,user),cfg=archiveConfig(s,r);
  if(['GET','HEAD'].includes(request.method)){
    requireValue(control||archiveCanRead(s,user,r),'Archive record unavailable.',404);
    const asset=(control?cfg.pages:archivePublishedPages(s,r))?.[number];requireValue(asset?.key,'Archive page unavailable.',404);
    const obj=await env.BUCKET?.get(asset.key);requireValue(obj,'Archive page unavailable.',404);
    return response(request.method==='HEAD'?null:obj.body,asset.type,200,{'Cache-Control':'private, no-store','Content-Length':String(asset.bytes),'X-Content-Type-Options':'nosniff'});
  }
  requireValue(control,'Operation administration required.',403);
  requireValue(request.method==='PUT','Archive action unavailable.',404);
  requireValue(env.BUCKET?.put,'Private document storage unavailable.',503);
  requireValue(request.headers.get('content-type')?.split(';')[0]==='image/png','Upload a flattened PNG page.',415);
  const bytes=await coreReadChunk(request,12*1024*1024);
  requireValue(bytes.length>=24&&[137,80,78,71,13,10,26,10].every((b,i)=>bytes[i]===b),'Upload a valid flattened PNG page.',415);
  const h=coreSHA256();h.update(bytes);const sha256=h.finish();
  const key='classified-archive/'+uuid();
  await env.BUCKET.put(key,bytes,{httpMetadata:{contentType:'image/png'}});
  let saved=false;
  try{
    for(let attempt=0;attempt<8;attempt++){
      const current=coreParse(row);requireValue(archiveControl(current,user),'Operation administration required.',403);
      const a=archiveState(current),record=a.records[r.id]??={pages:{},status:'draft'};
      const old=record.pages[number];
      if(record.status==='published'&&!record.publishedPages)record.publishedPages=Object.fromEntries(Object.entries(record.pages).map(([n,p])=>[n,{...p}]));
      if(old?.key===record.publishedPages?.[number]?.key||!old?.key){}else{(record.supersededDrafts??=[]).push(old)}
      record.pages[number]={key,type:'image/png',bytes:bytes.length,sha256,version:(old?.version??0)+1};
      // Preserve the currently authorised copy until the replacement passes review.
      record.status=['published','review'].includes(record.status)?'review':'draft';
      const ctx={actor:user.id,at:Date.now(),events:[]};archiveAudit(current,ctx,'upload',r.id);
      if(await coreStore(env.DB,row,current,ctx,null,user)){saved=true;return json({id:r.id,page:number,sha256})}
      row=await coreGetScoped(env.DB,user,row.id);
    }
    throw error(409,'Archive changed while uploading. Retry.');
  }finally{if(!saved)await env.BUCKET.delete(key).catch(()=>{})}
}
