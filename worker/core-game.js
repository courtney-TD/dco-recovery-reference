function coreNew(id, actor, name, input, testOnly=true) {
  const calendar = coreCalendarInput(input,testOnly);
  const starts = coreMoment(input.starts);
  const ends = coreMoment(input.ends);
  const resupplyAt = coreMoment(input.resupplyAt);
  requireValue(ends > starts && ends-starts <= 31*CORE_DAY && coreWorking(calendar,starts,ends) >= 19*CORE_HOUR,
    'Provide at least 19 working hours within a 31-day operation.');
  requireValue(resupplyAt>starts && resupplyAt<coreSubtractWorking(calendar,ends,2*CORE_HOUR) &&
    coreWorking(calendar,resupplyAt,resupplyAt+1)>0,'Set resupply inside the working calendar before the closing buffer.');
  const supplement = input.supplement ?? ['RECON','COUNTER','REDEPLOY'];
  requireValue(Array.isArray(supplement) && supplement.length===3 && supplement.every(x=>CORE_ASSETS.includes(x)),
    'Choose three supplemental assets.');
  return {
    id,name,admin:actor,seed:random(24),ruleset:CORE_RULESET,phase:'draft',testOnly,
    starts,ends,calendar,pauses:[],members:{},catalogue:[],slots:{},claims:{},suspicions:{},incidents:{},
    intel:[],notices:[],messages:[],checks:{},inventory:{},pool:{},order:[],
    resupply:{at:resupplyAt,exchangeUntil:Math.min(coreAddWorking(calendar,resupplyAt,8*CORE_HOUR),ends),supplement,closed:false},
    freeze:null,winners:[],offlineCheck:null
  };
}

const coreMember = (s,id) => s.members[id]?.state==='enrolled' ? s.members[id] : null;
const coreOther = (s,id,target) => {
  const member=target!==id&&coreMember(s,target);
  requireValue(member,'Choose another enrolled operative.',404);
  return member;
};
const coreLabel = (s,id) => s.members[id]?.codename ?? 'Mission Control';
const coreMission = (s,id) => s.catalogue.find(m=>m.id===id);
const coreCurrent = slot => slot.versions.at(-1);
const coreScore = (s,id) => Object.values(s.slots).filter(slot=>slot.owner===id&&slot.credit);
const coreLiveClaims = (s,slot) => Object.values(s.claims).filter(c=>c.slot===slot&&['pending','disputed'].includes(c.status));
const corePendingIntervention=(s,slot)=>Object.values(s.incidents).find(item=>item.slot===slot&&item.status==='pending');
const coreHeld=(s,id,type)=>s.inventory[id]?.[type]==='held';
const coreStateOpen=s=>s.phase==='active'||s.phase==='verification';
const coreCheckActive=(s,at)=>requireValue(s.phase==='active'&&corePlayableAt(s,at),'Competitive actions are available during operation working hours.',409);
const coreSlot=(s,actor,id)=>{
  const slot=s.slots[id];
  requireValue(slot?.owner===actor,'Mission unavailable.',404);
  return slot;
};
const coreTimeCheck=(s,value,at)=>{
  const time=coreMoment(value ?? at);
  requireValue(time<=at && corePlayableAt(s,time) && (!s.freeze || time<s.freeze.at),'Choose a time during the operation before its close.',409);
  return time;
};
const coreRevision=(slot,time)=>slot.versions.find(x=>x.since<=time&&(x.until==null||x.until>time));
function coreNotice(s, to, type, subject, body, at, ref=null, reference=null) {
  const n={id:uuid(),to,type,subject,body,at,ref,read:null};
  if(typeof coreReferenceFor==='function')coreTxDecorate(s,n,reference??coreReferenceFor(s,n));
  s.notices.push(n);
}
function coreNotifyRoster(s, subject, body, at, reference=null) {
  for (const member of Object.values(s.members)) {
    if (member.state==='enrolled') coreNotice(s,member.id,'message',subject,body,at,null,reference);
  }
}
const coreEmit=(ctx,type,detail={})=>ctx.events.push({type,detail});
const coreSpend=(s,id,type)=>{requireValue(coreHeld(s,id,type),'You do not hold that available asset.',409);s.inventory[id][type]='spent'};
const coreHoldings=(s,id)=>Object.entries(s.inventory[id]??{}).filter(([,status])=>status==='held'||status==='armed');
const coreStockTypes=(s,id,pool=s.pool)=>CORE_ASSETS.filter(type=>pool[type]>0 && !coreHoldings(s,id).some(([t])=>t===type));
const coreSetExposure=(s,id,mission)=>{const key=coreObjKey(mission.objective);if(!s.members[id].exposed.includes(key))s.members[id].exposed.push(key)};

function coreStart(s, at, ctx) {
  const {players,hand}=coreAllocate(s);
  const draft=coreDraftChoices(s,players);
  s.order=draft.order;
  s.pool=draft.pool;
  for (const a of players) {
    s.inventory[a.id]=Object.fromEntries(draft.picked[a.id].map(type=>[type,'held']));
    hand[a.id].sort((x,y)=>Object.keys(CORE_MIX).indexOf(x.difficulty)-Object.keys(CORE_MIX).indexOf(y.difficulty));
    hand[a.id].forEach((mission,i)=>{
      const id=uuid();
      s.slots[id]={id,owner:a.id,position:i+1,credit:null,catch:null,
        versions:[{mission:mission.id,since:at,until:null}],disabled:false};
      coreSetExposure(s,a.id,mission);
    });
  }
  s.phase='active';
  coreNotifyRoster(s,'Operation open','Read your private missions and starting protocols in Command Centre.',at);
  coreEmit(ctx,'operation.started');
}

function coreCreateClaim(s,actor,input,at,ctx) {
  requireValue(coreStateOpen(s),'Mission reports are closed.',409);
  const slot=coreSlot(s,actor,input.slot);
  requireValue(!slot.credit && !slot.disabled && !coreLiveClaims(s,slot.id).length,'This slot already has a submitted result.',409);
  const actual=coreTimeCheck(s,input.actual,at);
  const version=coreRevision(slot,actual);
  requireValue(version && version.mission===input.revision,'This mission was not assigned to you at that time. Choose the correct mission revision.',409);
  requireValue(!slot.catch||actual<slot.catch.actual,'The mission was already caught by then.',409);
  const mission=coreMission(s,version.mission);
  requireValue(Array.isArray(input.witnesses)&&input.witnesses.length===mission.target_count &&
    new Set(input.witnesses).size===mission.target_count,'Select the required number of different witnesses.');
  if (slot.rejected && slot.rejected===mission.id) throw error(409,'Mission Control must resolve this disclosed assignment before it can be reported again.');
  const witnesses=input.witnesses.map(target=>coreOther(s,actor,target).id);
  const claim={id:uuid(),slot:slot.id,actor,mission:mission.id,witnesses,answers:{},
    status:'pending',actual,submitted:at,verified:null,reason:null};
  s.claims[claim.id]=claim;
  for (const target of witnesses) {
    coreSetExposure(s,target,mission);
    coreNotice(s,target,'action','Confirm a mission','An operative asked you to confirm an interaction.',at,claim.id);
  }
  coreEmit(ctx,'claim.submitted',{claim:claim.id,slot:slot.id});
  return 'Confirmation requested.';
}

function coreResolveClaim(s,c,decision,at,ctx,reason=null) {
  const slot=s.slots[c.slot];
  c.reason=reason;
  const pending=corePendingIntervention(s,slot.id);
  if (decision==='approve'&&(!slot.catch||c.actual<slot.catch.actual)&&!slot.credit) {
    c.status='confirmed';c.verified=at;slot.credit=c.id;slot.catch=null;
    if (coreCurrent(slot).mission!==c.mission) coreCurrent(slot).until=at;
    if(pending)coreCloseIncident(s,pending,'superseded',at,ctx);
  } else {
    c.status='rejected';c.verified=at;slot.rejected=c.mission;
    if(pending&&pending.due<=at)coreExpire(s,pending,at,ctx);
  }
  for(const party of [c.actor,...c.witnesses])
    coreNotice(s,party,'outcome','Mission decision',c.status==='confirmed'?
      (party===c.actor?'Mission completed. You earned one point.':'The mission was confirmed.'):
      'The mission was not credited.',at,c.id);
  coreEmit(ctx,'claim.'+c.status,{claim:c.id,slot:c.slot});
}

function coreAnswerClaim(s,actor,input,at,ctx) {
  const c=s.claims[input.id];
  requireValue(c?.witnesses.includes(actor),'Confirmation unavailable.',404);
  requireValue(coreStateOpen(s)&&c.status==='pending'&&!c.answers[actor],'This confirmation has closed.',409);
  const answer=choose(input.answer,['confirm','dispute'],'response');
  c.answers[actor]={answer,at};
  if(answer==='dispute'){
    c.status='disputed';
    coreNotice(s,c.actor,'outcome','Mission under review','Mission Control will review the disputed confirmation.',at,c.id);
    coreEmit(ctx,'claim.disputed',{claim:c.id});
  } else if(c.witnesses.every(person=>c.answers[person]?.answer==='confirm')){
    coreResolveClaim(s,c,'approve',at,ctx);
  }
  return answer==='confirm'?'Confirmation recorded.':'Sent to Mission Control for review.';
}

function coreSuspect(s,actor,input,at,ctx) {
  const verbal=input.verbal===true;
  requireValue(verbal?coreStateOpen(s):s.phase==='active','New suspicions are closed.',409);
  if(!verbal)coreCheckActive(s,at);
  const target=coreOther(s,actor,input.target).id;
  const interaction=required(input.interaction,120,'A short interaction reference');
  const actual=coreTimeCheck(s,verbal?input.actual:at,at);
  const key=coreObjKey(interaction);
  requireValue(key.length>=3,'Enter a recognisable interaction reference.');
  requireValue(!Object.values(s.suspicions).some(x=>x.actor===actor&&x.target===target&&x.key===key),
    'You have already raised this interaction with that operative.',409);
  const item={id:uuid(),actor,target,interaction,key,actual,created:at,verbal,status:'pending',privateSlot:null};
  s.suspicions[item.id]=item;
  coreNotice(s,target,'action','Is this a mission?',coreLabel(s,actor)+' asked about an interaction.',at,item.id);
  coreEmit(ctx,'suspicion.submitted',{id:item.id,verbal});
  return verbal?'Verbal challenge sent for agreement.':'Suspicion sent.';
}

function coreAnswerSuspicion(s,actor,input,at,ctx) {
  const item=s.suspicions[input.id];
  requireValue(item?.target===actor,'Suspicion unavailable.',404);
  requireValue(coreStateOpen(s)&&item.status==='pending','This suspicion has closed.',409);
  const answer=choose(input.answer,['caught','denied','already','disputed'],'response');
  if(answer==='caught'){
    const slot=coreSlot(s,actor,input.slot);
    requireValue(!slot.disabled && (!slot.catch||item.actual<slot.catch.actual) && coreRevision(slot,item.actual) &&
      (!slot.credit||s.claims[slot.credit].actual>=item.actual),'Choose an eligible mission from that interaction.',409);
    const claim=coreLiveClaims(s,slot.id).find(c=>c.actual<item.actual);
    item.privateSlot=slot.id;
    if(claim||slot.credit){
      item.status='disputed';
      if(claim)claim.status='disputed';
    } else {
      coreApplyCatch(s,item,slot,at,ctx);
    }
  } else if(answer==='already'){
    const existing=Object.values(s.claims).find(c=>c.id===input.claim&&c.actor===actor&&c.actual<item.actual&&c.status!=='rejected');
    requireValue(existing,'Link a submitted mission that was accomplished before this challenge.',409);
    item.status='already';item.prior=existing.id;
  } else item.status=answer;
  const descriptions={caught:'They confirmed that you caught a mission.',denied:'They said this was not a mission.',already:'They reported an accomplishment before your challenge.',disputed:'Mission Control will review the timing.'};
  coreNotice(s,item.actor,'outcome','Suspicion response',descriptions[item.status],at,item.id);
  coreEmit(ctx,'suspicion.'+item.status,{id:item.id});
  return descriptions[item.status];
}

function coreApplyCatch(s,item,slot,at,ctx) {
  item.status='caught';item.privateSlot=slot.id;slot.catch={id:item.id,actual:item.actual};
  coreNotice(s,slot.owner,'outcome','Mission caught','This assignment can no longer earn a point. Your other missions remain available.',at,slot.id);
  for(const c of coreLiveClaims(s,slot.id)) if(c.actual>=item.actual) coreResolveClaim(s,c,'reject',at,ctx,'The challenge preceded completion.');
  const pending=corePendingIntervention(s,slot.id);
  if(pending)coreCloseIncident(s,pending,'superseded',at,ctx);
  if(coreCurrent(slot).since>=item.actual)coreCurrent(slot).until=at;
}

function coreFreeze(s,at,reason,ctx){
  if(s.phase==='verification')return;
  const limit=coreAddWorking(s.calendar,at,(s.calendar.closes-s.calendar.opens)*CORE_HOUR);
  s.phase='verification';s.freeze={at,limit,reason};s.checks={};
  s.resupply.cancelled=!s.resupply.closed;
  for(const item of Object.values(s.incidents))if(item.status==='pending')coreCloseIncident(s,item,'closed',at,ctx);
  coreNotifyRoster(s,'Final verification open','Report earlier accomplishments and respond to outstanding requests before the verification deadline.',at);
  coreEmit(ctx,'operation.verification',{reason});
}

function coreWinningChronology(s) {
  return Object.values(s.members).map(a=>{
    const actual=coreScore(s,a.id).map(slot=>s.claims[slot.credit].actual).sort((x,y)=>x-y)[2];
    return {id:a.id,actual};
  }).filter(x=>x.actual!==undefined).sort((x,y)=>x.actual-y.actual);
}

function coreFinish(s,at,ctx){
  const unresolved=[...Object.values(s.claims),...Object.values(s.suspicions)].filter(x=>['pending','disputed'].includes(x.status));
  if(unresolved.length){
    if(!s.freeze.awaitingReview){
      for(const x of unresolved)x.status='disputed';
      s.freeze.awaitingReview=true;
      coreNotifyRoster(s,'Final verification awaiting adjudication','The reporting deadline passed. Independent review must resolve outstanding cases before a result can be announced.',at);
      coreEmit(ctx,'operation.awaitingAdjudication');
    }
    return;
  }
  const result=coreWinningChronology(s);
  s.winners=result.filter(x=>x.actual===result[0]?.actual).map(x=>x.id);
  s.phase='debrief';s.finished=at;
  coreNotifyRoster(s,'Operation debrief available','Open the operation archive to review the verified result and your own record.',at);
  coreEmit(ctx,'operation.completed',{winnerCount:s.winners.length});
}

function coreAssess(s,at,ctx){
  if(s.phase==='active'){
    if(coreWinningChronology(s).length)coreFreeze(s,at,'victory',ctx);
    else {
      const canWin=Object.values(s.slots).some(slot=>coreMember(s,slot.owner)&&
        Object.values(s.slots).filter(x=>x.owner===slot.owner && (x.credit || (!x.catch&&!x.disabled)||coreLiveClaims(s,x.id).length)).length>=3);
      if(!canWin)coreFreeze(s,at,'no eligible wins',ctx);
    }
  }
  if(s.phase==='verification'){
    const pending=[...Object.values(s.claims),...Object.values(s.suspicions)].some(x=>['pending','disputed'].includes(x.status));
    const checked=Object.values(s.members).filter(x=>x.state==='enrolled').every(x=>s.checks[x.id]);
    if(!pending&&(checked||at>=s.freeze.limit))coreFinish(s,at,ctx);
  }
}

function coreNextDue(s) {
  if(s.practice)return null;
  const due=[];
  if(s.phase==='scheduled')due.push(s.starts);
  if(s.phase==='verification'&&!s.freeze.awaitingReview)due.push(s.freeze.limit);
  if(s.offlineCheck?.status==='armed')due.push(s.offlineCheck.due);
  if(s.phase==='active'){
    due.push(s.ends);
    if(!s.resupply.closed&&!s.resupply.cancelled)due.push(s.resupply.at);
    for(const incident of Object.values(s.incidents))if(incident.status==='pending'&&!incident.heldByClaim)due.push(incident.due);
  }
  if(typeof coreTxNextDue==='function')due.push(...coreTxNextDue(s));
  if(s.transmissions?.enabled)for(const t of s.transmissions.templates)if(t.status==='scheduled'&&!t.trigger&&s.phase!=='paused')due.push(t.at);
  return due.length ? Math.min(...due) : null;
}

function coreAdvance(s,at,ctx,source) {
  if(s.offlineCheck?.status==='armed'&&s.offlineCheck.due<=at&&source!=='activity'){
    const check=s.offlineCheck;
    const recipient=coreMember(s,check.recipient);
    check.status=recipient?'delivered':'cancelled';check.finished=at;check.source=source;
    if(recipient)coreNotice(s,recipient.id,'message','Private delivery check','This test transmission was delivered by the unattended scheduler.',at);
    coreEmit(ctx,'scheduler.check.'+check.status,{source,lag:at-check.due});
  }
  if(s.phase==='scheduled'&&at>=s.starts)coreStart(s,Math.max(s.starts,s.authorisedAt??s.starts),ctx);
  if(s.phase==='active'){
    const limit=Math.min(at,s.ends-1);
    if(!s.resupply.closed&&!s.resupply.cancelled&&s.resupply.at<=limit)coreResupply(s,s.resupply.at,ctx);
    for(const item of Object.values(s.incidents).sort((a,b)=>a.due-b.due)){
      if(item.status==='pending'&&item.due<=limit&&!item.heldByClaim)coreExpire(s,item,item.due,ctx);
    }
    if(at>=s.ends)coreFreeze(s,s.ends,'scheduled conclusion',ctx);
  }
  if(s.phase==='verification'&&at>=s.freeze.limit)coreFinish(s,s.freeze.limit,ctx);

}
