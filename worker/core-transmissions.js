// Authored correspondence lives in the same CAS-protected operation aggregate as gameplay.
const coreReleaseEntry=id=>CORE_RELEASE.entries.find(e=>e.id===id);
async function coreCompeting(db,user){
  if(user.test||user.role!=='admin')return false;
  return Boolean(await get(db,`SELECT 1 FROM core_operations WHERE test_only=0 AND
    EXISTS(SELECT 1 FROM json_each(state,'$.members') WHERE key=?) LIMIT 1`,user.id));
}
function coreReferenceFor(s,n){
  const exact={'Operation open':'CORE-04','Confirm a mission':'CORE-05','Mission under review':'CORE-08',
    'Is this a mission?':'CORE-10','Mission caught':'CORE-14','Mission replacement request':'CORE-17',
    'Mission replaced':'CORE-23','Replacement redirected':'CORE-21','Decoy transmitted':'CORE-32',
    'Anonymous investigation':'CORE-30','Resupply':'CORE-37','Resupply complete':'CORE-37',
    'Operation paused':'CORE-39','Operation resumed':'CORE-40','Operation extended':'CORE-41',
    'Final verification open':'CORE-42','Operation debrief available':'CORE-44','Mission credit revised':'CORE-09','Suspicion reviewed':'CORE-09'};
  if(n.subject==='Mission decision')return s.claims[n.ref]?.actor===n.to&&s.claims[n.ref]?.status==='confirmed'?'CORE-07':'CORE-09';
  if(n.subject==='Suspicion response')return ({denied:'CORE-12',caught:'CORE-13',already:'CORE-15',disputed:'CORE-16'})[s.suspicions[n.ref]?.status]??'CORE-16';
  if(n.subject==='Replacement request resolved'){
    const item=s.incidents[n.ref];return item?.status==='blocked'?(item.target===n.to?'CORE-19':'CORE-20'):item?.status==='replaced'?'CORE-24':'CORE-26';
  }
  if(n.subject==='Mission replacement request'&&s.incidents[n.ref]?.redirected)return 'CORE-22';
  return exact[n.subject]??null;
}
const coreStory=CORE_RELEASE.entries.filter(e=>e.delivery_mode==='working_time_milestone').sort((a,b)=>a.working_percent-b.working_percent);
const coreEnrich={'CORE-02':'A01','CORE-34':'A03','CORE-36':'A04','CORE-42':'A06'};
const coreActionPages={'CORE-01':['Command Centre','join'],'CORE-02':['Personnel','loadout-preferences'],
  'CORE-03':['Protocols',''],'CORE-04':['Missions',''],'CORE-14':['Missions',''],'CORE-23':['Missions',''],
  'CORE-27':['Transmissions',''],'CORE-28':['Missions',''],'CORE-29':['Transmissions',''],
  'CORE-30':['Transmissions',''],'CORE-31':['Protocols','asset-DECOY'],'CORE-32':['Protocols','asset-DECOY'],
  'CORE-33':['Transmissions',''],'CORE-34':['Protocols','qualification'],'CORE-35':['Protocols','resupply-section'],
  'CORE-36':['Protocols','resupply-section'],'CORE-37':['Protocols','resupply-section'],'CORE-38':['Protocols',''],
  'CORE-39':['Command Centre',''],'CORE-40':['Missions',''],'CORE-41':['Command Centre',''],
  'CORE-42':['Command Centre','check-in'],'CORE-43':['Missions',''],'CORE-44':['Archive',''],'CORE-45':['Archive',''],
  'CORE-46':['Command Centre','']};
// These are concrete native functions/projections, not the editorial trigger strings.
const coreNativeBindings={
  'CORE-01':'member.invited / coreTransmissionSync', 'CORE-02':'member.enrolled / coreTransmissionSync',
  'CORE-03':'operation.started / coreTransmissionSync', 'CORE-04':'coreStart',
  'CORE-05':'coreCreateClaim / coreClaimView.respond', 'CORE-06':'coreClaimView.waiting',
  'CORE-07':'coreResolveClaim', 'CORE-08':'coreAnswerClaim / coreClaimView.status',
  'CORE-09':'coreAdminCommand.decideClaim / decideSuspicion / overturn',
  'CORE-10':'coreSuspect / corePlayerView.requests', 'CORE-11':'corePlayerView.requests (outgoing)',
  'CORE-12':'coreAnswerSuspicion.denied', 'CORE-13':'coreAnswerSuspicion.caught / decideSuspicion',
  'CORE-14':'coreApplyCatch', 'CORE-15':'coreAnswerSuspicion.already / requests',
  'CORE-16':'corePlayerView.requests.status / coreProjection.openSuspicions',
  'CORE-17':'corePlaceIncident / corePlayerView.interventions', 'CORE-18':'corePlayerView.interventions (outgoing)',
  'CORE-19':'coreCloseIncident.blocked (target)', 'CORE-20':'coreCloseIncident.blocked (actor)',
  'CORE-21':'coreRespond.DIVERT', 'CORE-22':'corePlaceIncident.redirected',
  'CORE-23':'coreReplace', 'CORE-24':'coreCloseIncident.replaced', 'CORE-25':'coreExpire.heldByClaim',
  'CORE-26':'coreCloseIncident.superseded / closed / withdrawn', 'CORE-27':'coreIntel.Exposure clue',
  'CORE-28':'coreAsset.REDEPLOY / coreReplace', 'CORE-29':'coreIntel.RECON clue',
  'CORE-30':'coreAsset.RECON anonymous notice', 'CORE-31':'asset.decoy.armed / coreTransmissionSync',
  'CORE-32':'coreAsset.RECON decoy-consumed notice', 'CORE-33':'coreIntel.TRACE result',
  'CORE-34':'coreTransmissionSync qualification eligibility', 'CORE-35':'resupply.qualification / coreTransmissionSync',
  'CORE-36':'coreTransmissionSync actual resupply sign-up eligibility', 'CORE-37':'coreResupply',
  'CORE-38':'resupply.exchanged / coreTransmissionSync', 'CORE-39':'coreAdminCommand.pause',
  'CORE-40':'coreResume', 'CORE-41':'coreAdminCommand.extend', 'CORE-42':'coreFreeze',
  'CORE-43':'coreAdminCommand.overturn / coreResume', 'CORE-44':'coreFinish verified winners',
  'CORE-45':'corePlayerView own slots / coreTransmissionSync', 'CORE-46':'member.withdrawn / coreTransmissionSync'
};

function coreTxSetup(s){
  return s.transmissions??={version:1,enabled:s.testOnly===true,decisions:{},media:{},templates:[],audit:[],revealEmbedded:false};
}
function coreTxAudit(s,actor,action,detail,at){
  coreTxSetup(s).audit.push({actor,action,detail,at});
}
function coreTxAction(reference,ref){
  const [page,focus]=coreActionPages[reference]??['Transmissions',ref??''];
  return {page,focus:focus||ref||'',label:'Open relevant record',filter:['CORE-27','CORE-29','CORE-33'].includes(reference)?'Intelligence':undefined};
}
function coreTxDecorate(s,n,reference,mediaRef=null){
  if(!reference)return n;
  n.reference=reference;
  n.action=coreTxAction(reference,n.ref);
  const source=coreReleaseEntry(mediaRef??coreEnrich[reference]);
  if(source){n.enrichment={id:source.id,sender:source.sender,body:source.body};n.mediaRef=source.id}
  const asset=coreTxSetup(s).media[n.mediaRef??reference];
  if(asset)n.attachments=[{...asset}]; // Immutable delivery snapshot; replacement affects future deliveries only.
  return n;
}
function coreTxSend(s,to,reference,occurrence,at,{body,subject,ref=null,ack=false,mediaRef=null}={}){
  const tx=coreTxSetup(s),key=[reference,occurrence,to].join(':');
  if(tx.decisions[key])return;
  const source=coreReleaseEntry(reference);
  requireValue(source,'Transmission reference unavailable.',404);
  const n={id:uuid(),to,type:'message',subject:subject??source.title,body:body??source.body,at,ref,read:null,ackRequired:ack,acknowledged:null,occurrence};
  coreTxDecorate(s,n,reference,mediaRef);
  s.notices.push(n);tx.decisions[key]={reference,to,occurrence,status:'delivered',at,notice:n.id,reason:'Authoritative operation state committed.'};
  return n;
}
function coreTxSkip(s,to,reference,reason,at){
  const tx=coreTxSetup(s),key=[reference,'story',to].join(':');
  tx.decisions[key]??={reference,to,occurrence:'story',status:'skipped',at,reason};
}
function coreElapsed(s,from,to){
  return Math.max(0,coreWorking(s.calendar,from,to)-s.pauses.reduce((sum,p)=>sum+coreWorking(s.calendar,Math.max(from,p.start),Math.min(to,p.end??to)),0));
}
function coreStoryDue(s,entry){
  const duration=coreElapsed(s,s.starts,s.ends)*entry.working_percent/100;
  let due=coreAddWorking(s.calendar,s.starts,duration);
  for(const pause of s.pauses){
    if(pause.start>=due)break;
    if(pause.end==null)return null;
    due=coreAddWorking(s.calendar,due,coreWorking(s.calendar,pause.start,pause.end));
  }
  if(!coreWorking(s.calendar,due,due+1))due=coreAddWorking(s.calendar,due,1);
  return Math.ceil(due);
}
function coreTxNextDue(s){
  const tx=s.transmissions;
  if(!tx?.enabled||s.phase!=='active')return [];
  const players=Object.values(s.members).filter(a=>a.state==='enrolled');
  return coreStory.filter(e=>players.some(a=>!tx.decisions[[e.id,'story',a.id].join(':')]))
    .map(e=>coreStoryDue(s,e)).filter(Number.isFinite).map(due=>due<=(tx.checkedAt??0)?coreAddWorking(s.calendar,tx.checkedAt,1):due);
}
function coreTransmissionSync(s,ctx){
  const tx=coreTxSetup(s);
  if(!tx.enabled)return;
  const before=JSON.stringify([s.notices.length,tx.decisions,tx.templates]);
  const at=ctx.at,players=Object.values(s.members);
  tx.checkedAt=at;
  for(const a of players){
    if(a.state==='invited'&&['enrolment','validated'].includes(s.phase))
      coreTxSend(s,a.id,'CORE-01','invitation',at);
    if(a.state!=='enrolled')continue;
    if(['enrolment','validated'].includes(s.phase))
      coreTxSend(s,a.id,'CORE-02','preferences',at,{body:'Choose your preferred Operational Protocols before operation authorisation. The deadline and current availability appear in Personnel.'});
    const signUp=['enrolment','validated','scheduled','active'].includes(s.phase)&&!s.resupply.closed&&!s.resupply.cancelled&&at<s.resupply.at;
    if(signUp)coreTxSend(s,a.id,'CORE-36','resupply',at,{body:'Choose your optional resupply preferences before '+new Date(s.resupply.at).toISOString()+'. The terminal shows the current deadline in SAST.'});
    if(signUp&&a.resupply&&s.resupply.qualification&&!a.qualified&&(a.qualifyAttempts??0)<3)
      coreTxSend(s,a.id,'CORE-34','qualification',at);
  }
  for(const event of ctx.events){
    if(event.type==='operation.started')for(const a of players.filter(a=>a.state==='enrolled')){
      coreTxSend(s,a.id,'CORE-03','allocation',at);
      coreTxSend(s,a.id,'A02','activation',at);
    }
    if(event.type==='asset.decoy.armed')coreTxSend(s,ctx.actor,'CORE-31',String(at),at);
    if(event.type==='resupply.qualification'&&event.detail.success)coreTxSend(s,ctx.actor,'CORE-35','qualification',at);
    if(event.type==='resupply.exchanged')coreTxSend(s,ctx.actor,'CORE-38','exchange',at);
    if(event.type==='member.withdrawn')coreTxSend(s,ctx.actor,'CORE-46','withdrawal',at,{body:'You withdrew from this operation. Your existing private record is retained; new gameplay requests are closed.'});
  }
  for(const a of players.filter(a=>a.state==='enrolled')){
    const pending=coreStory.filter(e=>!tx.decisions[[e.id,'story',a.id].join(':')]);
    if(['verification','debrief','archived'].includes(s.phase)){
      for(const e of pending)coreTxSkip(s,a.id,e.id,'Competitive play closed before this story could be issued.',at);
    }else if(s.phase==='active'&&corePlayableAt(s,at)){
      const due=pending.filter(e=>coreStoryDue(s,e)<=at);
      const latest=due.at(-1);
      for(const e of due.slice(0,-1))coreTxSkip(s,a.id,e.id,'Superseded by a later milestone after delayed processing; no story backfill burst.',at);
      if(latest)coreTxSend(s,a.id,latest.id,'story',at);
    }
  }
  // A provisional victory cannot enter this branch: only the committed debrief can select an ending.
  if(['debrief','archived'].includes(s.phase))for(const a of players.filter(a=>a.state==='enrolled')){
    const ending=s.winners.length>1?'A07':s.winners.length===1?'012':s.freeze?.reason==='scheduled conclusion'?'016':'A08';
    const key=['operation_closing','locked',a.id].join(':');
    if(!tx.decisions[key]){
      const n=s.notices.find(n=>n.to===a.id&&n.reference==='CORE-44'&&!n.resultReference);
      if(n){
        n.resultReference=ending;n.body+='\n\n'+coreReleaseEntry(ending).body;
        coreTxDecorate(s,n,'CORE-44',ending);
        n.mediaRef=ending;const asset=tx.media[ending];if(asset)n.attachments=[{...asset}];
        tx.decisions[key]={reference:ending,to:a.id,status:'delivered',at,notice:n.id,reason:'Final verified result locked.'};
      }else{
        const notice=coreTxSend(s,a.id,ending,'locked',at);
        tx.decisions[key]={reference:ending,to:a.id,status:'delivered',at,notice:notice?.id,reason:'Final verified result locked.'};
      }
    }
    if(tx.revealEmbedded)coreTxSkip(s,a.id,'027','Revelation already embedded in the approved closing media.',at);
    else coreTxSend(s,a.id,'027','story',at+1);
    coreTxSend(s,a.id,'CORE-45','service-record',at+2);
  }
  for(const template of tx.templates){
    if(template.status!=='scheduled')continue;
    if(['debrief','archived'].includes(s.phase)&&!template.post){template.status='cancelled';template.reason='Operation concluded.';continue}
    if(s.phase==='paused'||(template.trigger?!ctx.events.some(e=>e.type===template.trigger):template.at>at))continue;
    const recipients=template.people.filter(id=>coreMember(s,id));
    if(!recipients.length){template.status='skipped';template.reason='No eligible recipients.';continue}
    for(const to of recipients)coreTxCustomSend(s,template,to,at);
    template.status='delivered';template.reason='Scheduled recipients committed.';
  }
  if(before!==JSON.stringify([s.notices.length,tx.decisions,tx.templates]))coreEmit(ctx,'transmission.synchronised');
}
function coreTxCustomSend(s,template,to,at){
  const tx=coreTxSetup(s),key=['custom',template.id,to].join(':');
  if(tx.decisions[key])return;
  const n={id:uuid(),to,type:'message',subject:template.title,body:template.body,at,ref:null,read:null,
    reference:template.reference??'MANUAL',ackRequired:template.ack,acknowledged:null,attachments:template.attachments??[]};
  s.notices.push(n);tx.decisions[key]={reference:n.reference,to,status:'delivered',at,notice:n.id,reason:'Authorised manual or scheduled correspondence.'};
}
function coreTxCommand(s,user,input,at,ctx){
  coreAdminOnly(s,user);
  requireValue(user.id===s.admin,'Operation administration required.',403);
  const tx=coreTxSetup(s);
  switch(input.action){
    case 'retryDelivery':break;
    case 'sequence':
      requireValue(s.testOnly,'Real-player transmission activation is disabled.',409);
      requireValue(input.enabled===true||input.enabled===false,'Choose sequence state.');
      tx.enabled=input.enabled;break;
    case 'revealEmbedded':
      coreMutableSetup(s);tx.revealEmbedded=input.enabled===true;break;
    case 'saveCorrespondence':{
      const id=coreId(input.id)||uuid(),old=tx.templates.find(t=>t.id===id);
      requireValue(!old||['draft','cancelled'].includes(old.status),'Duplicate delivered or active correspondence before editing.',409);
      const people=Array.isArray(input.people)?[...new Set(input.people)]:[];
      requireValue(people.length&&people.every(id=>coreMember(s,id)),'Choose current enrolled recipients.');
      const trigger=str(input.trigger,50);requireValue(!trigger||['operation.started','operation.verification','operation.completed','resupply.closed'].includes(trigger),'Choose an implemented gameplay trigger.');
      const template={id,trigger,attachments:input.verifiedAttachments??[],title:required(input.title,150,'Title'),body:required(input.body,12000,'Correspondence'),people,
        ack:input.ack===true,post:input.post===true,at:input.at?coreMoment(input.at):null,status:'draft'};
      if(old)Object.assign(old,template);else tx.templates.push(template);
      break;
    }
    case 'scheduleCorrespondence':{
      requireValue(s.testOnly,'Real-player delivery is disabled.',409);
      const t=tx.templates.find(t=>t.id===input.id);requireValue(t?.status==='draft'&&(t.at>at||t.trigger),'Choose a draft with a future delivery date.',409);
      t.status='scheduled';break;
    }
    case 'cancelCorrespondence':{
      const t=tx.templates.find(t=>t.id===input.id);requireValue(t&&['draft','scheduled'].includes(t.status),'Pending correspondence unavailable.',409);
      t.status='cancelled';t.reason=required(input.reason,400,'Cancellation reason');break;
    }
    case 'sendCorrespondence':{
      requireValue(s.testOnly,'Real-player delivery is disabled.',409);
      const t=tx.templates.find(t=>t.id===input.id);requireValue(t?.status==='draft'&&input.confirm==='ISSUE','Confirm a draft with ISSUE.',409);
      requireValue(!['debrief','archived'].includes(s.phase)||t.post,'Enable post-operation correspondence for a closed operation.',409);
      for(const to of t.people.filter(id=>coreMember(s,id)))coreTxCustomSend(s,t,to,at);
      t.status='delivered';break;
    }
    case 'associateMedia':{
      const asset=input.verifiedAsset;
      requireValue(asset&&coreReleaseEntry(asset.reference),'Verified media required.',409);
      if(['005B','020B','009B'].includes(asset.reference))requireValue(input.approved===true,'Verify document copy and official insignia before association.',409);
      tx.media[asset.reference]=asset;
      let filled=0;
      for(const note of s.notices)if(!note.attachments?.length&&(note.mediaRef??note.reference)===asset.reference){
        note.attachments=[{...asset}];filled++;
      }
      coreTxAudit(s,user.id,'media.emptyAttachmentsFilled',{reference:asset.reference,filled},at);break;
    }
    default:throw error(404,'Transmission control unavailable.');
  }
  coreTxAudit(s,user.id,input.action,{id:input.id??null},at);
  coreEmit(ctx,'transmission.'+input.action);
  return 'Transmission configuration saved.';
}
const coreTxActions=new Set(['retryDelivery','sequence','revealEmbedded','saveCorrespondence','scheduleCorrespondence','cancelCorrespondence','sendCorrespondence','associateMedia']);


function coreTxTimelineState(s,entry,tx,at){
  const players=Object.values(s.members).filter(a=>a.state==='enrolled');
  const records=players.map(a=>tx.decisions[[entry.id,'story',a.id].join(':')]);
  if(players.length&&records.every(d=>d?.status==='delivered'))return 'delivered';
  if(players.length&&records.every(Boolean))return 'skipped';
  if(!tx.enabled||s.phase==='paused')return 'deferred';
  if(['verification','debrief','archived'].includes(s.phase))return 'cancelled';
  return s.phase==='active'&&coreStoryDue(s,entry)<=at?'eligible':'scheduled';
}

function coreTxDashboard(s,at){
  const tx=coreTxSetup(s);
  return {enabled:tx.enabled,revealEmbedded:tx.revealEmbedded,media:tx.media,templates:tx.templates,audit:tx.audit.toReversed(),
    library:CORE_RELEASE.entries.map(e=>({id:e.id,title:e.title,body:e.body,sender:e.sender,disposition:e.release_disposition,
      binding:coreNativeBindings[e.id]??(e.canonical_reference?coreNativeBindings[e.canonical_reference]:null)??e.delivery_mode??'Preserved; no separate delivery',
      mediaFilename:e.media_filename,documentHold:e.attachment_status,percent:e.working_percent})),
    timeline:coreStory.map(e=>({id:e.id,title:e.title,due:coreStoryDue(s,e),percent:e.working_percent,
      status:coreTxTimelineState(s,e,tx,at)})),
    decisions:Object.values(tx.decisions).map(d=>({...d,recipient:coreLabel(s,d.to)})),
    deliveries:[...s.notices,...s.intel.map(i=>({...i,subject:i.type}))].map(n=>({id:n.id,reference:n.resultReference??n.reference,recipient:coreLabel(s,n.to),to:n.to,
      at:n.at,read:n.read,acknowledged:n.acknowledged,subject:n.subject})),
    missing:CORE_RELEASE.entries.filter(e=>e.media_filename||e.attachment_candidate).filter(e=>!tx.media[e.id]).map(e=>({id:e.id,filename:e.media_filename??e.attachment_candidate,hold:!!e.attachment_candidate}))};
}
