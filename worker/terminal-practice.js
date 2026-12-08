function cvNavigation(name,count=0){
  if(name==='Test controls')return '<button type="button" data-core="testControls">'+icon(navIcons.Settings)+'<span>Rehearsal</span></button>';
  return '<button type="button" data-core="page" data-value="'+e(name)+'"'+(name===cv.page?' aria-current="page"':'')+'>'+
    icon(navIcons[cvIcon[name]??({'Configuration':'Settings','Preferences':'Settings'}[name])??'Intelligence'])+'<span>'+e(({'Help & Protocols':'Field guide','Operation directory':'Operations','Mission Control':'Dashboard','Mission review':'Mission catalogue','Transmission management':'Transmissions','Review queue':'Adjudication','Delivery health':'System','Command Centre':'Operation','Protocols':'Protocols','Preferences':'Preferences'})[name]??name)+'</span>'+(count?'<span class="core-nav-count" aria-label="'+count+' pending or unread">'+count+'</span>':'')+'</button>';
}

function cvTop(s){return s?.controllerParticipates?'<p class="muted">The controller also competes and adjudicates in this operation.</p>':''}

function cvTestControlsDialog(s){
  const p=s.practice;
  return dialog('Rehearsal controls','<p class="muted">Simulated time · '+e(cvDate(s.serverTime))+'</p><h3>Play as an operative</h3><div class="role-choices">'+p.identities.filter(x=>x.role==='operative').map(x=>cvButton(x.codename,'practiceRole',x.id)).join('')+'</div><h3>Administration</h3><div class="role-choices">'+p.identities.filter(x=>x.role!=='operative').map(x=>cvButton(x.codename,'practiceRole',x.id)).join('')+'</div>'+cvActions(cvLink('Open playtest guide','Playtest guide'),cvButton('Refresh','refresh'),cvButton('Exit playtest','leavePractice')));
}

async function cvSwitchPractice(value){
  const [actor,page,focus]=value.split('|');
  await api('core/practice/switch?op='+encodeURIComponent(cv.op),{actor});
  cv.page=page||'';
  cv.focus=focus??'';
  cv.notice='';
  cv.filter='Messages';
  cv.review=[];cv.selectedTransmission=null;
  await cvRefresh(false);
  cv.filter='Messages';
}

function cvPracticeGuide(s){
  const p=s.practice;
  const control=p.identities.find(a=>a.role==='control');
  const player=p.identities.find(a=>a.id===p.primary);
  const adjudicator=p.identities.find(a=>a.role==='adjudicator')??control;
  const holder=(type,name)=>p.identities.find(a=>a.codename===name&&a.holdings?.some(x=>x.type===type))||
    p.identities.find(a=>a.holdings?.some(x=>x.type===type));
  const openAs=(label,actor,page,focus='')=>actor?cvButton(label,'practiceRole',[actor.id,page,focus].join('|')):'';
  const openInventory=(type,a)=>openAs('Open '+type+' as '+a?.codename,a,'Protocols','asset-'+type);
  const active=s.phase==='active';
  const ready=p.identities.filter(a=>a.role==='operative'&&a.state==='enrolled').length;
  const setup=p.primaryState!=='enrolled'?'<p>Join as ALDER to open your operative profile.</p>'+cvActions(openAs('Enrol as ALDER',player,'Command Centre','join')):
    !p.ranked?'<p>Save your starting asset preferences as ALDER. Then you can enrol the other four synthetic operatives.</p>'+
      cvActions(openAs('Set ALDER’s loadout preferences',player,'Preferences','loadout-preferences')):
      p.canPrepare?'<p>ALDER’s preferences are saved. Enrol the other synthetic operatives with prepared rankings.</p>'+
        cvForm('prepareTestRoster',cvActions(submit('Enrol four test operatives'))):
        ['enrolment','validated','scheduled','draft'].includes(s.phase)?'<p>'+ready+' of 5 operatives enrolled. Test Mission Control validates the roster and authorises the draw.</p>'+
          cvActions(openAs('Open Test Mission Control',control,'Mission Control','operation-controls')):
          '<p>Starting loadouts were allocated when Test Mission Control authorised the operation.</p>';

  const a=holder('REASSIGN','BIRCH'), b=holder('DIVERT','DOGWOOD'), c=holder('COUNTER','CEDAR');
  const pendingRole=p.identities.find(x=>x.id===p.pendingIntervention?.target);
  const interventions='<p>As '+e(a?.codename??'an operative holding REASSIGN')+', target '+e(b?.codename??'an operative holding DIVERT')+
    '. Switch to the recipient and redirect to '+e(c?.codename??'an operative holding COUNTER')+'. Switch again to block the redirect.</p>'+
    cvActions(openInventory('REASSIGN',a),openAs('Open '+pendingRole?.codename+'’s incoming request',pendingRole,'Transmissions',p.pendingIntervention?.id));
  const decoy=holder('DECOY','CEDAR'), trace=holder('TRACE','ELM');
  const scouts=p.identities.filter(a=>a.holdings?.some(x=>x.type==='RECON'));
  const needsTrace=trace&&!p.investigated.includes(trace.id);
  const needsDecoy=decoy&&!p.investigated.includes(decoy.id);
  const scoutForTrace=needsTrace?scouts.find(a=>a.id!==trace.id&&
    (!needsDecoy||scouts.some(other=>other.id!==a.id&&other.id!==decoy.id)))??scouts.find(a=>a.id!==trace.id):null;
  const scoutForDecoy=needsDecoy?scouts.find(a=>a.id!==scoutForTrace?.id&&a.id!==decoy.id):null;
  const intelligence='<p>Arm DECOY as its holder, then send a RECON to that operative. Send a second RECON to the TRACE holder, then switch to that operative and reveal the investigator. The results appear in Archive.</p>'+
    (decoy?'<p>DECOY holder · '+e(decoy.codename)+(scoutForDecoy?' · Send RECON as '+e(scoutForDecoy.codename):'')+'</p>':'')+
    (trace?'<p>TRACE holder · '+e(trace.codename)+(scoutForTrace?' · Send RECON as '+e(scoutForTrace.codename):'')+'</p>':'')+
    cvActions(openInventory('DECOY',decoy), openAs('RECON for DECOY test',scoutForDecoy,'Protocols','asset-RECON'),
      openAs('RECON for TRACE test',scoutForTrace,'Protocols','asset-RECON'),openInventory('TRACE',trace));
  const mover=holder('REDEPLOY','DOGWOOD');
  const redeploy='<p>Use REDEPLOY on one of the holder’s own active missions. The replacement keeps the same difficulty and slot.</p>'+
    cvActions(openInventory('REDEPLOY',mover));

  const badges=Object.entries(cvAsset).map(([type])=>{
    const current=holder(type,'');
    const exercised=p.used.includes(type);
    return '<li><strong>'+e(type)+'</strong><span>'+e(exercised?'Tried':current?'Held by '+current.codename:'Awaiting allocation')+'</span></li>';
  }).join('');
  const game=active?cvDetails('Interventions · REASSIGN, DIVERT and COUNTER',interventions,'practice-interventions')+
    cvDetails('Intelligence · DECOY, RECON and TRACE',intelligence,'practice-intelligence')+
    cvDetails('Replace your own mission · REDEPLOY',redeploy,'practice-redeploy'):
    cvNotice(p.used.length?'Competitive actions have closed. Outcomes remain in each operative’s Transmissions.':'Tactics become available after the starting draw.');

  const goTime=(checkpoint,label,explanation)=>cvConfirm('advanceTestClock','',label,explanation,cvValue('checkpoint',checkpoint));
  const supply=p.checkpoints.resupply?
    '<p>Sign up as an operative before advancing the test clock. The priority question is optional. After allocation, eligible operatives can exchange one unused asset.</p>'+
    cvActions(openAs('Open ALDER’s resupply sign-up',player,'Protocols','resupply-signup'))+
    (p.resupplyOptIns?goTime('resupply','Advance to resupply',p.resupplyOptIns+' operative(s) signed up. This closes sign-up and allocates their additional assets.'):
      cvNotice('At least one operative must sign up before the guide advances to resupply.')):
    p.resupplied?'<p>'+p.resupplied+' operative(s) received an asset. '+(p.exchange?'An exchange was completed.':'Check each enrolled operative’s inventory for an exchange option.')+'</p>'+
      cvActions(openAs('View ALDER’s resupply outcome',player,'Protocols','resupply-section')):
      cvNotice(['debrief','archived','verification'].includes(s.phase)?'Resupply is closed.':'Resupply availability follows the operation schedule.');
  const close=p.checkpoints.close?
    '<p>Report fictional mission results from Operation. Switch to the chosen witnesses to confirm them in Transmissions. Three verified missions open final verification early. You can also advance to the scheduled close.</p>'+
    cvActions(openAs('Open ALDER’s missions',player,'Missions','mission-section'))+
    goTime('close','Advance to scheduled close','This closes competitive play and opens final verification. Review your asset and resupply actions before continuing.'):
    p.checkpoints.verification?'<p>Switch to each operative to complete check-in, or advance to the deadline. The independent adjudicator reviews disputes.</p>'+
      cvActions(openAs('Open ALDER’s check-in',player,'Command Centre','check-in'),openAs('Open the review queue',adjudicator,'Review queue'))+
      goTime('verification','Advance to verification deadline','Advance to the reporting deadline. Unresolved claims require independent adjudication before a result can be announced.'):
      s.winners===undefined?cvNotice('The operation concludes after an early win or the scheduled close.'):
        cvMessage('Debrief',cvNotice(s.winners.length?'Verified result · '+s.winners.join(', '):'No operative reached three verified missions.')+
          cvActions(openAs('View the player archive',player,'Past operations'),openAs('Open Test Mission Control',control,'Mission Control','operation-controls')));

  return '<div class="core-overview"><div><p class="core-kicker">'+e(s.name)+'</p><h1 tabindex="-1">Playtest guide</h1></div>'+
    '<span class="practice-badge">'+e(s.status)+'</span></div>'+
    '<p>Use Test controls to play each side. The guide shows who holds the seven test assets. Each operative’s missions and inbox stay in their own view.</p>'+
    cvMessage('Enrolment and starting loadout',setup)+
    cvMessage('Try the seven assets','<ul class="practice-assets">'+badges+'</ul>'+game+
      (p.checkpoints.intervention?goTime('intervention','Advance to the response deadline','Use this to try timeout behaviour. Respond first if you want to use DIVERT or COUNTER manually.'):'') )+
    cvMessage('Narrative correspondence',p.checkpoints.story?goTime('story','Advance to next story transmission','Advance the synthetic clock to the next eligible narrative milestone.'):cvNotice('No active story milestone remains.'))+cvMessage('Resupply',supply)+cvMessage('Final verification and debrief',close)+
    (p.actor===control.id?cvMessage('Start over',
      cvConfirm('freshPractice','','Start a fresh rehearsal',
        'Create a new synthetic roster and clear the board for this session. The previous rehearsal record is kept.')):'');
}
