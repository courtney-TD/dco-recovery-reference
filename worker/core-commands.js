const coreCombinedController=(s,user)=>s.controllerPlays===true&&s.admin===user.id&&s.adjudicator===user.id&&Object.hasOwn(s.members,user.id);
const coreAdminOnly = (s,user) => requireValue((s.admin===user.id||s.adjudicator===user.id)&&(!Object.hasOwn(s.members,user.id)||coreCombinedController(s,user)),
  'Impartial Mission Control access required.',403);
const coreMutableSetup=s=>requireValue(['draft','enrolment','validated'].includes(s.phase),'The operation rules are frozen.',409);
const corePreferences = a=>({chat:a.chat,voice:a.voice,camera:a.camera,autoCounter:a.autoCounter,ranking:a.ranking});
const coreMemberRecord=(id,codename)=>({id,codename,state:'invited',chat:true,voice:true,camera:false,ranking:[],
  autoCounter:true,exposed:[],incoming:0,cooldown:0});
function coreRanking(values) {
  requireValue(Array.isArray(values)&&values.length<=7&&new Set(values).size===values.length&&values.every(x=>CORE_ASSETS.includes(x)),
    'Rank different assets in order of preference.');
  return values;
}
function coreResume(s,at,ctx,from,reference='CORE-40') {
  const shifted=t=>t>from?coreAddWorking(s.calendar,at,coreWorking(s.calendar,from,t)):t;
  s.ends=shifted(s.ends);
  if(!s.resupply.closed&&!s.resupply.cancelled)s.resupply.at=shifted(s.resupply.at);
  s.resupply.exchangeUntil=shifted(s.resupply.exchangeUntil);
  for(const item of Object.values(s.incidents))if(item.status==='pending')item.due=shifted(item.due);
  for(const a of Object.values(s.members))a.cooldown=shifted(a.cooldown);
  s.phase='active';
  if(s.transmissions)for(const [key,d] of Object.entries(s.transmissions.decisions)){
    const e=typeof coreReleaseEntry==='function'?coreReleaseEntry(d.reference):null;
    if(d.status==='skipped'&&e?.working_percent&&coreStoryDue(s,e)>at&&d.reason.startsWith('Competitive play closed'))delete s.transmissions.decisions[key];
  }
  coreNotifyRoster(s,'Operation resumed','Competitive actions have reopened. See Command Centre for the revised timing.',at,reference);
  coreEmit(ctx,'operation.resumed',{from,to:at});
}

function coreAdminCommand(s,user,input,at,ctx) {
  coreAdminOnly(s,user);
  const adjudication=['decideClaim','decideSuspicion','overturn'];
  if(adjudication.includes(input.action))requireValue(user.id===(s.adjudicator??s.admin),'Independent adjudicator access required.',403);
  else requireValue(user.id===s.admin,'Operation administration required.',403);
  switch(input.action){
    case 'controllerParticipation':
      coreMutableSetup(s);
      requireValue(!s.practice&&!s.controllerPlays&&!s.members[user.id]&&Object.keys(s.members).length<5,'Configure controller participation before filling the roster.',409);
      requireValue(!s.adjudicator,'Remove independent oversight only through a separately reviewed operation setup.',409);
      requireValue(input.confirm==='CONTROLLER ALSO PLAYS','Confirm the combined controller, adjudicator and player arrangement.');
      s.controllerPlays=true;s.adjudicator=user.id;s.adjudicatorName=user.codename;
      s.members[user.id]=coreMemberRecord(user.id,required(input.codename,40,'Your operative codename'));
      s.phase='enrolment';coreEmit(ctx,'operation.controllerParticipation',{independent:false});
      return 'Combined account configured. Enrol and set your preferences in Play; use Mission Control view for administration.';
    case 'appointAdjudicator':
      coreMutableSetup(s);
      requireValue(!s.controllerPlays,'This operation uses its explicitly configured combined account.',409);
      requireValue(input.personnel&&input.personnel.id!==s.admin&&!Object.hasOwn(s.members,input.personnel.id),'Choose an independent identity outside the roster.',409);
      s.adjudicator=input.personnel.id;s.adjudicatorName=input.personnel.codename;
      coreEmit(ctx,'operation.adjudicator.appointed',{id:s.adjudicator});return 'Independent adjudicator appointed.';
    case 'configure': {
      requireValue(!s.testOnly,'The test operation uses its prepared calendar.',409);
      coreMutableSetup(s);
      const schedule=coreNew(s.id,user.id,s.name,{...input,supplement:s.resupply.supplement},false);
      Object.assign(s,{calendar:schedule.calendar,starts:schedule.starts,ends:schedule.ends});
      Object.assign(s.resupply,{at:schedule.resupply.at,exchangeUntil:schedule.resupply.exchangeUntil});
      if(s.phase==='validated')s.phase='enrolment';
      coreEmit(ctx,'operation.schedule.configured');
      return 'Schedule saved.';
    }
    case 'enrolment':
      requireValue(s.phase==='draft','Enrolment can open from draft.',409);
      s.phase='enrolment';coreEmit(ctx,'operation.enrolment');return 'Invited operatives can enrol.';
    case 'invite':
      coreMutableSetup(s);
      requireValue(!s.members[input.id] && Object.keys(s.members).length<5,'The five-person roster is full or this operative is already invited.',409);
      s.members[input.id]=coreMemberRecord(input.id,input.codename);
      s.members[input.id].exposed=input.exposed??[];
      s.phase='enrolment';coreEmit(ctx,'member.invited');return 'Operative invited.';
    case 'importRelease': {
      coreMutableSetup(s);
      requireValue(!Object.keys(s.slots).length,'An allocated catalogue cannot be replaced.',409);
      requireValue(input.confirm==='IMPORT v3.2','Confirm IMPORT v3.2 to load the frozen 90-mission release.',409);
      const held={catalogue:[]};
      const result=coreReviewCSV(held,CORE_CATALOGUE_RELEASE.csv);
      requireValue(result.added===90&&result.rows.every(r=>!r.reasons.length),'The release catalogue failed platform validation.',409);
      s.catalogue=held.catalogue;
      s.catalogueRelease={version:'3.2',sha256:CORE_CATALOGUE_RELEASE.sha256,count:90,imported:at,importedBy:user.id,approved:null};
      s.phase='enrolment';
      coreEmit(ctx,'catalogue.release.imported',{sha256:CORE_CATALOGUE_RELEASE.sha256,count:90});
      return {message:'90 v3.2 missions imported unchanged. Operational approval is required before allocation.',review:result.rows};
    }
    case 'approveRelease': {
      coreMutableSetup(s);
      requireValue(s.catalogueRelease?.sha256===CORE_CATALOGUE_RELEASE.sha256&&s.catalogue.length===90,'Import the frozen v3.2 release first.',409);
      requireValue(input.confirm==='APPROVE v3.2','Confirm APPROVE v3.2 for this operation.',409);
      const expected={catalogue:[]};coreReviewCSV(expected,CORE_CATALOGUE_RELEASE.csv);
      requireValue(s.catalogue.every((m,i)=>CORE_COLUMNS.filter(k=>k!=='approval_status').every(k=>m[k]===expected.catalogue[i][k])),
        'The imported release differs from the frozen source. Re-import it.',409);
      for(const m of s.catalogue){m.approval_status='approved';m.reviewed=at}
      s.catalogueRelease.approved={at,by:user.id,scope:s.testOnly?'isolated-test':'operation'};
      s.phase='enrolment';coreEmit(ctx,'catalogue.release.approved',{sha256:s.catalogueRelease.sha256,scope:s.catalogueRelease.approved.scope});
      return 'v3.2 approved for this operation. Validate the enrolled roster and reserves next. Real-player activation remains disabled.';
    }
    case 'import': {
      requireValue(!s.practice,'The rehearsal uses its prepared synthetic missions.',409);
      coreMutableSetup(s);
      const result=coreReviewCSV(s,input.csv);
      if(result.added)s.phase='enrolment';
      coreEmit(ctx,'catalogue.imported',{added:result.added});
      return {message:result.added+' draft revisions added for review.',review:result.rows};
    }
    case 'approve': {
      coreMutableSetup(s);
      const m=coreMission(s,input.id);
      requireValue(m&&m.approval_status==='draft','This mission revision is unavailable for review.',404);
      m.approval_status=choose(input.decision,['approved','rejected'],'review decision');
      m.reviewed=at;s.phase='enrolment';
      coreEmit(ctx,'catalogue.'+m.approval_status,{reference:m.reference});
      return 'Mission review saved.';
    }
    case 'qualification': {
      coreMutableSetup(s);
      s.resupply.qualification={prompt:required(input.prompt,450,'A text challenge'),solution:coreObjKey(required(input.solution,70,'An answer'))};
      requireValue(s.resupply.qualification.solution,'Enter an answer containing letters or numbers.');
      coreEmit(ctx,'resupply.challenge.configured');return 'Priority challenge configured.';
    }
    case 'validate':
      requireValue(s.phase==='enrolment'||s.phase==='validated','Open enrolment before validation.',409);
      requireValue(s.testOnly||s.adjudicator,'Appoint an independent adjudicator before validating a real operation.',409);
      coreAllocate(s);s.phase='validated';coreEmit(ctx,'operation.validated');return 'Roster, missions and reserves validated.';
    case 'authorise':
      requireValue(s.testOnly,'Real-player authorisation is disabled for this release.',409);
      requireValue(s.phase==='validated'&&at<s.ends,'Validate a future or current test operation before authorising.',409);
      coreAllocate(s);s.authorisedAt=at;s.phase='scheduled';coreEmit(ctx,'operation.authorised');return 'Isolated test operation authorised.';
    case 'extend': {
      requireValue(['scheduled','active','paused'].includes(s.phase),'Only an ongoing operation can be extended.',409);
      const ends=coreMoment(input.ends);
      const reason=required(input.reason,400,'An extension reason');
      requireValue(ends>s.ends&&ends>at&&ends-s.starts<=31*CORE_DAY&&coreWorking(s.calendar,s.ends,ends)>0,
        'Choose a later deadline adding working time within the 31-day operation limit.',409);
      const previous=s.ends;s.ends=ends;
      // Previously promised response and resupply deadlines remain valid.
      coreNotifyRoster(s,'Operation extended','See Command Centre for the revised closing time. '+reason,at);
      coreEmit(ctx,'operation.extended',{previous,ends,reason});return 'Closing deadline extended; existing progress and allocations preserved.';
    }
    case 'conclude': {
      requireValue(['active','paused'].includes(s.phase),'Only a deployed operation can enter early final verification.',409);
      const reason=required(input.reason,400,'A conclusion reason');
      coreFreeze(s,at,'manual conclusion',ctx);
      coreEmit(ctx,'operation.manualConclusion',{reason});return 'Final verification opened. Results remain provisional until verification closes.';
    }
    case 'pause':
      requireValue(s.phase==='active','Only an active operation can pause.',409);
      s.phase='paused';s.pauses.push({start:at,end:null});
      coreNotifyRoster(s,'Operation paused','Competitive actions and response deadlines are on hold. Mission Control will announce when play resumes.',at);
      coreEmit(ctx,'operation.paused');return 'Competitive actions and working deadlines are paused.';
    case 'resume': {
      requireValue(s.phase==='paused','There is no paused operation.',409);
      const pause=s.pauses.at(-1);pause.end=at;coreResume(s,at,ctx,pause.start);return 'Operation resumed and affected deadlines updated.';
    }
    case 'decideClaim': {
      const c=s.claims[input.id];
      requireValue(coreStateOpen(s)&&c&&['disputed','pending'].includes(c.status),'This decision is unavailable.',404);
      const decision=choose(input.decision,['approve','reject'],'decision');
      const reason=required(input.reason,400,'A decision reason');
      requireValue(decision==='reject'||!s.slots[c.slot].catch||c.actual<s.slots[c.slot].catch.actual,
        'Resolve the earlier catch before awarding credit.',409);
      coreResolveClaim(s,c,decision,at,ctx,reason);
      return 'Review decision sent to the parties.';
    }
    case 'decideSuspicion': {
      const item=s.suspicions[input.id];
      requireValue(coreStateOpen(s)&&item?.status==='disputed','This challenge is unavailable for review.',404);
      const reason=required(input.reason,400,'A decision reason');
      const decision=choose(input.decision,['caught','denied'],'decision');
      if(decision==='caught'){
        const slot=s.slots[item.privateSlot];
        requireValue(slot&&coreRevision(slot,item.actual),'The challenged operative must identify an eligible mission first.',409);
        const earlier=s.claims[slot.credit];
        requireValue(!earlier||earlier.actual>=item.actual,'A verified earlier accomplishment takes precedence.',409);
        if(earlier){earlier.status='overturned';earlier.reason=reason;slot.credit=null}
        coreApplyCatch(s,item,slot,at,ctx);
      }else item.status='denied';
      for(const id of [item.actor,item.target])coreNotice(s,id,'outcome','Suspicion reviewed',decision==='caught'?'Mission Control confirmed the catch.':'Mission Control closed the challenge.',at,item.id);
      item.reason=reason;
      coreEmit(ctx,'suspicion.reviewed',{id:item.id,result:decision});
      return 'Review decision sent to the parties.';
    }
    case 'overturn': {
      const claim=s.claims[input.id];
      requireValue(s.phase==='verification'&&claim?.status==='confirmed','Only a credited claim in final verification can be overturned.',409);
      claim.reason=required(input.reason,400,'A decision reason');
      claim.status='overturned';s.slots[claim.slot].credit=null;s.slots[claim.slot].rejected=claim.mission;
      for(const id of [claim.actor,...claim.witnesses])coreNotice(s,id,'outcome','Mission credit revised','Mission Control removed credit from this mission.',at,claim.id);
      if(s.freeze.reason==='victory'&&at<s.ends&&!coreWinningChronology(s).length){
        const from=s.freeze.at;s.freeze=null;s.checks={};s.resupply.cancelled=false;
        s.pauses.push({start:from,end:at,reason:'provisional verification reversed'});coreResume(s,at,ctx,from,'CORE-43');
      }
      coreEmit(ctx,'claim.overturned',{id:claim.id});return 'Credit revised and the parties notified.';
    }
    case 'replaceDisclosed':{
      const slot=s.slots[input.id];
      requireValue(s.phase==='active'&&slot&&!slot.credit&&!slot.catch&&slot.rejected===coreCurrent(slot).mission&&
        !slot.exception&&!corePendingIntervention(s,slot.id),'Only an eligible disclosed assignment can be replaced.',409);
      const reason=required(input.reason,400,'A replacement reason');
      const replacement=coreOrder(coreReserve(s,slot,null,at),s.seed+slot.id,m=>m.id)[0];
      requireValue(replacement,'A compatible reserve mission is unavailable.',409);
      slot.exception=reason;coreReplace(s,slot,replacement,at,ctx);return 'Replacement issued.';
    }
    case 'archive':
      requireValue(s.phase==='debrief','Close final verification before archiving.',409);
      s.phase='archived';coreEmit(ctx,'operation.archived');return 'Operation archived.';
    case 'offlineCheck': {
      requireValue(s.testOnly&&!s.practice&&coreMember(s,input.target)&&!s.offlineCheck,'Use an enrolled test recipient. A check is already recorded if one was previously armed.',409);
      s.offlineCheck={recipient:input.target,due:at+20000,status:'armed',source:null,finished:null};
      coreEmit(ctx,'scheduler.check.armed');return 'Private test transmission queued for unattended processing.';
    }
    default:throw error(404,'Mission Control action unavailable.');
  }
}

function corePlayerCommand(s,actor,input,at,ctx) {
  const a=s.members[actor];
  requireValue(a,'Operation unavailable.',404);
  if(input.action==='enrol'){
    requireValue(a.state==='invited'&&s.phase==='enrolment'&&input.consent===true,'Enrolment is unavailable until consent is provided.',409);
    a.state='enrolled';a.consented=at;a.voice=input.voice===true;a.camera=input.camera===true&&a.voice;
    coreEmit(ctx,'member.enrolled');return 'You are enrolled.';
  }
  requireValue(coreMember(s,actor),'This action requires current operation participation.',403);
  switch(input.action){
    case 'autoCounter':
      a.autoCounter=input.enabled===true;
      return a.autoCounter?'Automatic COUNTER is on.':'Automatic COUNTER is off.';
    case 'preference':
      coreMutableSetup(s);
      a.voice=input.voice===true;a.camera=input.camera===true&&a.voice;a.ranking=coreRanking(input.ranking??[]);
      if(s.phase==='validated')s.phase='enrolment';
      coreEmit(ctx,'member.preferences');
      return 'Preferences saved.';
    case 'withdraw':
      requireValue(!['archived','debrief'].includes(s.phase),'This operation has concluded.',409);
      a.state='withdrawn';a.withdrawn=at;
      if(s.phase==='validated')s.phase='enrolment';
      if(s.phase==='scheduled')s.phase='enrolment';
      for(const item of Object.values(s.incidents))if(item.kind==='reassign'&&item.status==='pending'&&[item.actor,item.target,item.attacker].includes(actor))
        coreCloseIncident(s,item,'withdrawn',at,ctx);
      for(const claim of Object.values(s.claims))if(claim.status==='pending'&&(claim.actor===actor||claim.witnesses.includes(actor))){
        claim.status='disputed';
        for(const id of [claim.actor,...claim.witnesses])if(coreMember(s,id))coreNotice(s,id,'outcome','Mission under review','A participant withdrew. Mission Control will review the claim.',at,claim.id);
      }
      for(const item of Object.values(s.suspicions))if(item.status==='pending'&&[item.target,item.actor].includes(actor))item.status='closed';
      coreEmit(ctx,'member.withdrawn');
      return 'You have withdrawn from this operation.';
    case 'claim':return coreCreateClaim(s,actor,input,at,ctx);
    case 'answerClaim':return coreAnswerClaim(s,actor,input,at,ctx);
    case 'suspect':return coreSuspect(s,actor,input,at,ctx);
    case 'answerSuspicion':return coreAnswerSuspicion(s,actor,input,at,ctx);
    case 'asset':return coreAsset(s,actor,input,at,ctx);
    case 'respond':return coreRespond(s,actor,input,at,ctx);
    case 'resupply':
      requireValue(['enrolment','validated','scheduled','active'].includes(s.phase)&&!s.resupply.closed&&at<s.resupply.at,
        'Resupply sign-up has closed.',409);
      a.resupply=input.optIn===true;a.resupplyRank=coreRanking(input.ranking??[]);
      return a.resupply?'Resupply sign-up saved.':'You are skipping this supply round.';
    case 'qualify': {
      const q=s.resupply.qualification;
      requireValue(a.resupply&&q&&!a.qualified&&(a.qualifyAttempts??0)<3&&at<s.resupply.at&&!s.resupply.cancelled,
        'The priority challenge is unavailable.',409);
      const answer=coreObjKey(required(input.answer,70,'An answer'));
      a.qualifyAttempts=(a.qualifyAttempts??0)+1;
      a.qualified=answer===q.solution;
      coreEmit(ctx,'resupply.qualification',{success:a.qualified});
      return a.qualified?'Priority earned for resupply.':'That answer did not match. Your standard resupply place remains available.';
    }
    case 'exchange':return coreExchange(s,actor,input,at,ctx);
    case 'checkIn':
      requireValue(s.phase==='verification','Check-in opens during final verification.',409);
      s.checks[actor]=true;coreEmit(ctx,'member.checked-in');return 'Check-in recorded.';
    case 'ack':
    case 'read': {
      const note=s.notices.find(x=>x.id===input.id&&x.to===actor);
      requireValue(note,'Transmission unavailable.',404);
      note.read??=at;
      if(input.action==='ack'){requireValue(note.ackRequired,'This correspondence does not require acknowledgement.',409);note.acknowledged??=at}
      return 'Transmission read.';
    }
    default:throw error(404,'Action unavailable.');
  }
}

const coreAdminActions=new Set(['controllerParticipation','appointAdjudicator','configure','enrolment','invite','importRelease','approveRelease','import','approve','qualification','validate','authorise','extend','conclude','pause','resume','decideClaim',
  'decideSuspicion','overturn','replaceDisclosed','archive','offlineCheck']);
