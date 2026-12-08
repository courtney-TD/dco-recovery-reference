const corePhaseNames={draft:'Draft',enrolment:'Enrolment open',validated:'Ready for authorisation',scheduled:'Scheduled',
  active:'Active',paused:'Paused',verification:'Final verification',debrief:'Debrief',archived:'Archived'};
function coreClaimView(s,claim,user,admin=false) {
  const mission=coreMission(s,claim.mission);
  const witness=claim.witnesses.includes(user);
  const owner=claim.actor===user;
  return {id:claim.id,actor:coreLabel(s,claim.actor),own:owner,objective:mission.objective,condition:mission.success_condition,slot:owner||admin?claim.slot:undefined,
    actual:claim.actual,submitted:claim.submitted,verified:claim.verified,status:claim.status,reason:claim.reason,
    respond:witness&&coreStateOpen(s)&&claim.status==='pending'&&!claim.answers[user],
    waiting:owner||admin?claim.witnesses.filter(id=>!claim.answers[id]).map(id=>coreLabel(s,id)):[],
    earlierThanChallenge:owner?claim.actual:undefined};
}

function corePlayerView(s,user,at,common){
  const me=s.members[user.id];
  const enrolled=me.state==='enrolled';
  const active=enrolled&&s.phase==='active'&&corePlayableAt(s,at);
  const field=enrolled&&coreStateOpen(s);
  const canReport=enrolled&&coreStateOpen(s);
  const people=enrolled?Object.values(s.members).filter(a=>a.state==='enrolled'&&a.id!==user.id)
    .map(a=>({id:a.id,codename:a.codename})).sort((a,b)=>a.codename.localeCompare(b.codename)):[];
  const slots=Object.values(s.slots).filter(slot=>slot.owner===user.id).sort((a,b)=>a.position-b.position).map(slot=>{
    const activeVersion=coreCurrent(slot);
    const primary=slot.credit?s.claims[slot.credit].mission:activeVersion.mission;
    const mission=coreMission(s,primary);
    const pending=coreLiveClaims(s,slot.id)[0];
    const history=slot.versions.filter(v=>v.mission!==primary).map(v=>{
      const m=coreMission(s,v.mission);
      return {id:m.id,objective:m.objective,condition:m.success_condition,targets:m.target_count,
        since:v.since,until:v.until,report:canReport&&!slot.credit&&!pending&&!slot.disabled&&(!slot.catch||v.since<slot.catch.actual)&&slot.rejected!==m.id};
    });
    return {id:slot.id,position:slot.position,objective:mission.objective,condition:mission.success_condition,difficulty:mission.difficulty,
      channel:mission.channel,medium:mission.medium,targets:mission.target_count,revision:mission.id,since:activeVersion.since,
      state:slot.credit?'Completed':slot.catch?'Caught':pending?.status==='disputed'?'Under review':pending?'Awaiting confirmation':slot.rejected?'Review required':'Active',
      report:canReport&&!slot.credit&&!slot.catch&&!slot.disabled&&!pending&&!slot.rejected,
      reportEarlier:canReport&&!!slot.catch&&!slot.credit&&!pending&&!slot.disabled&&!slot.rejected&&activeVersion.since<slot.catch.actual,
      caughtAt:slot.catch?.actual,
      claim:pending?.id,history,redeploy:active&&coreHeld(s,user.id,'REDEPLOY')&&coreAvailableSlots(s,user.id).includes(slot)&&coreReserve(s,slot,null,at).length>0};
  });
  const claims=Object.values(s.claims).filter(c=>c.actor===user.id||c.witnesses.includes(user.id)).map(c=>coreClaimView(s,c,user.id));
  const requests=Object.values(s.suspicions).filter(x=>[x.actor,x.target].includes(user.id)).map(x=>{
    const incoming=x.target===user.id;
    return {id:x.id,person:coreLabel(s,incoming?x.actor:x.target),incoming,context:x.interaction,actual:x.actual,verbal:x.verbal,
      status:x.status,respond:incoming&&field&&x.status==='pending',
      slots:incoming&&field&&x.status==='pending'?slots.filter(slot=>coreRevision(s.slots[slot.id],x.actual)&&slot.state!=='Caught').map(slot=>slot.id):[],
      claims:incoming&&field?claims.filter(c=>c.own&&c.actual<x.actual&&!['rejected','overturned'].includes(c.status)).map(c=>c.id):[]};
  });
  const interventions=Object.values(s.incidents).filter(x=>x.kind==='reassign'&&[x.actor,x.attacker,x.target,x.priorTarget].includes(user.id)).map(x=>{
    const incoming=x.target===user.id;
    const hold=incoming&&Boolean(coreLiveClaims(s,x.slot).length);
    const canRespond=incoming&&active&&x.status==='pending'&&at<x.due;
    return {id:x.id,incoming,person:coreLabel(s,incoming?x.attacker:x.target),status:x.status,
      slot:incoming?x.slot:undefined,deadline:x.due,hold,canRespond,accept:canRespond&&!hold,
      counter:canRespond&&coreHeld(s,user.id,'COUNTER'),
      autoCounter:incoming&&me.autoCounter&&coreHeld(s,user.id,'COUNTER'),
      divert:canRespond&&!hold&&!x.redirected&&coreHeld(s,user.id,'DIVERT')?coreTargetOptions(s,user.id,'DIVERT',at,x):[]};
  });
  const intel=s.intel.filter(x=>x.to===user.id).map(({id,type,blurb,at,reference})=>({id,type,blurb,at,reference}));
  const trace=Object.values(s.incidents).filter(x=>x.kind==='recon'&&x.target===user.id&&!x.traced).map(x=>({id:x.id,at:x.created}));
  const notices=s.notices.filter(x=>x.to===user.id).toReversed().map(({to,...note})=>note);
  const round=s.resupply;
  const signUp=enrolled&&!round.closed&&!round.cancelled&&at<round.at&&['enrolment','validated','scheduled','active'].includes(s.phase);
  return {...common,mode:'operative',identity:me.codename,membership:me.state,preferences:corePreferences(me),canPlay:active,canReport,canRecordChallenge:field,
    score:coreScore(s,user.id).length,people,slots,claims,requests,interventions,intel,trace,notices,
    targets:active?Object.fromEntries(['REASSIGN','RECON'].filter(type=>coreHeld(s,user.id,type)).map(type=>[type,coreTargetOptions(s,user.id,type,at)])):{},
    holdings:coreHoldings(s,user.id),spentProtocols:Object.entries(s.inventory[user.id]??{}).filter(([,status])=>status==='spent').map(([type])=>type),startingPool:CORE_POOL,canCheckIn:s.phase==='verification'&&enrolled&&!s.checks[user.id],
    checkedIn:!!s.checks[user.id],
    resupply:{at:round.at,exchangeUntil:round.exchangeUntil,signUp,optedIn:!!me.resupply,ranking:me.resupplyRank??[],
      qualified:!!me.qualified,attemptsRemaining:Math.max(0,3-(me.qualifyAttempts??0)),prompt:signUp&&me.resupply&&!me.qualified&&(me.qualifyAttempts??0)<3?round.qualification?.prompt:undefined,
      result:me.resupplied,exchanged:!!me.exchanged,
      exchange:active&&round.closed&&at<round.exchangeUntil&&me.resupplied&&!me.exchanged&&coreStockTypes(s,user.id).length>0}};
}

async function coreProjection(env,user,row,at) {
  const s=coreParse(row);
  const common={id:s.id,name:s.name,practice:corePracticeView(s,user),phase:s.phase,status:corePhaseNames[s.phase],ruleset:s.ruleset,test:s.testOnly,
    combinedController:coreCombinedController(s,user),controllerParticipates:s.controllerPlays===true,
    starts:s.starts,ends:s.ends,calendar:s.calendar,serverTime:at,grace:s.freeze?.limit,
    winners:['debrief','archived'].includes(s.phase)?s.winners.map(id=>coreLabel(s,id)):undefined};
  if(s.admin!==user.id&&s.adjudicator!==user.id||coreCombinedController(s,user)&&!user.coreControlView){
    const correspondence=user.test?[]:await playerMessages(env.DB,user.id);
    return {...corePlayerView(s,user,at,common),correspondence,classifiedArchive:archiveProjection(s,user)};
  }
  requireValue(!user.platformCompeting,'Competing administrators use their operative interface.',403);
  coreAdminOnly(s,user);
  const [dueFailures,events,scheduler,accounts]=await Promise.all([
    get(env.DB,'SELECT attempts,failed_at,retry_at,reason FROM core_due_failures WHERE op=?',s.id),
    rows(env.DB,'SELECT type,at FROM core_events WHERE op=? ORDER BY version DESC,number DESC LIMIT 25',s.id),
    s.practice?{sources:[],runs:[]}:txSchedulerHealth(env),
    !user.test&&['draft','enrolment','validated'].includes(s.phase)?
      rows(env.DB,"SELECT id,codename FROM users WHERE "+coreEligiblePersonnel+" ORDER BY codename COLLATE NOCASE"):[]
  ]);
  const roster=Object.values(s.members).map(a=>({id:a.id,codename:a.codename,state:a.state}));
  const openClaims=Object.values(s.claims).filter(c=>c.status==='disputed').map(c=>coreClaimView(s,c,user.id,true));
  const latePending=s.phase==='verification'?Object.values(s.claims).filter(c=>c.status==='pending').map(c=>coreClaimView(s,c,user.id,true)):[];
  const reviewable=s.phase==='verification'?Object.values(s.claims).filter(c=>c.status==='confirmed').map(c=>coreClaimView(s,c,user.id,true)):[];
  const openSuspicions=Object.values(s.suspicions).filter(x=>x.status==='disputed').map(x=>({id:x.id,actor:coreLabel(s,x.actor),target:coreLabel(s,x.target),actual:x.actual,context:x.interaction,hasSlot:!!x.privateSlot}));
  const offline=s.offlineCheck?{due:s.offlineCheck.due,status:s.offlineCheck.status,finished:s.offlineCheck.finished,source:s.offlineCheck.source}:null;
  const adjudicator=s.adjudicator===user.id&&s.admin!==user.id;
  const canAdjudicate=user.id===(s.adjudicator??s.admin);
  if(adjudicator)return {...common,mode:'adjudicator',roster,openClaims,latePending,reviewable,openSuspicions,canAdjudicate:true};
  const uploads=await rows(env.DB,"SELECT id,reference,filename,type,bytes,status,sha256,created,json_extract(parts,'$._removed_at') AS removed_at FROM core_media_uploads WHERE op=? ORDER BY created DESC",s.id);
  return {...common,mode:'control',classifiedArchive:archiveProjection(s,user,true),roster,catalogue:s.catalogue,catalogueRelease:s.catalogueRelease??null,openClaims:canAdjudicate?openClaims:[],latePending:canAdjudicate?latePending:[],reviewable:canAdjudicate?reviewable:[],openSuspicions:canAdjudicate?openSuspicions:[],canAdjudicate,
    slack:await dcoSlackStatus(env,s),adjudicator:s.adjudicatorName??null,transmissions:coreTxDashboard(s,at),uploads,
    disclosed:Object.values(s.slots).filter(x=>x.rejected&&!x.catch&&!x.credit&&!x.exception&&x.rejected===coreCurrent(x).mission).map(x=>({id:x.id,person:coreLabel(s,x.owner),position:x.position})),
    nextDue:row.next_due,dueFailures,events,scheduler:{sources:scheduler.sources,runs:scheduler.runs.map(({source,started,finished,status,issued,failures})=>({source,started,finished,status,issued,failures}))},offline,
    resupplyAt:s.resupply.at,canInvite:!user.test,
    invitationChoices:accounts.filter(account=>account.id!==s.admin&&account.id!==s.adjudicator&&!Object.hasOwn(s.members,account.id))};
}
