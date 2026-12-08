const coreActiveSlots=(s,actor)=>Object.values(s.slots).filter(x=>x.owner===actor&&!x.credit&&!x.catch&&!x.disabled);
const coreAvailableSlots=(s,actor)=>coreActiveSlots(s,actor).filter(x=>!coreLiveClaims(s,x.id).length&&!corePendingIntervention(s,x.id)&&!x.rejected);
function coreReserve(s,slot,ignore=null,at=s.starts) {
  const owner=s.members[slot.owner];
  const current=coreMission(s,coreCurrent(slot).mission);
  const used=new Set(Object.values(s.slots).flatMap(x=>x.versions.map(v=>coreObjKey(coreMission(s,v.mission).objective))));
  const reserved=new Set(Object.values(s.incidents).filter(x=>x!==ignore&&x.status==='pending').map(x=>x.reserve));
  const siblings=coreActiveSlots(s,owner.id).filter(x=>x.id!==slot.id).map(x=>coreMission(s,coreCurrent(x).mission));
  const currentWritten=siblings.filter(m=>coreWritten(m,owner)).length;
  return coreApproved(s).filter(m=>m.difficulty===current.difficulty&&!used.has(coreObjKey(m.objective))&&
    !reserved.has(m.id)&&coreRosterCompatible(s,m,owner)&&at+coreMinimumTime(m)<=s.ends&&
    siblings.filter(x=>x.family===m.family).length<2&&
    (!m.camera_required||!siblings.some(x=>x.camera_required))&&
    (!coreWritten(current,owner)||currentWritten>=2||coreWritten(m,owner)));
}
function coreReplace(s,slot,mission,at,ctx,reference='CORE-23') {
  coreCurrent(slot).until=at;
  slot.versions.push({mission:mission.id,since:at,until:null});
  slot.rejected=null;
  coreSetExposure(s,slot.owner,mission);
  coreNotice(s,slot.owner,'outcome','Mission replaced','Your new mission is available in Command Centre.',at,slot.id,reference);
  coreEmit(ctx,'mission.replaced',{slot:slot.id});
}
function coreClues(s,target) {
  return coreActiveSlots(s,target).map(x=>coreMission(s,coreCurrent(x).mission)).filter(x=>x.recon_clue);
}
function coreTargetCheck(s,actor,target,at,hours,incident=null) {
  const a=coreOther(s,actor,target);
  requireValue(at<=coreCutoff(s,hours),'There is insufficient working time for a response.',409);
  requireValue(a.incoming<2,'This operative has reached their incoming intervention limit.',409);
  requireValue(a.cooldown<=at,'This operative is temporarily protected.',409);
  requireValue(!Object.values(s.incidents).some(x=>x!==incident&&x.status==='pending'&&x.target===target),
    'This operative is already responding to an intervention.',409);
  const options=coreAvailableSlots(s,target).map(slot=>({slot,reserves:coreReserve(s,slot,incident,at)})).filter(x=>x.reserves.length);
  requireValue(options.length,'There is no eligible mission and replacement for this operative.',409);
  const exposure=a.incoming===1?coreClues(s,actor):[];
  requireValue(a.incoming!==1||exposure.length,'There is no eligible clue to disclose for this intervention.',409);
  return {a,options,exposure};
}
function coreTargetOptions(s,actor,type,at,incident=null) {
  if(s.phase!=='active'||!corePlayableAt(s,at))return [];
  return Object.values(s.members).filter(a=>a.id!==actor&&a.state==='enrolled'&&a.id!==incident?.target).map(a=>{
    let reason=null,exposure=false;
    try {
      if(type==='RECON'){
        requireValue(!Object.values(s.incidents).some(x=>x.kind==='recon'&&x.target===a.id),'Already investigated.',409);
        requireValue(coreClues(s,a.id).length,'No eligible clue is available.',409);
      }else{
        const choice=coreTargetCheck(s,actor,a.id,at,type==='DIVERT'?8:16,incident);
        exposure=choice.exposure.length>0;
      }
    }catch(failure){reason=failure.status?failure.message:'Unavailable.'}
    return {id:a.id,codename:a.codename,reason,exposure};
  });
}
function coreIntel(s,to,type,blurb,at,incident) {
  s.intel.push({id:uuid(),to,type,blurb,at,incident,reference:({'Exposure clue':'CORE-27','RECON clue':'CORE-29','TRACE result':'CORE-33'})[type]});
}
function corePlaceIncident(s,item,actor,target,choice,at,ctx) {
  const seed=s.seed+':'+item.id+':'+target;
  const chosen=coreOrder(choice.options,seed,x=>x.slot.id)[0];
  item.target=target;item.slot=chosen.slot.id;item.revision=coreCurrent(chosen.slot).mission;
  item.reserve=coreOrder(chosen.reserves,seed+'reserve',x=>x.id)[0].id;
  item.due=coreAddWorking(s.calendar,at,8*CORE_HOUR);
  item.attacker=actor;
  item.heldByClaim=false;
  choice.a.incoming++;
  if(choice.exposure.length){
    const clue=coreOrder(choice.exposure,seed+'exposure',x=>x.id)[0];
    coreIntel(s,target,'Exposure clue',coreLabel(s,actor)+' — '+clue.recon_clue,at,item.id);
  }
  coreNotice(s,target,'action','Mission replacement request',coreLabel(s,actor)+' requested a mission replacement.',at,item.id);
  coreEmit(ctx,'asset.reassign.target',{id:item.id,redirect:item.redirected});
}
function coreCloseIncident(s,item,status,at,ctx){
  item.status=status;item.finished=at;item.reserve=null;item.heldByClaim=false;
  if(coreMember(s,item.target))s.members[item.target].cooldown=coreAddWorking(s.calendar,at,8*CORE_HOUR);
  const label={replaced:'The assignment was replaced.',blocked:'The replacement was blocked.',superseded:'The request closed after a mission decision.',
    closed:'The request closed when competitive play ended.',unavailable:'A compatible reserve is no longer available. The original assignment was retained.',withdrawn:'The request closed after an operative withdrew.'}[status];
  for(const id of new Set([item.actor,item.target,item.attacker]))if(coreMember(s,id))
    coreNotice(s,id,'outcome','Replacement request resolved',label,at,item.id);
  coreEmit(ctx,'asset.reassign.'+status,{id:item.id});
}
function coreExpire(s,item,at,ctx) {
  if(item.status!=='pending')return;
  const slot=s.slots[item.slot];
  if(coreLiveClaims(s,slot.id).length){item.heldByClaim=true;coreEmit(ctx,'asset.reassign.held',{id:item.id});return}
  const target=coreMember(s,item.target);
  if(!target){coreCloseIncident(s,item,'withdrawn',at,ctx);return}
  if(slot.credit||slot.catch||coreCurrent(slot).mission!==item.revision){coreCloseIncident(s,item,'superseded',at,ctx);return}
  const replacement=coreReserve(s,slot,item,at).find(m=>m.id===item.reserve);
  if(!replacement){coreCloseIncident(s,item,'unavailable',at,ctx);return}
  if(target.autoCounter&&coreHeld(s,item.target,'COUNTER')){
    coreSpend(s,item.target,'COUNTER');
    coreCloseIncident(s,item,'blocked',at,ctx);
    return;
  }
  coreReplace(s,slot,replacement,at,ctx);
  coreCloseIncident(s,item,'replaced',at,ctx);
}
function coreRespond(s,actor,input,at,ctx){
  const item=s.incidents[input.id];
  requireValue(item?.kind==='reassign'&&item.target===actor,'Replacement request unavailable.',404);
  coreCheckActive(s,at);
  requireValue(item.status==='pending'&&item.due>at,'The response window has closed.',409);
  const replacement=coreReserve(s,s.slots[item.slot],item,at).find(m=>m.id===item.reserve);
  if(!replacement){coreCloseIncident(s,item,'unavailable',at,ctx);return 'The reserve is no longer compatible. Your original mission was retained.'}
  const choice=choose(input.choice,['accept','COUNTER','DIVERT'],'response');
  if(choice==='COUNTER'){
    coreSpend(s,actor,'COUNTER');
    coreCloseIncident(s,item,'blocked',at,ctx);
    return 'Replacement blocked. You kept your mission.';
  }
  requireValue(!coreLiveClaims(s,item.slot).length,'The mission is awaiting confirmation. The replacement is on hold.',409);
  if(choice==='accept'){
    coreReplace(s,s.slots[item.slot],replacement,at,ctx);
    coreCloseIncident(s,item,'replaced',at,ctx);
    return 'Your replacement mission is ready.';
  }
  requireValue(!item.redirected,'This replacement has already been redirected.',409);
  const check=coreTargetCheck(s,actor,input.target,at,8,item);
  coreSpend(s,actor,'DIVERT');
  s.members[actor].cooldown=coreAddWorking(s.calendar,at,8*CORE_HOUR);
  coreNotice(s,actor,'outcome','Replacement redirected','DIVERT was used. Your original mission remains active.',at,item.id);
  item.redirected=true;item.priorTarget=actor;
  corePlaceIncident(s,item,actor,input.target,check,at,ctx);
  return 'Replacement redirected. You kept your mission.';
}
function coreAsset(s,actor,input,at,ctx) {
  coreCheckActive(s,at);
  const type=choose(input.type,CORE_ASSETS,'asset');
  requireValue(coreHeld(s,actor,type),'You do not hold that available asset.',409);
  if(type==='REDEPLOY'){
    const slot=coreSlot(s,actor,input.slot);
    requireValue(coreAvailableSlots(s,actor).includes(slot),'Choose an active mission without a pending claim or intervention.',409);
    const reserve=coreOrder(coreReserve(s,slot,null,at),s.seed+slot.id+slot.versions.length,m=>m.id)[0];
    requireValue(reserve,'There is no compatible replacement for this mission.',409);
    coreSpend(s,actor,type);
    coreReplace(s,slot,reserve,at,ctx,'CORE-28');
    return 'Your replacement mission is ready.';
  }
  if(type==='REASSIGN'){
    requireValue(!Object.values(s.incidents).some(x=>x.kind==='reassign'&&x.actor===actor),'You have already initiated a replacement this operation.',409);
    const check=coreTargetCheck(s,actor,input.target,at,16);
    coreSpend(s,actor,type);
    const item={id:uuid(),kind:'reassign',actor,status:'pending',redirected:false,created:at};
    s.incidents[item.id]=item;
    corePlaceIncident(s,item,actor,input.target,check,at,ctx);
    return 'Replacement requested. You can follow the response in Transmissions.';
  }
  if(type==='DECOY'){
    s.inventory[actor][type]='armed';
    coreEmit(ctx,'asset.decoy.armed');
    return 'DECOY armed. It will respond to an eligible investigation.';
  }
  if(type==='TRACE'){
    const item=s.incidents[input.id];
    requireValue(item?.kind==='recon'&&item.target===actor&&!item.traced,'This investigation is unavailable.',404);
    coreSpend(s,actor,type);
    item.traced=true;
    coreIntel(s,actor,'TRACE result','The investigator was '+coreLabel(s,item.actor)+'.',at,item.id);
    coreEmit(ctx,'asset.trace',{id:item.id});
    return 'Investigator identified. The result is saved in Intelligence.';
  }
  requireValue(type==='RECON','Use this asset from an incoming replacement request.',409);
  const target=coreOther(s,actor,input.target).id;
  requireValue(!Object.values(s.incidents).some(x=>x.kind==='recon'&&x.target===target),'This operative has already been investigated.',409);
  const active=coreClues(s,target);
  const real=coreOrder(active,s.seed+':recon:'+target,x=>x.id)[0];
  requireValue(real,'This operative has no eligible clue.',409);
  let falseClue=null;
  if(s.inventory[target]?.DECOY==='armed'){
    falseClue=coreOrder(coreApproved(s).filter(m=>m.recon_clue&&coreFalseClueCompatible(m,active)),
      s.seed+':decoy:'+target,x=>x.id)[0];
    if(falseClue){
      s.inventory[target].DECOY='spent';
      coreNotice(s,target,'outcome','Decoy transmitted','Your armed DECOY supplied a false clue and has been used.',at);
    }
  }
  coreSpend(s,actor,type);
  const item={id:uuid(),kind:'recon',actor,target,created:at,traced:false};
  s.incidents[item.id]=item;
  coreIntel(s,actor,'RECON clue',coreLabel(s,target)+' — '+(falseClue||real).recon_clue,at,item.id);
  coreNotice(s,target,'message','Anonymous investigation','An operative investigated you. You can identify them if you have TRACE.',at,item.id);
  coreEmit(ctx,'asset.recon',{id:item.id});
  return 'Clue saved in Intelligence.';
}
