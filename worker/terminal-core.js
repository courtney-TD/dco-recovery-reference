const terminalWorkspaceFromURL=()=>new URLSearchParams(location.search).get('workspace')==='recruitment'?'recruitment':'operations';
let terminalWorkspace=terminalWorkspaceFromURL();
const coreTestLogin=new URLSearchParams(location.search).get('test-login')==='1';
const terminalWorkspaceURL=workspace=>workspace==='operations'?'/?workspace=operations':'/';
const cv={directory:null,data:null,page:'',notice:'',review:[],busy:false,filter:'Messages'};
const cvDate=(time,seconds=false)=>time?new Intl.DateTimeFormat('en-GB',{
  timeZone:'Africa/Johannesburg',dateStyle:'medium',timeStyle:seconds?'medium':'short'
}).format(time)+' SAT':'—';
const cvInput=time=>new Date((time??(cv.data?.practice?cv.data.serverTime:Date.now()))+7200000).toISOString().slice(0,19);
const cvStatus=value=>({pending:'Awaiting response',confirmed:'Confirmed',disputed:'Under review',caught:'Caught',denied:'Denied',
  already:'Already completed',closed:'Closed',replaced:'Replaced',blocked:'Blocked',overturned:'Credit revised',
  unavailable:'Original mission retained',superseded:'Closed after mission decision',withdrawn:'Closed after withdrawal',rejected:'Rejected'}[value]??value);
const cvAsset={
  REASSIGN:'Ask another operative to replace one random mission. They have eight working hours to respond.',
  RECON:'Get one partial clue about another operative’s mission. They get an anonymous notice.',
  COUNTER:'Block a replacement request and keep your mission. Open the request to use it.',
  DIVERT:'Redirect an incoming replacement to another eligible operative. You keep your mission.',
  REDEPLOY:'Replace one of your own active missions with a comparable assignment.',
  DECOY:'Arm a false clue for the next eligible investigation against you.',
  TRACE:'Privately identify an operative who investigated you.'
};
const cvIcon={ 'Past operations':'Operations','Command Centre':'Briefing',Missions:'Mission library',Protocols:'Intelligence',Transmissions:'Transmissions',Personnel:'Profile',Archive:'Intelligence',
  'Help & Protocols':'Intelligence','Mission Control':'Operations','Mission review':'Mission library','Review queue':'Verification',
  'Transmission management':'Transmissions','Archive':'Intelligence','Delivery health':'Activity log','Operation directory':'Operations','Playtest guide':'Intelligence',Disconnect:'Disconnect'};
const cvButton=(label,action,value='',primary=false)=>'<button type="button" data-core="'+e(action)+'" data-value="'+e(value)+'"'+
  (primary?' class="primary"':'')+'>'+e(label)+'</button>';
const cvForm=(action,content,id='')=>'<form class="core-form" data-core-form="'+e(action)+'">'+hidden('id',id)+
  '<div class="core-error error-box" role="alert"></div>'+content+'</form>';
const cvLink=(label,page,id='')=>cvButton(label,'go',page+'|'+id);
const cvDetails=(title,body,id='')=>'<details class="core-item" data-search="'+e(title.replace(/<[^>]+>/g,''))+'"'+(id?' id="core-'+e(id)+'"':'')+'><summary>'+title+'</summary><div class="core-detail">'+body+'</div></details>';
const cvActions=(...contents)=>'<div class="actions core-actions">'+contents.join('')+'</div>';
const cvValue=(name,value)=>hidden(name,value);
const cvWhen=time=>field('When it happened (SAT)','actual',cvInput(time),'type="datetime-local" step="1" required'+
  (time?'':' data-core-now="1"'));
const cvChoices=items=>[['','Choose an operative'],...items.map(p=>[p.id,p.codename])];
const cvRanks=(ranking=[])=>'<fieldset class="core-rank"><legend>Preferred protocols</legend><p class="muted">Rank capabilities in preference order. Select again to remove.</p><div class="rank-choices v3-rank">'+Object.keys(cvAsset).map(type=>'<button type="button" data-core="rankProtocol" data-value="'+type+'" data-rank-name="'+type+'" aria-pressed="'+ranking.includes(type)+'"><span class="v3-rank-number">'+(ranking.includes(type)?ranking.indexOf(type)+1:'+')+'</span><span><strong>'+e(type)+'</strong><small>'+e(cvAsset[type])+'</small></span></button>').join('')+'</div>'+Array.from({length:7},(_,i)=>'<input type="hidden" data-core-rank name="rank'+i+'" value="'+e(ranking[i]??'')+'">').join('')+'</fieldset>';

const cvConfirm=(action,id,label,message,values='',focus='')=>'<div class="confirmation-action"'+(focus?' id="core-'+e(focus)+'" tabindex="-1"':'')+'>'+cvButton(label,'confirmAction',JSON.stringify({action,id,label,message,values}),['enrolment','validate','authorise','resume','checkIn'].includes(action))+'</div>';

const cvNotice=(text)=>'<p class="muted">'+e(text)+'</p>';
const cvMessage=(title,body,id='')=>'<section class="core-section"'+(id?' id="core-'+e(id)+'" tabindex="-1"':'')+'><h2>'+e(title)+'</h2>'+body+'</section>';

function terminalWorkspaceSwitcher(isLogin=false){
  const items=[['operations','Admin']];
  if(isLogin)return '';
  return '<div class="workspace-switch" role="group" aria-label="Directorate sections">'+
    items.map(([id,label])=>'<button type="button" data-do="workspace" data-value="'+id+'" aria-pressed="'+
      (terminalWorkspace===id)+'">'+label+'</button>').join('')+'</div>';
}
function terminalFrame({meta,label,identity,navigation,disconnect,className,content,switcher=terminalWorkspaceSwitcher()}){
  terminal.classList.add('auth-screen');
  terminal.innerHTML=brand(meta)+'<div class="layout"><nav class="rail" aria-label="Terminal navigation">'+
    switcher+navigation+disconnect+
    '</nav><main id="main-content" class="main '+e(className)+'">'+
    content+'</main></div>'+footer(true);
}
async function switchTerminal(workspace,{historyEntry=true}={}){
  const [target,page]=workspace.split('|');
  workspace=target;
  const changed=terminalWorkspace!==workspace;
  if(historyEntry&&(changed||location.pathname==='/core'))history.pushState(null,'',terminalWorkspaceURL(workspace));
  terminalWorkspace=workspace;
  try{
    if(workspace==='operations'){await cvRefresh();cvRender({focus:true})}
    else{if(page)view.page=page;await refresh();render();const title=$('main h1',terminal);if(title){title.tabIndex=-1;title.focus({preventScroll:true})}}
  }catch(failure){
    if(failure.status!==401)throw failure;
    view.data=null;cv.directory=null;cv.data=null;cv.op=null;cv.page='';
    login();
  }
}
window.addEventListener('popstate',()=>{
  if(terminalWorkspaceFromURL()!==terminalWorkspace)perform(null,()=>switchTerminal(terminalWorkspaceFromURL(),{historyEntry:false}));
});
async function cvOpenPractice(grant,fresh=false){
  const result=await api('core/practice/open',grant?{grant}:{fresh});
  cv.op=result.operation;cv.page='';cv.review=[];cv.notice='';
  terminalWorkspace='operations';
  if(grant)history.replaceState(null,'',terminalWorkspaceURL('operations'));
  await cvRefresh(false);
}
const cvMissionReportData=(m,slot,prior=false)=>({slot,revision:m.revision??m.id,targets:m.targets,objective:m.objective,condition:m.condition,when:m.caughtAt?m.caughtAt-1000:prior?m.until-1000:null,prior:prior||m.reportEarlier});
function cvEligibleReports(s){return s.slots.flatMap(slot=>[...(slot.report||slot.reportEarlier?[{key:slot.id+'|'+slot.revision,slot:slot.id,mission:slot,prior:false}]:[]),...slot.history.filter(m=>m.report).map(m=>({key:slot.id+'|'+m.id,slot:slot.id,mission:m,prior:true}))])}
function cvMissionReport(m,slot,s,prior=false){
  if(!m.report&&!m.reportEarlier)return '';
  return cvButton(m.reportEarlier?'Report earlier completion':'Report completion','reportMission',JSON.stringify(cvMissionReportData(m,slot,prior)),true);
}

function cvMissionActions(m,s){return cvActions(cvMissionReport(m,m.id,s),...(m.claim?[cvLink('View confirmation','Transmissions',m.claim)]:[]),...(m.redeploy?[cvButton('Use REDEPLOY','redeployMission',m.id)]:[]))}
function cvMission(m,s){
  return '<article class="mission-reader" id="core-'+e(m.id)+'" tabindex="-1"><h2>'+e(m.objective)+'</h2>'+
    (m.state!=='Active'?'<p class="mission-status">'+e(m.state)+'</p>':'')+
    '<p>'+e(m.condition)+'</p>'+cvMissionActions(m,s)+
    (m.history.length?cvDetails('Previous assignments',m.history.map(h=>'<p><strong>'+e(h.objective)+'</strong></p><p>'+e(h.condition)+'</p>'+cvMissionReport(h,m.id,s,true)).join('')):'')+'</article>';
}

function cvRequests(s){
  return [
    ...s.claims.filter(c=>c.respond).map(c=>({id:c.id,title:'Confirm a mission for '+c.actor})),
    ...s.requests.filter(c=>c.respond).map(c=>({id:c.id,title:'Respond to '+c.person+'’s suspicion'})),
    ...s.interventions.filter(i=>i.canRespond).map(i=>({id:i.id,title:'Review '+i.person+'’s replacement · Due '+cvDate(i.deadline)})),
    ...s.notices.filter(n=>n.ackRequired&&!n.acknowledged).map(n=>({id:n.id,title:'Acknowledge '+n.subject})),
    ...s.correspondence.filter(n=>n.metadata?.ack&&!n.acknowledged).map(n=>({id:n.id,title:'Acknowledge '+n.subject}))
  ];
}
function cvMissions(s){
  const focus=s.slots.find(m=>m.id===cv.focus);
  const selected=focus??s.slots.find(m=>m.id===cv.selectedMission)??s.slots.find(m=>!['Completed','Caught'].includes(m.state))??s.slots[0];
  cv.selectedMission=selected?.id;
  return terminalPage('Missions')+(s.slots.length?'<div class="mission-layout"><div class="mission-list" aria-label="Your missions">'+s.slots.map(m=>
    '<button type="button" data-core="selectMission" data-value="'+e(m.id)+'" aria-pressed="'+(m.id===selected.id)+'"><strong>'+e(m.objective)+'</strong>'+
    (m.state!=='Active'?'<span>'+e(m.state)+'</span>':'')+'</button>').join('')+'</div>'+cvMission(selected,s)+'</div>':cvNotice('Awaiting allocation.'));
}

function cvProtocols(s){
  return terminalPage('Protocols')+
    (s.interventions.some(x=>x.canRespond)?cvMessage('Incoming requests',s.interventions.filter(x=>x.canRespond).map(x=>cvIntervention(x,s)).join('')):'')+
    (s.holdings.length?s.holdings.map(([type,state])=>cvAssetView(s,type,state)).join(''):cvNotice('No unused protocols.'))+
    cvResupply(s)+cvActions(cvButton('Protocol reference','protocolReference'));
}
function cvDashboardMessages(s){
  return [...s.notices.filter(n=>n.type!=='action').map(n=>({id:n.id,subject:n.subject,at:n.at,unread:!n.read,
    sender:n.enrichment?.sender||'Mission Control',authored:!!n.enrichment||!!n.reference&&!n.reference.startsWith('CORE-'),ack:n.ackRequired&&!n.acknowledged,attachments:n.attachments??[]})),
    ...s.correspondence.map(n=>({id:n.id,subject:n.subject,at:Date.parse(n.created.includes('T')?n.created:n.created.replace(' ','T')+'Z'),
      unread:!n.read_at,sender:n.metadata?.sender||'Mission Control',authored:true,ack:n.metadata?.ack&&!n.acknowledged,attachments:n.metadata?.attachments??[]}))]
    .sort((a,b)=>b.at-a.at);
}
function cvDashboardActions(s){
  const actions=[],preparation=['enrolment','validated','scheduled'].includes(s.phase);
  const add=(title,info,label,action,value='',symbol='clipboard',due=null,priority=2)=>actions.push({title,info,label,action,value,symbol,due,priority});
  if(s.membership==='invited'&&['enrolment','validated'].includes(s.phase))add('Join the operation','Confirm your participation and accessibility preferences.','Join','dashboardJoin','','person',s.starts,1);
  if(s.membership==='enrolled'&&['enrolment','validated'].includes(s.phase)&&!s.preferences.ranking.length)add('Choose starting protocols','Set your protocol preferences before allocation.','Choose','dashboardPreferences','','layers',s.starts,1);
  for(const x of s.interventions.filter(x=>x.canRespond))add('Incoming intervention','Respond before '+cvDate(x.deadline)+'.','Respond','go','Transmissions|'+x.id,'shield',x.deadline,0);
  for(const x of s.claims.filter(x=>x.respond))add('Confirm a mission',x.actor+' requires your confirmation.','Review','go','Transmissions|'+x.id,'target',s.phase==='verification'?s.grace:null,1);
  for(const x of s.requests.filter(x=>x.respond))add('Suspicion received',x.person+' has questioned an interaction.','Respond','go','Transmissions|'+x.id,'shield',s.phase==='verification'?s.grace:null,1);
  for(const n of cvDashboardMessages(s).filter(n=>n.ack))add('Priority transmission',n.subject,'Open','go','Transmissions|'+n.id,'inbox',null,2);
  if(s.resupply.signUp&&!s.resupply.optedIn)add('Resupply available','Choose whether to participate before '+cvDate(s.resupply.at)+'.','View','go','Command Centre|resupply-section','layers',s.resupply.at,3);
  if(s.phase==='verification'){
    const mission=cvEligibleReports(s)[0];
    if(mission)add('Eligible mission reports','Report accomplishments completed before the cut-off.','Report','pickReport','','target',s.grace,2);
    if(s.canCheckIn)add('Final check-in','Confirm that your reports and responses are complete.','Check in','confirmAction',JSON.stringify({action:'checkIn',id:'',label:'Check in',message:'Confirm that your reports and responses are complete.',values:''}),'clipboard',s.grace,3);
  }
  if(s.winners!==undefined)add('Operation concluded',s.winners.length?'Verified winner'+(s.winners.length>1?'s':'')+': '+s.winners.join(', '):'Verified result: no winner.','View debrief','go','Past operations|','folder',null,0);
  return actions.sort((a,b)=>Number(!!b.due&&b.due-s.serverTime<=3600000)-Number(!!a.due&&a.due-s.serverTime<=3600000)||a.priority-b.priority||(a.due??Infinity)-(b.due??Infinity));
}
function cvMissionHand(s){
  return '<section class="v3-missions" id="core-mission-section" tabindex="-1"><div class="v3-section-head"><h2>Your missions</h2><span class="muted">'+s.slots.length+' assigned</span></div><div class="v3-mission-grid">'+s.slots.map(m=>{
    const claim=s.claims.find(c=>c.own&&c.id===m.claim)??s.claims.filter(c=>c.own&&c.slot===m.id).sort((a,b)=>b.submitted-a.submitted)[0];
    const report=m.report||m.reportEarlier?cvButton(m.reportEarlier?'Report earlier':'Report','reportMission',JSON.stringify(cvMissionReportData(m,m.id))):claim?cvLink('View report','Transmissions',claim.id):'';
    const footer=report+(m.redeploy?cvButton('REDEPLOY','redeployMission',m.id):'');
    return '<article class="v3-mission" data-mission-state="'+e(m.state)+'" id="core-'+e(m.id)+'" tabindex="-1"><button type="button" class="v3-mission-open" data-core="missionDetails" data-value="'+e(m.id)+'"><span class="v3-mission-meta"><span>M-'+String(m.position).padStart(2,'0')+'</span><span class="v3-mission-status">'+e(m.state==='Completed'?'Confirmed':m.state)+'</span></span><strong>'+e(m.objective)+'</strong><small>'+e(m.channel+' · '+m.targets+' witness'+(m.targets===1?'':'es'))+'</small></button>'+(footer?'<div class="v3-mission-footer">'+footer+'</div>':'')+'</article>';
  }).join('')+'</div></section>';
}
function cvIssued(s){
  return '<section class="v3-inventory"><div class="v3-section-head"><h2>Issued protocols</h2><span class="muted">'+s.holdings.length+' held</span></div>'+(s.holdings.map(([type,state])=>'<button type="button" class="v3-issued" id="core-asset-'+e(type)+'" data-core="protocolInspect" data-value="'+e(type)+'">'+cvProtocolSymbol(type)+'<span><strong>'+e(type)+'</strong><small>'+e(state==='armed'?'Armed':cvProtocolUnavailable(s,type,state)?'Standby':'Available')+'</small></span><span aria-hidden="true">›</span></button>').join('')||cvNotice('No unused protocols.'))+(s.spentProtocols?.length?'<p class="muted v3-spent">Spent · '+e(s.spentProtocols.join(' · '))+'</p>':'')+cvActions(cvButton('Protocol reference','protocolReference'))+'</section>';
}
function cvCommand(s){
  const eligible=cvEligibleReports(s),suspect=!!s.people.length&&(s.canPlay||s.canRecordChallenge);
  const preparation=['draft','enrolment','validated','scheduled'].includes(s.phase)||s.membership==='invited';
  const actions=cvDashboardActions(s).filter(x=>!['Resupply available','Eligible mission reports'].includes(x.title));
  const attention=actions.length?'<section class="dashboard-attention"><h2>Needs your attention</h2><div class="attention-list">'+actions.map(x=>'<div class="attention-row"'+(x.title==='Final check-in'?' id="core-check-in" tabindex="-1"':'')+'>'+icon(x.symbol)+'<div><h3>'+e(x.title)+'</h3><p>'+e(x.info)+'</p></div>'+cvButton(x.label,x.action,x.value,true)+'</div>').join('')+'</div></section>':'';
  const latest=cvDashboardMessages(s)[0],transmission=latest?'<section class="workspace-transmission"><div class="v3-section-head"><h2>Latest transmission</h2>'+cvLink('View inbox','Transmissions')+'</div><button type="button" class="latest-transmission-row" data-core="go" data-value="'+e('Transmissions|'+latest.id)+'"><span>'+e(latest.sender)+'</span><strong>'+e(latest.subject)+'</strong><small>'+e(cvDate(latest.at))+'</small></button></section>':'';
  if(['debrief','archived'].includes(s.phase))return cvArchive(s,cv.directory);
  if(preparation){const preparationAttention=actions.filter(x=>!['Join the operation','Choose starting protocols'].includes(x.title));const joined=s.membership==='enrolled',ranked=!!s.preferences.ranking.length;
    return terminalPage('Operation',s.name+' · '+s.status)+'<section class="v3-preparation"><h2>'+e(s.phase==='scheduled'?'Awaiting activation':'Prepare for the assessment')+'</h2><p class="muted">Missions and initial protocols are issued at activation.</p><div class="v3-prep-row"><div><strong>01 · Recruitment briefing</strong><p>Review the instructions sent to your private inbox.</p></div>'+cvLink('Read briefing','Transmissions')+'</div><div class="v3-prep-row" id="core-join"><div><strong>02 · Enrolment</strong><p>'+e(joined?'Participation confirmed.':'Confirm participation and accessibility.')+'</p></div>'+(joined?'<span>Complete</span>':s.membership==='invited'&&['enrolment','validated'].includes(s.phase)?cvButton('Join operation','dashboardJoin','',true):cvNotice(s.membership))+'</div><div class="v3-prep-row" id="core-loadout-preferences"><div><strong>03 · Starting protocol preferences</strong><p>'+e(ranked?'Preferences saved.':'Rank your preferred capabilities.')+'</p></div>'+(joined&&['enrolment','validated'].includes(s.phase)?cvButton(ranked?'Review preferences':'Choose preferences','dashboardPreferences','',!ranked):cvNotice(ranked?'Saved':'Awaiting enrolment'))+'</div><p>Scheduled start · '+e(cvDate(s.starts))+'</p></section>'+(preparationAttention.length?cvMessage('Needs your attention',preparationAttention.map(x=>'<div class="attention-row">'+icon(x.symbol)+'<div><h3>'+e(x.title)+'</h3><p>'+e(x.info)+'</p></div>'+cvButton(x.label,x.action,x.value,true)+'</div>').join('')):'')+cvResupply(s)+transmission;}
  const counts=s.slots.reduce((acc,m)=>(acc[m.state]=(acc[m.state]??0)+1,acc),{});
  if(s.phase==='verification')return terminalPage('Final verification',s.name+' · '+s.status,cvActions(...(eligible.length?[cvButton('Report earlier completion','pickReport','',true)]:[])))+
    '<div class="v3-summary"><div><strong>'+e(s.score)+' / 3</strong><span>Confirmed missions</span><div class="v3-progress">'+[0,1,2].map(i=>'<i'+(i<s.score?' class="filled"':'')+'></i>').join('')+'</div></div><div><strong>'+e(cvDate(s.grace))+'</strong><span>Verification closes</span></div></div>'+
    attention+'<div class="v3-operation-grid">'+cvMissionHand(s)+'<aside class="v3-operation-side">'+cvIssued(s)+cvResupply(s)+'</aside></div>'+transmission;
  return terminalPage('Operation',s.name+' · '+s.status,cvActions(...(eligible.length?[cvButton('Report completion','pickReport','',true)]:[]),...(suspect?[cvButton('Report suspicion','dashboardSuspicion')]:[])))+
    '<div class="v3-summary"><div><strong>'+e(s.score)+' / 3</strong><span>Confirmed missions</span><div class="v3-progress">'+[0,1,2].map(i=>'<i'+(i<s.score?' class="filled"':'')+'></i>').join('')+'</div></div><div><strong>'+e(s.status)+'</strong><span>Operation closes '+e(cvDate(s.ends))+'</span></div><div><strong>'+e(s.slots.length)+'</strong><span>Assignments · '+e((counts.Active??0)+' active · '+(counts.Completed??0)+' confirmed · '+(counts.Caught??0)+' caught')+'</span></div></div>'+attention+(actions.length?'':cvNotice('You’re up to date.'))+
    '<div class="v3-operation-grid">'+cvMissionHand(s)+'<aside class="v3-operation-side">'+cvIssued(s)+cvResupply(s)+transmission+'</aside></div>';
}

function cvAssetView(s,type,state,level=2){
  const reason=cvProtocolUnavailable(s,type,state);
  return '<article class="core-protocol" id="core-asset-'+e(type)+'" tabindex="-1"><header class="protocol-heading"><div class="protocol-name">'+cvProtocolSymbol(type)+'<h'+level+'>'+e(type)+'</h'+level+'></div><span class="status-tag">'+e(state==='armed'?'Armed':reason?'Unavailable':'Available')+'</span></header><p>'+e(cvAsset[type])+'</p>'+
    (reason?cvNotice(reason):cvButton('Use '+type,'quickProtocol',type))+'</article>';
}

function cvResupply(s){
  const q=s.resupply;if(!q.signUp&&!q.prompt&&!q.result&&!q.exchange&&!q.qualified)return '';
  const form=cvForm('resupply',check('Take part in this supply round','optIn',q.optedIn)+cvRanks(q.ranking)+cvActions(submit('Save resupply choice')));
  const challenge=q.prompt?cvForm('qualify','<p>'+e(q.prompt)+'</p>'+cvNotice('Correct completion earns allocation priority. '+(q.attemptsRemaining??3)+' attempts remaining.')+field('Your answer','answer','','required maxlength="70"')+cvActions(submit('Check answer'))):'';
  const exchange=q.exchange?cvForm('exchange','<p>Return a held protocol and draw a different one. Available until '+e(cvDate(q.exchangeUntil))+'.</p>'+select('Protocol to return','type',s.holdings.filter(([,status])=>status==='held').map(([type])=>type),'','required')+cvActions(submit('Confirm exchange'))):'';
  return '<section class="v3-allocation" id="core-resupply-section" tabindex="-1"><h2>Supplementary allocation</h2><p class="muted">'+e(cvDate(q.at))+' · One optional protocol</p>'+
    (q.signUp?'<div id="core-resupply-signup" tabindex="-1">'+cvNotice(q.optedIn?'Registered for this allocation':'Register and rank your preferred capabilities.')+(q.optedIn&&q.ranking.length?'<p class="muted">Preferences · '+e(q.ranking.map((type,i)=>(i+1)+'. '+type).join(' · '))+'</p>':'')+cvSetupTask(q.optedIn?'Review preferences':'Register for allocation','resupply-choice',form,!q.optedIn)+'</div>':'')+
    (challenge?'<div class="v3-opportunity" id="core-qualification" tabindex="-1"><strong>Special Operation</strong><p>Complete the optional challenge to earn allocation priority.</p>'+cvSetupTask('Inspect assignment','qualification-choice',challenge)+'</div>':'')+
    (q.qualified?cvNotice('Allocation priority earned.'):q.optedIn&&!q.prompt&&q.attemptsRemaining===0?cvNotice('Priority challenge attempts used. Your registration remains valid.'):'')+
    (q.result?'<p>Received <strong>'+e(q.result)+'</strong>.</p>':'')+(exchange?'<div id="core-exchange" tabindex="-1">'+cvSetupTask('Exchange unused protocol','exchange-choice',exchange)+'</div>':'')+'</section>';
}

function cvClaim(c){
  const response=c.respond?cvForm('answerClaim',cvActions(
    '<button class="primary" type="submit" name="answer" value="confirm">Confirm interaction</button>',
    '<button type="submit" name="answer" value="dispute">Dispute report</button>'),c.id):'';
  return cvDetails('<span class="core-item-title">'+e(c.own?'Your mission report':'Confirmation for '+c.actor)+'</span><span class="core-state">'+e(cvStatus(c.status))+'</span>',
    (c.respond?'<p><strong>Did you take part in this interaction with '+e(c.actor)+'?</strong></p>':'')+'<p>'+e(c.objective)+'</p>'+(c.condition?'<p><strong>Success condition</strong><br>'+e(c.condition)+'</p>':'')+'<p class="muted">Interaction · '+e(cvDate(c.actual,true))+'</p>'+
    (c.waiting.length&&c.status==='pending'?cvNotice('Waiting for '+c.waiting.join(', ')+'.'):'')+
    (c.reason?'<p>'+e(c.reason)+'</p>':'')+response,c.id);
}
function cvSuspicion(x,s){
  let response='';
  if(x.respond){
    const slotList=s.slots.filter(m=>x.slots.includes(m.id));
    response=cvActions(cvForm('answerSuspicion',cvValue('answer','denied')+submit('No, I wasn’t'),x.id))+
      (slotList.length?cvDetails('Yes, you caught me',cvForm('answerSuspicion',cvValue('answer','caught')+
        select('Identify your mission privately','slot',slotList.map(m=>[m.id,'Mission '+m.position+' · '+m.objective]),slotList[0].id,'required')+
        cvActions(submit('Confirm catch')),x.id)):'')+
      cvDetails('I’d already completed it',x.claims.length?cvForm('answerSuspicion',cvValue('answer','already')+
        select('Earlier accomplishment','claim',s.claims.filter(c=>x.claims.includes(c.id)).map(c=>[c.id,c.objective]),x.claims[0],'required')+
        cvActions(submit('Link accomplishment')),x.id):cvNotice('Submit the earlier accomplishment from its mission, then return here to link it.'))+
      (x.verbal?cvConfirm('answerSuspicion',x.id,'Dispute the timing','Mission Control will review the time of the verbal challenge.',cvValue('answer','disputed')):'');
  }
  return cvDetails('<span class="core-item-title">'+e(x.incoming?'Suspicion from '+x.person:'Suspicion sent to '+x.person)+'</span><span class="core-state">'+e(cvStatus(x.status))+'</span>',
    '<p>'+e(x.context)+'</p><p class="muted">'+e((x.verbal?'Verbal challenge · ':'')+cvDate(x.actual,true))+'</p>'+response,x.id);
}
function cvIntervention(x,s){
  const target=s.slots.find(m=>m.id===x.slot);
  const divert=x.divert.filter(m=>!m.reason);
  const options=x.canRespond?
    (x.hold?cvNotice('An accomplishment is awaiting confirmation. Replacement is on hold.'):'')+
    (x.accept?cvConfirm('respond',x.id,'Accept replacement','Your current mission will be replaced with one of the same difficulty.',cvValue('choice','accept')):'')+
    (x.counter?cvConfirm('respond',x.id,'Block with COUNTER','Uses your COUNTER. You keep the current mission.',cvValue('choice','COUNTER')):'')+
    (divert.length?cvDetails('Redirect with DIVERT',cvForm('respond',cvValue('choice','DIVERT')+
      select('Redirect to','target',cvChoices(divert.map(t=>({...t,codename:t.codename+(t.exposure?' · receives a clue about you':'')}))),'','required')+
      '<p>You keep your mission and use DIVERT. The next operative receives a new response window.</p>'+cvActions(submit('Confirm redirect')),x.id)):''):'';
  return cvDetails('<span class="core-item-title">'+e(x.incoming?'Replacement request from '+x.person:'Replacement request to '+x.person)+'</span><span class="core-state">'+e(cvStatus(x.status))+'</span>',
    (x.incoming&&target?'<p><strong>Mission '+target.position+'</strong> · '+e(target.objective)+'</p>':'')+
    (x.status==='pending'?'<p>Respond by '+e(cvDate(x.deadline))+'.</p>':'')+
    (x.incoming&&x.status==='pending'?cvNotice(x.autoCounter?'If you do nothing, your COUNTER will block it at expiry when available.':
      'If you do nothing, the mission will be replaced once any pending accomplishment is resolved.'):'')+options,x.id);
}
function cvTransmissions(s){
  const actions=[...s.claims.filter(c=>c.respond).map(c=>({id:c.id,title:'Confirm a mission for '+c.actor,at:c.actual,body:terminalDetailsBody(cvClaim(c)),kind:'Action required'})),
    ...s.requests.filter(x=>x.respond).map(x=>({id:x.id,title:'Suspicion from '+x.person,at:x.actual,body:terminalDetailsBody(cvSuspicion(x,s)),kind:'Action required'})),
    ...s.interventions.filter(x=>x.canRespond).map(x=>({id:x.id,title:'Replacement request from '+x.person,at:x.deadline,deadline:x.deadline,body:terminalDetailsBody(cvIntervention(x,s)),kind:'Action required'}))];
  const notices=s.notices.filter(n=>n.type!=='action').map(n=>({id:n.id,title:n.subject,sender:n.sender??'Mission Control',at:n.at,unread:!n.read,kind:n.ackRequired&&!n.acknowledged?'Acknowledgement required':'Correspondence',reference:n.resultReference??n.reference,body:terminalDetailsBody(cvCoreNote(n)).replace(/^<p class="muted">[^<]*<\/p>/,'')}));
  const correspondence=s.correspondence.map(m=>{
    const at=Date.parse(m.created.includes('T')?m.created:m.created.replace(' ','T')+'Z');
    return {id:m.id,title:m.subject,sender:m.metadata?.sender||'Mission Control',at,unread:!m.read_at,kind:m.metadata?.ack&&!m.acknowledged?'Acknowledgement required':'Recruitment correspondence',
      body:'<p class="muted">'+e(m.operation+' · '+(m.metadata?.sender||'Mission Control'))+'</p>'+txMessage(m)+
      (m.image?photograph(privateURL(m.image),'Photograph attached to the transmission','transmission-photo'):'')+

      (m.metadata?.ack&&!m.acknowledged?cvActions(cvButton('Acknowledge transmission','authoredAck',m.id,true)):'')};
  });
  const messages=[...notices,...correspondence].sort((a,b)=>b.at-a.at);
  const history=[...s.claims.filter(c=>!c.respond).map(c=>({id:c.id,title:'Mission report · '+cvStatus(c.status),at:c.actual,body:terminalDetailsBody(cvClaim(c)),kind:'Report'})),
    ...s.requests.filter(x=>!x.respond).map(x=>({id:x.id,title:'Suspicion · '+cvStatus(x.status),at:x.actual,body:terminalDetailsBody(cvSuspicion(x,s)),kind:'Suspicion'})),
    ...s.interventions.filter(x=>!x.canRespond).map(x=>({id:x.id,title:'Replacement · '+cvStatus(x.status),at:x.deadline,body:terminalDetailsBody(cvIntervention(x,s)),kind:'Intervention'}))].sort((a,b)=>b.at-a.at);
  // Intelligence is presented in the unified Archive.
  const pending=[...actions,...messages.filter(m=>m.kind==='Acknowledgement required')];
  const filters=[['Messages','Inbox'+(pending.length?' ('+pending.length+')':'')],['Waiting and history','History']];
  pending.sort((a,b)=>Number(!s.interventions.some(x=>x.canRespond&&x.id===a.id))-Number(!s.interventions.some(x=>x.canRespond&&x.id===b.id))||a.at-b.at); const pendingIds=new Set(pending.map(x=>x.id)); const recent=messages.filter(x=>!pendingIds.has(x.id)); if(cv.filter!=='Waiting and history')cv.filter='Messages'; const records=cv.filter==='Waiting and history'?history:[...pending,...recent];
  if(cv.focus&&[...pending,...history,...messages].some(x=>x.id===cv.focus))cv.selectedTransmission=cv.focus;
  const selected=records.find(m=>m.id===cv.selectedTransmission)??records[0];if(selected?.id!==cv.selectedTransmission)cv.markReadNext=true;cv.selectedTransmission=selected?.id;
  return terminalPage('Transmissions','',!s.test?button('Recruitment archive','workspace','recruitment|Transmissions'):'')+
    terminalTabs(filters,cv.filter,'filter')+
    (records.length?'<div class="inbox-layout"><div class="inbox-list" aria-label="Transmission list">'+records.map((m,index)=>(cv.filter==='Messages'&&index===0&&pending.length?'<h3 class="v3-inbox-group">Response required ('+pending.length+')</h3>':'')+(cv.filter==='Messages'&&index===pending.length?'<h3 class="v3-inbox-group">Correspondence</h3>':'')+'<button type="button" data-core="selectMessage" data-value="'+e(m.id)+'"'+(typeof m.unread==='boolean'?' data-read-state="'+(m.unread?'unread':'read')+'"':'')+' aria-pressed="'+(selected?.id===m.id)+'"'+(pendingIds.has(m.id)?' class="v3-pending-message"':'')+'><strong>'+e(m.title)+'</strong><span class="inbox-record-status">'+e(m.sender?m.sender+' · ':'')+(typeof m.unread==='boolean'?'<span class="message-read-label">'+(m.unread?'Unread':'Read')+'</span>':'')+e(m.kind==='Correspondence'||m.kind==='Recruitment correspondence'?'':(typeof m.unread==='boolean'?' · ':'')+m.kind)+'</span><time>'+e(m.deadline?'Respond by '+cvDate(m.deadline):cvDate(m.at))+'</time></button>').join('')+'</div>'+
      '<article class="inbox-reader" id="core-'+e(selected.id)+'" tabindex="-1"><header><h2>'+e(selected.title)+'</h2><p class="muted">'+e(selected.deadline?'Respond by '+cvDate(selected.deadline):cvDate(selected.at))+(typeof selected.unread==='boolean'?' · <span data-reading-status>'+ (selected.unread?'Unread':'Read')+'</span>':'')+'</p></header>'+selected.body+'</article></div>':
      '<div class="empty-state"><p>'+(cv.filter==='Messages'?'Your inbox is empty.':'No historical reports or requests.')+'</p></div>');
}

function cvLoadout(s){
  return cvForm('preference',check('I can take part in voice conversations','voice',s.preferences.voice)+
    check('I also agree to optional camera missions','camera',s.preferences.camera)+cvRanks(s.preferences.ranking)+cvActions(submit('Save preferences')));
}
function cvPreferenceRow(title,value,action=''){
  return '<div class="v3-preference-row"><div><strong>'+e(title)+'</strong><p>'+e(value)+'</p></div>'+action+'</div>';
}
function cvPreferences(s){
  const enrolled=s.membership==='enrolled',editable=enrolled&&['enrolment','validated'].includes(s.phase);
  const edit=editable?cvButton('Edit preferences','dashboardPreferences'):'';
  return terminalPage('Preferences','Personal participation and communication settings')+
    '<section class="v3-settings-section" id="core-loadout-preferences" tabindex="-1"><div class="v3-section-head"><h2>Participation</h2>'+edit+'</div>'+
    cvPreferenceRow('Voice conversations',s.preferences.voice?'Enabled':'Disabled')+
    cvPreferenceRow('Optional camera missions',s.preferences.camera?'Enabled':'Disabled')+
    cvPreferenceRow('Starting protocol ranking',s.preferences.ranking.length?s.preferences.ranking.join(' · '):'Awaiting submission')+
    (editable?'':cvNotice('Starting preferences are recorded for this operation.'))+'</section>'+
    (enrolled?'<section class="v3-settings-section"><h2>Operational defence</h2>'+cvPreferenceRow('Automatic COUNTER',s.preferences.autoCounter?'Enabled · use COUNTER when a response deadline is missed':'Disabled · respond manually',cvSetupTask('Edit','auto-counter',cvForm('autoCounter',check('Use COUNTER automatically if I miss a response deadline','enabled',s.preferences.autoCounter)+cvActions(submit('Save defence preference')))))+'</section>':'')+
    (enrolled&&!['debrief','archived'].includes(s.phase)?'<section class="v3-settings-section"><h2>Operation membership</h2>'+cvPreferenceRow('Participation','Enrolled in this operation',cvConfirm('withdraw','','Withdraw from the operation','You stop receiving new gameplay requests. Your account and prior activity are kept.'))+'</section>':'');
}

function cvPersonnel(s){
  return terminalPage('Personnel','Participating operatives · private objectives remain confidential')+
    (s.people.length?'<div class="person-list">'+s.people.map(person=>{
      const capabilities=['RECON','REASSIGN'].filter(type=>s.holdings.some(([t,status])=>t===type&&status==='held')&&s.targets[type]?.some(t=>t.id===person.id&&!t.reason));
      return '<article class="person-row v3-person-row"><div><h2>'+e(person.codename)+'</h2><span class="muted">Enrolled operative</span></div>'+cvActions(...capabilities.map(type=>cvButton(type,'targetProtocol',type+'|'+person.id)),...(s.canPlay||s.canRecordChallenge?[cvButton('Raise suspicion','suspectPerson',person.id)]:[]))+'</article>';
    }).join('')+'</div>':cvNotice('Enrolled operatives appear here.'));
}
function cvSuspicionDialog(person,s){
  const verbalOnly=!s.canPlay;
  return dialog(person?'Suspicion involving '+person.codename:'Report suspicion',cvForm('suspect',
    (person?cvValue('target',person.id):cvChoiceList('Which operative?','target',s.people))+
    '<p>Report a genuine suspected mission attempt that you took part in or directly witnessed.</p>'+
    select('Challenge type','verbal',[...(s.canPlay?[['','Ask “Is this a mission?”']]:[]),...(s.canRecordChallenge?[['1','Record a verbal challenge']]:[])],verbalOnly?'1':'','data-suspicion-type')+
    field('Interaction reference','interaction','','required maxlength="120"')+
    '<div data-suspicion-time'+(verbalOnly?'':' hidden')+'>'+cvWhen().replace('type="datetime-local"','type="datetime-local"'+(verbalOnly?'':' disabled'))+'</div>'+cvActions(submit('Send suspicion'))),{closeLabel:'Cancel'});
}

// Shared reference and settings rows follow the approved V3 prototype.
function cvReferenceRows(items){
  return '<div class="v3-reference-list">'+items.map(([title,copy,symbol])=>'<div class="v3-reference-row">'+(symbol?'<span class="v3-reference-symbol">'+cvProtocolSymbol(symbol)+'</span>':'')+'<div><strong>'+e(title)+'</strong><p>'+e(copy)+'</p></div></div>').join('')+'</div>';
}
function cvProtocolReference(){
  return cvReferenceRows(Object.entries(cvAsset).map(([type,copy])=>[type,copy,type]));
}
function cvGuide(){
  const rows=[
    ['Objective','Complete three verified accomplishments from six private assignments.'],
    ['Missions','Inspect the objective and success condition. Find a natural opportunity during an ordinary interaction with an enrolled operative. Report a genuine accomplishment and select the required witnesses.'],
    ['Witness requests','Respond to the interaction described in Transmissions. Disputes may require independent review.'],
    ['Suspicion','If someone suspects your attempt during the interaction, answer honestly. A correct catch closes that mission.'],
    ['Protocols','Two single-use protocols are issued initially. Contextual actions appear beside eligible records. Inspect each capability for its conditions and consequences.'],
    ['Archive','Read accessible records, enter references you discover, and inspect recovered evidence. Investigation is optional.'],
    ['Conduct','Respect refusal and availability. Keep play away from clients, real secrets, recordings and disruption to work.']
  ];
  return terminalPage('Field guide','A concise reference for the assessment')+
    '<section class="v3-guide-section" aria-label="Playing the assessment">'+cvReferenceRows(rows)+'</section>'+
    '<section class="v3-guide-section"><div class="v3-section-head"><h2>Protocol reference</h2>'+cvButton('Open reference','protocolReference')+'</div><p class="muted">Seven operational capabilities, each with its own eligibility and single-use rules.</p></section>';
}

function cvLifecycle(s){
  const count=s.roster.filter(p=>p.state==='enrolled').length;
  const next={
    draft:cvConfirm('enrolment','','Open enrolment','Invited operatives can consent and join.'),
    enrolment:count===5?cvConfirm('validate','','Validate operation','Check consent, approved missions and compatible reserves.'):cvNotice('Enrol '+(5-count)+' more operative(s) before validation.'),
    validated:s.test?cvConfirm('authorise','','Authorise test operation','Start the isolated operation at its scheduled time.'):cvNotice('Real-player authorisation remains disabled pending launch approval.'),
    scheduled:cvNotice('Allocation begins at '+cvDate(s.starts)+'.'),
    active:cvNotice('Competitive play is open. Outstanding requests remain private to the involved operatives.'),
    paused:cvConfirm('resume','','Resume operation','Outstanding deadlines move with the working calendar.'),
    verification:cvNotice('Resolve outstanding cases before final verification can lock the result.'),
    debrief:cvConfirm('archive','','Archive operation','The debrief and records remain available.'),
    archived:cvNotice('This operation and its records are archived.')
  };
  return next[s.phase]??'';
}
function cvControl(s){
  const enrolled=s.roster.filter(p=>p.state==='enrolled').length,approved=s.catalogue.filter(m=>m.approval_status==='approved').length;
  const cases=s.openClaims.length+s.latePending.length+s.openSuspicions.length+s.disclosed.length;
  const arc=s.classifiedArchive?.records??[],published=arc.filter(r=>r.published).length,ready=arc.filter(r=>r.ready).length;
  const tx=s.transmissions,missing=(tx?.library??[]).filter(x=>x.mediaFilename&&!tx.media?.[x.id]).length;
  const slack=s.slack,failed=slack?.failures?.length??0;
  const rows=[
    ['Personnel',enrolled+' of 5 enrolled',enrolled===5?'Ready':'Review','Manage roster','Personnel'],
    ['Mission catalogue',approved+' of '+s.catalogue.length+' approved',s.catalogueRelease?.approved?'Ready':'Review','Review catalogue','Mission review'],
    ['Transmission media',missing?missing+' listed recordings without associated media':'Listed recordings associated',missing?'Review':'Ready','Review media','Transmission management'],
    ['Archive',published+' published · '+ready+' complete · '+arc.length+' records',arc.length&&published===arc.length?'Ready':'Review','Review archive','Archive'],
    ['Adjudication',s.adjudicator??(s.test?'Test controller':'Independent identity required'),s.adjudicator||s.test||s.controllerParticipates?'Ready':'Review','View settings','Configuration'],
    ['Slack delivery',slack?.connected?(slack.enabled?'Connected · delivery enabled':'Connected · delivery disabled'):'Connection requires verification',failed?'Review':slack?.connected&&slack.enabled?'Ready':'Optional','Delivery health','Delivery health'],
    ['Scheduler',s.dueFailures?'Deadline processing needs attention':s.practice?'Simulated clock':'Review delivery sources',s.dueFailures?'Review':'Inspect','System health','Delivery health']
  ];
  const secondary=(s.phase==='active'?cvConfirm('pause','','Pause operation','Hold competitive actions and working deadlines.'):'')+
    (['active','paused','scheduled'].includes(s.phase)?cvForm('extend',field('New closing date (SAT)','ends',cvInput(s.ends),'type="datetime-local" step="1" required')+area('Reason for extension','reason','','required maxlength="400"')+cvActions(submit('Confirm extension'))):'')+
    (['active','paused'].includes(s.phase)?cvConfirm('conclude','','Open final verification','End competitive play and begin final verification.',area('Reason for conclusion','reason','','required maxlength="400"')):'');
  return terminalPage('Mission Control',s.name+' · '+(s.practice?'Isolated rehearsal':'Operation management'),secondary?cvSetupTask('Manage operation','operation-actions',secondary):'')+
    '<div class="v3-admin-summary"><div><strong>'+e(s.status)+'</strong><small>Operation phase</small></div><div><strong>'+enrolled+' / 5</strong><small>Enrolled</small></div><div><strong>'+approved+'</strong><small>Approved missions</small></div>'+(s.canAdjudicate?'<div><strong>'+cases+'</strong><small>Open cases</small></div>':'')+'</div>'+
    cvMessage('Next step',cvLifecycle(s),'operation-controls')+
    (s.canAdjudicate&&cases?'<section class="v3-admin-alert"><strong>'+cases+' cases need review</strong>'+cvLink('Open adjudication','Review queue')+'</section>':'')+
    '<div class="v3-control-split"><div>'+cvMessage('Readiness and service status','<div class="v3-readiness">'+rows.map(([name,description,status,label,page])=>'<div class="v3-readiness-row"><div><strong>'+e(name)+'</strong><small>'+e(description)+'</small></div><span class="v3-readiness-state" data-status="'+e(status)+'">'+e(status)+'</span>'+cvLink(label,page)+'</div>').join('')+'</div>')+'</div><aside class="v3-control-aside"><section class="v3-schedule-panel"><h2>Operation schedule</h2>'+cvReferenceRows([['Working hours','Mon–Fri · '+String(s.calendar?.opens??9).padStart(2,'0')+':00–'+String(s.calendar?.closes??17).padStart(2,'0')+':00 SAT'],['Start',cvDate(s.starts)],['Close',cvDate(s.ends)],['Resupply',cvDate(s.resupplyAt)]])+cvActions(cvLink('View configuration','Configuration'))+'</section></aside></div>'+
    (!s.test?cvNotice('Real-player activation remains disabled pending launch approval.'):cvNotice('This operation is isolated from real players.'));
}

const cvSetupTask=(label,key,body,primary=false)=>cvButton(label,'setupDialog',key,primary)+'<template id="setup-'+key+'" data-title="'+e(label)+'">'+body+'</template>';
const cvSettingRow=(title,description,actions='')=>'<section class="admin-setting-row"><div><h2>'+e(title)+'</h2><div class="muted">'+description+'</div></div><div class="admin-row-actions">'+actions+'</div></section>';
function cvConfiguration(s){
  const editable=['draft','enrolment','validated'].includes(s.phase);
  return terminalPage('Operation settings')+
    '<div class="admin-settings">'+cvSettingRow('Schedule',detail([['Start',cvDate(s.starts)],['Close',cvDate(s.ends)],['Resupply',cvDate(s.resupplyAt)]]),(!s.test&&editable?cvSetupTask('Edit schedule','schedule',cvForm('configure',cvScheduleFields(s)+cvActions(submit('Save schedule')))):''))+
    cvSettingRow('Participation',e(s.controllerParticipates?'You play and manage this operation.':s.adjudicator?'Adjudicator: '+s.adjudicator:'Choose who plays and manages disputes.'),
      (!s.controllerParticipates&&!s.test&&editable?cvSetupTask('Edit participation','participation-options',
        (!s.adjudicator?'<section class="admin-dialog-section"><h3>Play with this account</h3>'+cvNotice('You will also manage the operation and adjudicate disputes.')+cvForm('controllerParticipation',field('Your operative codename','codename',cv.directory.codename,'required maxlength="40"')+field('Type CONTROLLER ALSO PLAYS','confirm','','required')+cvActions(submit('Save participation')))+'</section>':'')+
        (s.invitationChoices.length?'<section class="admin-dialog-section"><h3>Independent adjudicator</h3>'+cvForm('appointAdjudicator',cvChoiceList('Choose a person','target',s.invitationChoices.map(x=>({id:x.id,label:x.codename})))+cvActions('<button type="submit">Appoint adjudicator</button>'))+'</section>':'')):''))+
    (editable?cvSettingRow('Resupply challenge','An optional puzzle to unlock resupply.',cvSetupTask('Edit challenge','challenge',cvForm('qualification',area('Challenge','prompt','','required maxlength="450"')+field('Accepted answer','solution','','required maxlength="70"')+cvActions(submit('Save challenge'))))):'')+cvSlackConfiguration(s)+'</div>';
}
function cvRoster(s){
  const editable=['draft','enrolment','validated'].includes(s.phase);
  const invite=s.canInvite&&editable&&s.invitationChoices.length?cvSetupTask('Invite operative','invite',cvForm('invite',cvChoiceList('Choose a person','target',s.invitationChoices.map(x=>({id:x.id,label:x.codename})))+cvActions(submit('Invite operative'))),true):'';
  return terminalPage('Personnel',s.roster.length+' operatives','<div class="admin-toolbar">'+invite+(s.canInvite&&editable&&!s.controllerParticipates?'<span class="admin-tertiary">'+button('Manage accounts','workspace','recruitment|Personnel')+'</span>':'')+'</div>')+
    (s.roster.length?'<div class="collection-tools">'+field('Find an operative','rosterSearch','','type="search" data-collection-search="core-roster-list"')+select('Enrolment','rosterState',[['','All statuses'],...Array.from(new Set(s.roster.map(p=>p.state))).map(x=>[x,x])],'','data-collection-select="core-roster-list"')+'</div><div class="v3-register-scroll"><table class="v3-register"><thead><tr><th>Operative</th><th>Enrolment</th><th>Slack</th><th>Action</th></tr></thead><tbody id="core-roster-list">'+s.roster.map(p=>{const link=s.slack?.links.find(l=>l.actor===p.id);return '<tr data-collection-item data-filter="'+e(p.state)+'" data-search="'+e(p.codename+' '+p.state)+'"><td>'+e(p.codename)+'</td><td>'+e(p.state)+'</td><td>'+e(link?(link.enabled?'Connected':'Disabled'):'Not linked')+'</td><td>'+cvButton('Edit Slack','slackIdentity',p.id)+'</td></tr>'}).join('')+'<tr data-filter-empty hidden><td colspan="4">No matching operatives.</td></tr></tbody></table></div>':cvNotice('No operatives yet. Invite someone to begin.'));
}

function cvCatalogue(s){
  const review=['draft','enrolment','validated'].includes(s.phase);
  const approve=review&&s.catalogueRelease&&!s.catalogueRelease.approved?cvSetupTask('Approve catalogue','approve-catalogue',cvNotice('Approve the frozen v3.2 release for this operation before allocating assignments.')+cvForm('approveRelease',field('Type APPROVE v3.2','confirm','','required pattern="APPROVE v3.2"')+cvActions(submit('Approve catalogue'))),true):'';
  const manage=review?cvSetupTask('Manage catalogue','manage-catalogue',
    (!s.practice?'<section class="admin-dialog-section"><h3>Import from CSV</h3>'+cvForm('import',cvNotice('Valid revisions are held for review.')+'<label>Mission CSV file<input type="file" name="csv" accept=".csv,text/csv" required></label>'+cvActions(submit('Upload and validate')))+'</section>':'')+
    '<section class="admin-dialog-section"><h3>Replace catalogue</h3>'+cvNotice('Replace the current prelaunch catalogue with the frozen v3.2 release.')+cvForm('importRelease',field('Type IMPORT v3.2','confirm','','required pattern="IMPORT v3.2"')+cvActions('<button type="submit">Replace catalogue</button>'))+'</section>'):'';
  return terminalPage('Mission catalogue',s.catalogue.length+' missions · '+s.catalogue.filter(m=>m.approval_status==='approved').length+' approved','<div class="admin-toolbar">'+approve+'<span class="admin-tertiary">'+manage+'</span></div>')+
    (cv.review.length?cvMessage('Import results',cvDetails('View row dispositions',cv.review.map(row=>
      '<p>'+e('Row '+row.line+' · '+row.reference+' · '+row.status+(row.reasons.length?' · '+row.reasons.join(' '):''))+'</p>').join(''),'import-results')):'')+
    '<section class="admin-collection"><div class="collection-tools">'+field('Find a mission','catalogueSearch','','type="search" data-collection-search="core-catalogue-list"')+
    select('Approval status','catalogueStatus',[['','All statuses'],...Array.from(new Set(s.catalogue.map(m=>m.approval_status))).map(x=>[x,x])],'','data-collection-select="core-catalogue-list"')+'</div>'+
    '<div class="v3-register-scroll"><table class="v3-register"><thead><tr><th>Reference</th><th>Assignment</th><th>Channel</th><th>Witnesses</th><th>Status</th><th>Action</th></tr></thead><tbody id="core-catalogue-list">'+s.catalogue.map(m=>'<tr data-collection-item data-filter="'+e(m.approval_status)+'" data-search="'+e([m.reference,m.objective,m.difficulty,m.channel,m.family,m.approval_status].join(' '))+'"><td>'+e(m.reference)+'</td><td>'+e(m.objective)+'</td><td>'+e(m.channel)+'</td><td>'+e(m.target_count)+'</td><td>'+e(m.approval_status)+'</td><td>'+cvButton('Inspect','catalogueInspect',m.id)+'</td></tr>').join('')+'<tr data-filter-empty'+(s.catalogue.length?' hidden':'')+'><td colspan="6">No missions match your search.</td></tr></tbody></table></div></section>';
}
function cvCatalogueDetail(s,m){
  return '<h3>'+e(m.objective)+'</h3><p><strong>Success condition</strong></p><p>'+e(m.success_condition)+'</p><p class="muted">'+e(m.difficulty+' · '+m.channel+' · '+m.family+' · '+m.target_count+' participants')+'</p><p>RECON clue · '+e(m.recon_clue)+'</p>'+
    (['draft','enrolment','validated'].includes(s.phase)&&m.approval_status==='draft'?cvForm('approve',cvActions('<button type="submit" name="decision" value="approved" class="primary">Approve revision</button>','<button type="submit" name="decision" value="rejected">Reject draft</button>'),m.id):'');
}
let cvReviewScope='',cvReviewSelection='';
function cvReview(s){
  const scope=JSON.stringify([s.id,s.mode,s.identity,s.practice?.actor]);if(scope!==cvReviewScope){cvReviewScope=scope;cvReviewSelection=''}
  const reason=()=>area('Reason for this decision','reason','','required maxlength="400"');
  const decisions=(yes,no,enabled=true)=>cvActions(
    (enabled?'<button class="primary" type="submit" name="decision" value="'+e(yes[0])+'">'+e(yes[1])+'</button>':''),
    '<button type="submit" name="decision" value="'+e(no[0])+'">'+e(no[1])+'</button>');
  const claims=[...s.openClaims,...s.latePending,...s.reviewable].map(c=>({id:'claim:'+c.id,title:c.actor+' · '+cvStatus(c.status),kind:'Mission claim',body:
    '<h3>Reported objective</h3><p>'+e(c.objective)+'</p>'+(c.condition?'<h3>Success condition</h3><p>'+e(c.condition)+'</p>':'')+'<p class="muted">Interaction · '+e(cvDate(c.actual,true))+'</p>'+
    (c.status==='confirmed'?cvForm('overturn',reason()+cvActions(submit('Overturn credit')),c.id):
      cvForm('decideClaim',reason()+decisions(['approve','Approve accomplishment'],['reject','Reject claim']),c.id))}));
  const suspicions=s.openSuspicions.map(x=>({id:'suspicion:'+x.id,title:x.actor+' and '+x.target,kind:'Suspicion dispute',body:
    '<h3>Interaction reference</h3><p>'+e(x.context)+'</p><p class="muted">'+e(cvDate(x.actual,true))+'</p>'+cvForm('decideSuspicion',
      reason()+decisions(['caught','Confirm catch'],['denied','Close challenge'],x.hasSlot),x.id)}));
  const replacements=(s.disclosed??[]).map(x=>({id:'replacement:'+x.id,title:x.person+' · Mission '+x.position,kind:'Disclosed assignment',body:cvForm('replaceDisclosed',
    reason()+cvActions(submit('Issue comparable replacement')),x.id)}));
  const cases=[...claims,...suspicions,...replacements],selected=cases.find(x=>x.id===cvReviewSelection)??cases[0];
  cvReviewSelection=selected?.id??'';
  return terminalPage('Adjudication',cases.length+' cases for review')+'<div class="v3-review-workspace"><section class="v3-review-index"><h2>Case register</h2>'+ (cases.length?cases.map(x=>'<button type="button" data-core="reviewSelect" data-value="'+e(x.id)+'" aria-pressed="'+(selected?.id===x.id)+'"><strong>'+e(x.title)+'</strong><small>'+e(x.kind)+'</small></button>').join(''):'<p class="muted">No mission claims require review.</p>')+'</section><article class="v3-review-reader" tabindex="-1" id="v3-review-reader">'+(selected?'<header><p class="muted">'+e(selected.kind)+'</p><h2>'+e(selected.title)+'</h2></header>'+selected.body:'<p class="muted">No cases awaiting a decision.</p>')+'</article></div>';
}

function cvHealth(s){
  if(s.practice)return terminalPage('System')+cvMessage('Playtest clock',cvActions(cvLink('Open playtest guide','Playtest guide')))+cvSlackHealth(s);
  const failed=s.dueFailures;
  const sources=s.scheduler.sources,active=sources.filter(x=>!['Inactive','Awaiting first run'].includes(x.status)),healthy=active.filter(x=>x.status==='Succeeded').length;
  return terminalPage('System')+cvMessage('Service status','<div class="v3-admin-summary"><div><strong>'+e(failed?'Attention required':'Operational')+'</strong><small>Deadline processing</small></div><div><strong>'+healthy+' / '+active.length+'</strong><small>Active scheduler sources healthy</small></div><div><strong>'+e(s.slack?.enabled?'Enabled':'Disabled')+'</strong><small>Slack delivery</small></div></div>')+cvMessage('Deadline processing',
    '<p>Next operation deadline · '+e(cvDate(s.nextDue))+'</p>'+
    (failed?'<p role="alert">'+e(failed.reason)+' Attempts '+e(failed.attempts)+'. Retry '+e(cvDate(failed.retry_at))+'.</p>':'')+
    (s.offline?'<p>Offline verification · '+e(s.offline.status)+' · Due '+e(cvDate(s.offline.due,true))+
      (s.offline.finished?' · Processed '+e(cvDate(s.offline.finished,true))+' · Lag '+Math.round((s.offline.finished-s.offline.due)/1000)+' seconds':'')+'</p>':'')+
    (s.test&&!s.offline&&s.roster.some(p=>p.state==='enrolled')?cvDetails('Queue a private offline delivery check',
      cvForm('offlineCheck',select('Synthetic recipient','target',cvChoices(s.roster.filter(p=>p.state==='enrolled')),'','required')+
      cvActions(submit('Queue test transmission')))):'') )+
    cvMessage('Scheduler sources',table(['Source','Status','Last success','Next expected run'],s.scheduler.sources.map(x=>
      [e(x.label),e(x.status),e(cvDate(Date.parse(x.lastSuccess))),e(cvDate(Date.parse(x.next)))])))+
    cvDetails('Recent scheduler runs',table(['Source','Started','Status','Issued / failed'],s.scheduler.runs.map(x=>
      [e(x.source),e(cvDate(Date.parse(x.started),true)),e(x.status),e(x.issued+' / '+x.failures)])))+cvSlackHealth(s);
}
function cvArchive(s,directory){
  const concluded=s?.winners!==undefined;
  return terminalPage(concluded?'Debrief':'Past operations',s?.name??'')+
    (concluded?cvMessage('Verified result',cvNotice(s.winners.length?'Verified winners: '+s.winners.join(', '):'The operation concluded without a winner.'))+
      cvMessage('Your assessment',detail([['Confirmed missions',String(s.score)],['Caught missions',String(s.slots.filter(m=>m.state==='Caught').length)]]))+
      cvMissionHand(s)+cvActions(cvLink('Read closing transmissions','Transmissions'),cvLink('Explore earned archive','Archive')):'')+
    cvMessage('Operation records',directory.operations.filter(x=>['debrief','archived'].includes(x.phase)&&x.id!==s?.id).map(x=>cvPreferenceRow(x.name,x.status,cvButton('Open record','operation',x.id))).join('')||cvNotice('No other completed operations.'))+
    (directory.test?'':cvActions(button('Recruitment archive','workspace','recruitment|Transmissions')));
}

function cvScheduleFields(s){
  return '<div class="core-schedule-fields">'+
    field('Start (SAT)','starts',s?cvInput(s.starts):'','type="datetime-local" step="1" required')+
    field('Close (SAT)','ends',s?cvInput(s.ends):'','type="datetime-local" step="1" required')+
    field('Resupply (SAT)','resupplyAt',s?cvInput(s.resupplyAt):'','type="datetime-local" step="1" required')+
    field('Working day starts (hour)','opens',s?.calendar.opens??9,'type="number" min="7" max="12" step="1" required')+
    field('Working day ends (hour)','closes',s?.calendar.closes??17,'type="number" min="13" max="20" step="1" required')+
    '</div>'+cvNotice('Monday to Friday, South Africa time. Set resupply inside working hours.');
}

function cvDirectory(){
  const d=cv.directory,control=!d.test&&d.role==='admin';
  const create=control&&cv.createOpen;
  return terminalPage(create?'Create operation':'Operations','',control&&!create?cvButton('Create operation','createDraft','',true):'')+
    (create?cvForm('create',field('Operation name','name','','required maxlength="90"')+cvScheduleFields(null)+
      cvDetails('Reuse a completed operation',select('Copy setup from','copyFrom',[['','Start from a blank draft'],...d.operations.filter(x=>x.role==='control'&&!x.practice&&['debrief','archived'].includes(x.phase)).map(x=>[x.id,x.name])],''))+
      cvNotice('Copied v3.2 missions require approval for the new operation. New dates and a new roster are required.')+cvActions(submit('Save draft'),cvButton('Cancel','cancelCreate'))):
      (d.operations.length?'<div class="operation-list">'+d.operations.map(x=>'<div class="collection-row"><div><strong>'+e(x.name)+'</strong><p class="muted">'+e(x.status)+'</p></div>'+cvButton('Open operation','operation',x.id)+'</div>').join('')+'</div>':cvNotice(control?'No operation drafts yet. Create one when you are ready.':'No operation invitations are available.'))+
      (control?cvActions(cvButton('Open private playtest','practiceOpen')):''));
}

async function cvRefresh(change=true){
  const previous=cv.directory;
  cv.directory=await api('core/operations');
  if(!cv.op&&change&&previous===null){
    const requested=new URLSearchParams(location.search).get('op');
    if(cv.directory.operations.some(o=>o.id===requested))cv.op=requested;
    const available=cv.directory.operations.filter(x=>!['archived','debrief'].includes(x.phase)&&!x.practice);
    const selected=available.length===1?available[0]:cv.directory.operations.length===1?cv.directory.operations[0]:null;
    if(!cv.op&&selected)cv.op=selected.id;
  }
  if(cv.op){
    cv.data=await api('core/state?op='+encodeURIComponent(cv.op)+(cv.controlFor===cv.op?'&view=control':''));
    if(previous===null&&cv.data.mode==='operative'){const note=new URLSearchParams(location.search).get('notice');if(cv.data.notices.some(n=>n.id===note)){cv.page='Transmissions';cv.filter='Messages';cv.selectedTransmission=note;cv.markReadNext=true}}
    if(!cv.page)cv.page=cv.data.mode==='adjudicator'?'Review queue':cv.data.mode==='control'?'Mission Control':'Command Centre';
  }else{
    cv.data=null;cv.page='Operation directory';
  }
}
function cvRender({focus=false}={}){
  if(terminalWorkspace!=='operations')return;
  const d=cv.data;
  if(d?.mode==='operative'){const route=cvResolveRoute(cv.page,cv.focus,d);cv.page=route.page;cv.focus=route.focus;if(route.filter)cv.filter=route.filter}
  terminalRememberForms();
  const key=[cv.op??'',d?.practice?.actor??d?.identity??cv.directory.codename,cv.page,cv.page==='Transmission management'?cv.transmissionTab:cv.page==='Transmissions'?cv.filter:''].join(':');
  const same=terminal.dataset.location===key;
  const scroll=same?$('.main',terminal)?.scrollTop??0:0;
  const open=same?$$('details[id][open]',terminal).map(x=>x.id):[];
  const admin=['control','adjudicator'].includes(d?.mode);
  const preparing=d&&!admin&&(!d.slots.length||d.membership!=='enrolled');
  const concluded=d&&!admin&&['debrief','archived'].includes(d.phase);
  const adminPages=['Mission Control','Personnel','Mission review','Transmission management','Review queue','Configuration','Delivery health','Operation directory'];
  const primary=d?d.mode==='adjudicator'?['Review queue']:admin?['Mission Control','Personnel','Mission review','Transmission management','Archive',...(d.canAdjudicate?['Review queue']:[])]:['Command Centre','Transmissions','Personnel','Archive']:['Operation directory'];
  const hasArchive=concluded||cv.directory.operations.some(x=>['debrief','archived'].includes(x.phase));
  const showDirectory=!admin&&(!!d?.practice||cv.directory.operations.filter(x=>!x.practice&&!['debrief','archived'].includes(x.phase)).length>1);
  const utilities=d?[...(d.mode==='control'?['Configuration','Delivery health','Operation directory']:[]),...(!admin?['Preferences','Help & Protocols',...(hasArchive?['Past operations']:[])]:[]),...(d.combinedController?[admin?'Return to play':'Admin']:[]),...(showDirectory?['Operation directory']:[]),...(d.practice?['Test controls']:[])]:[];
  const switcher=d?.mode==='control'?'<div class="admin-context">Admin</div>':'';
  const options=[...primary,...utilities,...(d?.mode==='control'?adminPages:[]),...(d?.practice?['Playtest guide']:[])];
  if(!options.includes(cv.page))cv.page=d?.mode==='control'?'Mission Control':options[0];
  const nav=primary.map(name=>cvNavigation(name,name==='Transmissions'&&!admin&&d?cvTransmissionCount(d):0)).join('')+
    (utilities.length?'<div class="rail-utilities" role="group" aria-label="Terminal utilities">'+utilities.map(name=>cvNavigation(name)).join('')+'</div>':'');
  const pages={'Command Centre':cvCommand,Missions:cvMissions,Protocols:cvProtocols,Transmissions:cvTransmissions,Personnel:admin?cvRoster:cvPersonnel,Preferences:cvPreferences,Configuration:cvConfiguration,'Past operations':cvArchive,'Help & Protocols':cvGuide,
    'Transmission management':cvTransmissionControl,'Archive':admin?cvClassifiedArchive:cvUnifiedArchive,'Mission Control':cvControl,'Mission review':cvCatalogue,'Review queue':cvReview,'Delivery health':cvHealth,'Operation directory':cvDirectory,'Playtest guide':cvPracticeGuide};
  terminal.classList.add('auth-screen');
  terminal.dataset.location=key;
  terminalFrame({meta:'<strong>DCO OS v2.6</strong><br>STATUS: '+e((d?.status??'Standby').toUpperCase())+'<br>'+e(d?.identity??cv.directory.codename),
    label:admin?'Mission Control':d?'Field terminal':'Operations',identity:d?.practice?'Isolated playtest':admin?'Administrative access':'Multiplayer access',
    switcher,navigation:nav,disconnect:cvNavigation('Disconnect'),className:'core-main '+(admin?'admin-screen':'agent-screen'),
    content:cvTop(d)+'<div id="terminal-error" class="error-box" role="alert"></div>'+
      (cv.notice?'<p class="notice-box" role="status" tabindex="-1">'+e(cv.notice)+'</p>':'')+pages[cv.page](d,cv.directory)});
  for(const id of open)document.getElementById(id)?.setAttribute('open','');
  terminalRestoreForms(key,same);
  for(const select of terminal.querySelectorAll('[data-upload-reference]'))if(!select.form.elements.mediaFile.files.length)cvUpdateUploadReference(select);
  if(cv.markReadNext){cv.markReadNext=false;queueMicrotask(cvReadVisible)}
  $('.main',terminal).scrollTop=scroll;
  if(cv.focus){
    if(cv.page==='Archive'&&!admin&&cvCollectionEntries(d).some(x=>x.id===cv.focus)){const id=cv.focus;cv.focus='';const target=[...terminal.querySelectorAll('[data-core=archiveItem]')].find(el=>el.dataset.value===id);target?.focus();return}
    const detail=document.getElementById('core-'+cv.focus);
    for(let node=detail;node&&node!==terminal;node=node.parentElement)if(node.tagName==='DETAILS')node.open=true;
    const focusTarget=detail?.matches('details')?detail.querySelector('summary'):detail;
    focusTarget?.focus();
    if(!detail&&focus)$('h1',terminal)?.focus();
    cv.focus='';
  }else if(focus&&!$('form:focus-within',terminal))($('[role=status][tabindex="-1"]',terminal)||$('h1',terminal))?.focus({preventScroll:true});
}
async function cvCommandRequest(formElement,submitter){
  const actions=formElement.dataset.coreForm;
  const input=Object.fromEntries(new FormData(formElement));
  const previousIntel=new Set((cv.data?.intel??[]).map(x=>x.id));
  if(submitter?.name)input[submitter.name]=submitter.value;
  if(actions.startsWith('archive'))return cvArchiveSubmit(formElement,input,actions);
  if(actions.startsWith('slack'))return cvSlackSubmit(formElement,input);
  const bool=key=>input[key]==='1';
  const time=value=>Date.parse(value+'+02:00');
  let data={...input,action:actions,commandId:formElement.dataset.commandId??crypto.randomUUID()};
  formElement.dataset.commandId=data.commandId;
  if(actions==='import'){
    const file=input.csv;
    if(!file||!file.name.toLowerCase().endsWith('.csv')||file.size>200000)throw Error('Choose a CSV file up to 200 KB.');
    data.csv=await file.text();
  }
  if(actions==='pickReportMission'){const chosen=cvEligibleReports(cv.data).find(x=>x.key===input.slot);if(!chosen)throw Error('Choose an eligible mission.');formElement.closest('dialog')?.close();cvReportDialog(cvMissionReportData(chosen.mission,chosen.slot,chosen.prior));return}
  if(['removeUpload','restoreUpload'].includes(actions)){await api('core/media?op='+encodeURIComponent(cv.op)+'&id='+encodeURIComponent(input.id)+'&action='+(actions==='removeUpload'?'remove':'restore'),{});formElement.closest('dialog')?.close();cv.notice=actions==='removeUpload'?'Upload removed. You can restore it from Removed uploads.':'Upload restored.';await cvRefresh(false);cvRender({focus:true});return}
  if(actions==='uploadCoreMedia')return cvUploadCoreMedia(formElement);
  if(actions==='previewCorrespondence'){
    cv.recipientPreview=await api('core/transmission-preview?op='+encodeURIComponent(cv.op),{recipient:input.recipient});cvRender({focus:true});return;
  }
  if(actions==='saveCorrespondence'){
    data.people=new FormData(formElement).getAll('recipient');data.media=new FormData(formElement).getAll('attachment');data.ack=bool('ack');data.post=bool('post');data.at=input.deliveryMethod==='scheduled'?time(input.at):null;data.trigger=input.deliveryMethod==='event'?input.trigger:null;
  }
  if(actions==='sequence')data.enabled=input.enabled==='1';
  if(actions==='revealEmbedded')data.enabled=bool('enabled');
  if(actions==='associateMedia')data.approved=bool('approved');
  if(actions==='claim'){data.witnesses=[input.witness1,input.witness2].filter(Boolean);if(new Set(data.witnesses).size!==data.witnesses.length)throw Error('Choose two different witnesses.')}
  if(input.actual)data.actual=time(input.actual);
  if(actions==='extend')data.ends=time(input.ends);
  if(actions==='configure'){
    Object.assign(data,{starts:time(input.starts),ends:time(input.ends),resupplyAt:time(input.resupplyAt),
      opens:Number(input.opens),closes:Number(input.closes)});
  }
  if(actions==='enrol'||actions==='preference'){
    Object.assign(data,{voice:bool('voice'),camera:bool('camera'),consent:bool('consent')});
  }
  if(actions==='resupply')data.optIn=bool('optIn');
  if(actions==='autoCounter')data.enabled=bool('enabled');
  if(actions==='suspect')data.verbal=bool('verbal');
  if(actions==='invite')data.id=input.target;
  if(actions==='asset'&&input.event)data.id=input.event;
  if(formElement.querySelector('[data-core-rank]'))data.ranking=Array.from({length:7},(_,i)=>input['rank'+i]).filter(Boolean);
  if(actions==='freshPractice'){
    await cvOpenPractice(null,true);
    cv.notice='A fresh rehearsal is ready. Start with ALDER’s enrolment.';
  }else if(actions==='create'){
    const result=await api('core/operations',{name:input.name,starts:time(input.starts),ends:time(input.ends),
      resupplyAt:time(input.resupplyAt),opens:Number(input.opens),closes:Number(input.closes),copyFrom:input.copyFrom});
    cv.op=result.id;cv.page='Mission Control';cv.notice='Operation draft created.';
  }else{
    const result=await api('core/command?op='+encodeURIComponent(cv.op),data);
    cv.notice=result.message;
    if(actions==='controllerParticipation'){cv.controlFor=null;cv.page=''}
    if(actions==='saveCorrespondence'){cv.correspondenceDraft=null;cv.transmissionTab='Register'}
    if(result.review)cv.review=result.review;
  }
  formElement.closest('dialog')?.close();
  terminalClearForm(formElement);
  if(actions!=='freshPractice')await cvRefresh(false);
  const acquired=actions==='asset'&&['RECON','TRACE'].includes(input.type)?cv.data?.intel?.find(x=>!previousIntel.has(x.id)):null;
  if(acquired){cv.page='Archive';cv.focus='intel:'+acquired.id;cvRender();cvOpenCollectionItem(cv.data,'intel:'+acquired.id)}else cvRender({focus:true});playCue('acknowledge');
}
function cvTransmissionCount(s){const ids=new Set(cvRequests(s).map(x=>x.id));for(const n of s.notices)if(n.type!=='action'&&!n.read)ids.add(n.id);for(const n of s.correspondence)if(!n.read_at)ids.add(n.id);return ids.size}
function cvResolveRoute(page,focus='',s=cv.data,filter){
  if(s?.mode!=='operative')return {page,focus,filter};
  if(['Operation','Missions','Protocols'].includes(page))page='Command Centre';
  if(page==='Personnel'&&focus==='loadout-preferences')page=['enrolment','validated'].includes(s.phase)?'Preferences':'Command Centre';
  if(page==='Archive'&&s.intel.some(n=>n.id===focus))focus='intel:'+focus;
  if(page==='Transmissions'&&(filter==='Intelligence'||s.intel.some(n=>n.id===focus)))return {page:'Archive',focus:s.intel.some(n=>n.id===focus)?'intel:'+focus:'',filter:'Messages'};
  if(page==='Transmissions'&&focus){filter=cvRequests(s).some(n=>n.id===focus)||s.notices.some(n=>n.id===focus)||s.correspondence.some(n=>n.id===focus)?'Messages':'Waiting and history'}
  return {page,focus,filter};
}
async function cvAct(control){
  const {core:action,value}=control.dataset;
  if(action.startsWith('archive'))return cvArchiveAct(action,value);
  if(action==='reviewSelect'){cvReviewSelection=value;cvRender();document.getElementById('v3-review-reader')?.focus({preventScroll:true});return}
  if(action==='catalogueInspect'){const s=cv.data;if(s.mode!=='control')return;const mission=s.catalogue.find(x=>x.id===value);if(mission)dialog(mission.reference,cvCatalogueDetail(s,mission),{closeLabel:'Close'});return}
  if(action==='page'&&value==='Admin'){if(cv.data?.combinedController){cv.controlFor=cv.op;cv.page='';await cvRefresh(false)}else cv.page=cv.data?'Mission Control':'Operation directory';cvRender({focus:true});return}
  if(action==='page'&&value==='Return to play'){if(!cv.data?.combinedController)return;cv.controlFor=null;cv.page='';await cvRefresh(false);cvRender({focus:true});return}
  if(action==='uploadMediaFor'){
    const template=document.getElementById('setup-upload-media');if(!template)return;
    dialog('Upload media',template.innerHTML,{closeLabel:'Cancel'});
    const picker=document.querySelector('dialog[open] [data-upload-reference]');if(picker){picker.value=value;cvUpdateUploadReference(picker)}return;
  }
  if(action==='setupDialog'){const template=document.getElementById('setup-'+value);if(template){dialog(template.dataset.title,template.innerHTML,{closeLabel:'Cancel'});const picker=document.querySelector('dialog[open] [data-upload-reference]');if(picker)cvUpdateUploadReference(picker)}return}
  if(action==='roleView'){if(!cv.data?.combinedController||!['control','operative'].includes(value))return;const controlView=value==='control';if(controlView===(cv.data.mode==='control'))return;cv.controlFor=controlView?cv.op:null;cv.page='';cv.notice='';cv.focus='';await cvRefresh(false);cvRender({focus:true});return}
  if(action.startsWith('slack'))return cvSlackAct(action,value);
  if(action==='pickReport'){const choices=cvEligibleReports(cv.data);if(choices.length)dialog('Report completion',cvForm('pickReportMission',cvChoiceList('Choose a mission','slot',choices.map(x=>({id:x.key,label:x.mission.objective+(x.prior?' (earlier assignment)':'')})))+cvActions(submit('Continue'))),{closeLabel:'Cancel'});return}
  if(action==='dashboardSuspicion'){if(cv.data.people.length&&(cv.data.canPlay||cv.data.canRecordChallenge))cvSuspicionDialog(null,cv.data);return}
  if(action==='dashboardJoin'){if(cv.data.membership!=='invited'||!['enrolment','validated'].includes(cv.data.phase))return;dialog('Join operation',cvForm('enrol',check('I agree to participate and respect other operatives’ choices','consent',false)+check('Voice conversations','voice',true)+check('Optional camera missions','camera',false)+cvActions(submit('Join operation'))),{closeLabel:'Cancel'});return}
  if(action==='dashboardPreferences'){if(cv.data.membership!=='enrolled'||!['enrolment','validated'].includes(cv.data.phase))return;dialog('Starting protocol preferences',cvLoadout(cv.data),{closeLabel:'Cancel'});return}
  if(action==='confirmAction'){const c=JSON.parse(value);control.closest('dialog')?.close();dialog(c.label,'<p>'+e(c.message)+'</p>'+cvForm(c.action,c.values+cvActions(submit(c.label)),c.id),{closeLabel:'Cancel'});return}
  if(action==='selectMission'){cv.selectedMission=value;cvRender();return}
  if(action==='redeployMission'){control.closest('dialog')?.close();cvProtocolDialog(cv.data,'REDEPLOY',value);return}
  if(action==='missionDetails'){const s=cv.data,m=s.slots.find(m=>m.id===value);if(!m)return;control.closest('dialog')?.close();const claims=s.claims.filter(c=>c.own&&(c.slot===m.id||c.id===m.claim));dialog('Mission '+String(m.position).padStart(2,'0'),'<p class="muted">'+e(m.state+' · '+m.difficulty+' · '+m.channel+' · '+m.targets+' witness'+(m.targets===1?'':'es'))+'</p><h3>'+e(m.objective)+'</h3><p><strong>Success condition</strong></p><p>'+e(m.condition)+'</p>'+cvMissionActions(m,s)+(claims.length?'<h3>Report history</h3>'+claims.map(c=>'<p>'+e(cvStatus(c.status)+' · '+cvDate(c.actual))+'</p>'+cvLink('View report','Transmissions',c.id)).join(''):'')+(m.history.length?cvDetails('Previous assignments',m.history.map(h=>'<p><strong>'+e(h.objective)+'</strong></p><p>'+e(h.condition)+'</p>'+cvMissionReport(h,m.id,s,true)).join('')):''));return}
  if(action==='missionRecord'){control.closest('dialog')?.close();dialog('Mission record',cvMissionHand(cv.data));return}
  if(action==='protocolReference'){control.closest('dialog')?.close();dialog('Protocol reference',cvProtocolReference());return}
  if(action==='protocolInspect'){const s=cv.data,held=s.holdings.find(([type])=>type===value);if(!held)return;const reason=cvProtocolUnavailable(s,value,held[1]);if(reason)dialog(value,'<p>'+e(cvAsset[value])+'</p>'+cvNotice(reason));else cvProtocolDialog(s,value);return}
  if(action==='rankProtocol'){cvRankToggle(control);return}
  if(action==='targetProtocol'){const [type,target]=value.split('|');if(['RECON','REASSIGN'].includes(type)&&cv.data.targets[type]?.some(x=>x.id===target&&!x.reason))cvProtocolDialog(cv.data,type,null,target);return}
  if(action==='quickProtocol'){cvProtocolDialog(cv.data,value);return}
  if(action==='reportMission'){control.closest('dialog')?.close();cvReportDialog(JSON.parse(value));return}
  if(action==='testControls'){cvTestControlsDialog(cv.data);return}
  if(action==='previewDraft'){const f=control.form,values=Object.fromEntries(new FormData(f));dialog('Transmission preview','<h3>'+e(values.title||'Untitled transmission')+'</h3>'+txLines(values.body||'')+'<p class="muted">Preview only · '+new FormData(f).getAll('recipient').length+' selected recipient(s). Saving does not issue this message.</p>');return}
  if(action==='suspectPerson'){const person=cv.data.people.find(p=>p.id===value);if(person&&(cv.data.canPlay||cv.data.canRecordChallenge))cvSuspicionDialog(person,cv.data);return}
  if(action==='transmissionTab'){cv.transmissionTab=value;cvRender({focus:true});return}
  if(action==='transmissionInspect'){cvTransmissionInspect(cv.data,value);return}
  if(action==='mediaInspect'){cvMediaInspect(cv.data,value);return}
  if(action==='selectMessage'){cv.selectedTransmission=value;cv.markReadNext=true;cvRender();return}
  if(action==='createDraft'){cv.createOpen=true;cvRender({focus:true});return}
  if(action==='cancelCreate'){cv.createOpen=false;cvRender({focus:true});return}
  cv.notice='';
  if(action==='page'||action==='go'){
    let [page,focus]=value.split('|');const route=cvResolveRoute(page,focus,cv.data);page=route.page;focus=route.focus;if(route.filter)cv.filter=route.filter;
    control.closest('dialog')?.close();
    if(page==='Disconnect'){
      await api('core/disconnect',{});
      Object.assign(cv,{directory:null,data:null,page:'',op:null,focus:'',review:[]});
      login();
      return;
    }
    cv.page=page;cv.focus=focus;if(page==='Transmissions')cv.markReadNext=true;
    if(page==='Transmissions')cv.filter=route.filter??'Messages';
    if(page==='Archive'&&cv.data?.mode==='operative'&&cvCollectionEntries(cv.data).some(x=>x.id===focus)){cvRender();await cvArchiveAct('archiveItem',focus);return}
    if(page==='Help & Protocols')preference('core-help-'+cv.data.id,'yes');
  }
  if(action==='operation'){cv.op=value;cv.page='';cv.review=[];cv.selectedTransmission=null;cv.filter='Messages';cv.focus='';await cvRefresh(false)}
  if(action==='practiceOpen')await cvOpenPractice();
  if(action==='practiceRole'){control.closest('dialog')?.close();await cvSwitchPractice(value)}
  if(action==='leavePractice'){
    control.closest('dialog')?.close();
    await api('core/disconnect',{});
    Object.assign(cv,{directory:null,data:null,page:'',op:null,review:[]});
    cv.directory=await api('core/operations');cv.page='Operation directory';cvRender({focus:true});
    return;
  }
  if(action==='filter'){cv.filter=value==='Waiting and history'?'Waiting and history':'Messages';cv.selectedTransmission=null;cv.markReadNext=true}
  if(action==='editCorrespondence'||action==='duplicateCorrespondence'){
    const t=cv.data.transmissions.templates.find(t=>t.id===value);cv.transmissionTab='Compose';cv.correspondenceDraft={...t,...(action==='duplicateCorrespondence'?{id:'',title:t.title+' (copy)',at:null}:{})};
  }
  if(action==='clearCorrespondence'){for(const f of terminal.querySelectorAll('form'))terminalClearForm(f);cv.correspondenceDraft=null;cv.transmissionTab='Register'}
  if(action==='context'){control.closest('dialog')?.close();const target=JSON.parse(value),route=cvResolveRoute(target.page,target.focus,cv.data,target.filter);cv.page=route.page;cv.focus=route.focus;cv.filter=route.filter??'Messages';cv.markReadNext=route.page==='Transmissions';if(route.page==='Archive'&&cvCollectionEntries(cv.data).some(x=>x.id===route.focus)){cvRender();await cvArchiveAct('archiveItem',route.focus);return}}
  if(action==='removeUpload'){const file=cv.data.uploads.find(x=>x.id===value);if(file)dialog('Remove upload','<p>'+e(file.filename)+'</p><p>This removes the unused file from this operation’s upload list. It can be restored from Removed uploads.</p>'+cvForm('removeUpload',cvActions(submit('Remove upload')),file.id),{closeLabel:'Cancel'});return}
  if(action==='restoreUpload'){await api('core/media?op='+encodeURIComponent(cv.op)+'&id='+encodeURIComponent(value)+'&action=restore',{});cv.notice='Upload restored.';await cvRefresh(false)}
  if(action==='completeUpload'){await api('core/media?op='+encodeURIComponent(cv.op)+'&action=complete&id='+encodeURIComponent(value),{});await cvRefresh(false)}
  if(action==='inbox'){cv.page='Transmissions';cv.filter='Messages';cv.markReadNext=true;}
  if(action==='authoredRead'||action==='authoredAck'){
    const result=await api('field',{action:action==='authoredAck'?'ack':'read',id:value});
    if(!result.read)throw Error('This transmission has expired or is unavailable.');
    cv.notice=action==='authoredAck'?'Transmission acknowledged.':'Transmission marked read.';
    await cvRefresh(false);
    cv.selectedTransmission=value;
  }
  if(action==='refresh'){control.closest('dialog')?.close();await cvRefresh(false)}
  if(action==='dismiss')preference('core-help-'+cv.data.id,'yes');
  cvRender({focus:['page','go','operation','practiceOpen','practiceRole','inbox'].includes(action)});
}
async function cvPerform(control,work,formElement=null){
  if(cv.busy)return;
  cv.busy=true;
  if(control)control.disabled=true;
  try{await work()}
  catch(failure){
    if(failure.status===401){Object.assign(cv,{directory:null,data:null,op:null,page:'',focus:'',notice:''});login('Session closed. Identify again to reconnect.')}
    else if(formElement?.isConnected&&failure.status)delete formElement.dataset.commandId;
    showError(failure.message,formElement?.querySelector('.core-error'));
    playCue('denied');
  }finally{
    cv.busy=false;
    if(control?.isConnected)control.disabled=false;
  }
}
document.addEventListener('click',event=>{
  if(terminalWorkspace!=='operations')return;
  const control=event.target.closest('button[data-core]');
  if(control)cvPerform(control,()=>cvAct(control));
});
document.addEventListener('toggle',event=>{
  if(terminalWorkspace!=='operations'||!event.target.open)return;
  for(const input of event.target.querySelectorAll(':scope > .core-detail > form [data-core-now]')){
    if(input.value===input.defaultValue){input.defaultValue=cvInput();input.value=input.defaultValue}
  }
},true);
document.addEventListener('submit',event=>{
  if(terminalWorkspace!=='operations'||!event.target.matches('[data-core-form]'))return;
  event.preventDefault();
  cvPerform(event.submitter,()=>cvCommandRequest(event.target,event.submitter),event.target);
});
let cvPolling=false,cvLastAlert='';
function cvUpdateTransmissionBadge(s){
  const nav=terminal.querySelector('.rail [data-value=Transmissions]');if(!nav)return;
  let badge=nav.querySelector('.core-nav-count');const count=cvTransmissionCount(s);
  if(!count){badge?.remove();return}
  if(!badge){badge=document.createElement('span');badge.className='core-nav-count';nav.append(badge)}
  badge.textContent=String(count);badge.setAttribute('aria-label',count+' pending or unread');
}
async function cvRefreshPlayer(){
  const before=cv.data;
  const interacting=()=>$('dialog[open]')||$('form:focus-within, details[open]',terminal)||
    $$('audio,video',terminal).some(media=>!media.paused&&!media.ended);
  if(terminalWorkspace!=='operations'||before?.mode!=='operative'||before.practice||document.hidden||cv.busy||cvPolling)return;
  cvPolling=true;
  try{
    const after=await api('core/state?op='+encodeURIComponent(before.id));
    if(terminalWorkspace!=='operations'||cv.data!==before||cv.busy||document.hidden)return;
    const previousIds=new Set(cvRequests(before).map(x=>x.id));
    const newIds=cvRequests(after).map(x=>x.id).filter(id=>!previousIds.has(id)).sort();
    const alertKey=[before.id,before.identity,...newIds].join(':');
    if(newIds.length&&alertKey!==cvLastAlert){
      cvLastAlert=alertKey;announcement.textContent='A transmission needs your response.';playCue('acknowledge');
    }
    // Preserve entered values and media playback. New request counts remain visible.
    if(interacting()){cvUpdateTransmissionBadge(after);return}
    const snapshot=({serverTime,...state})=>JSON.stringify(state);
    if(snapshot(before)===snapshot(after))return;
    const focused=backgroundFocusSelector(document.activeElement);
    cv.data=after;cvLastAlert='';cvRender();
    if(focused)$(focused,terminal)?.focus({preventScroll:true});
  }catch(failure){
    if(failure.status===401&&cv.data===before&&terminalWorkspace==='operations'&&!interacting()){
      Object.assign(cv,{directory:null,data:null,op:null,page:'',focus:'',notice:''});login('Session closed. Identify again to reconnect.');
    }
  }finally{cvPolling=false}
}
window.addEventListener('focus',cvRefreshPlayer);
setInterval(cvRefreshPlayer,15000);

document.addEventListener('change',event=>{
  const el=event.target;
  if(terminalWorkspace!=='operations')return;
  if(el.matches('[data-practice-role]')){
    const actor=el.value;
    cvPerform(el,async()=>{await cvSwitchPractice(actor);cvRender({focus:true})});
  }
  if(el.matches('[data-core-rank]')){
    const choices=$$('[data-core-rank]',el.form);
    const used=new Set(choices.map(field=>field.value).filter(Boolean));
    for(const field of choices)for(const option of field.options)
      option.disabled=Boolean(option.value&&option.value!==field.value&&used.has(option.value));
  }
});

async function cvReadVisible(){
  const s=cv.data,id=cv.selectedTransmission,operation=cv.op;
  if(s?.mode!=='operative'||cv.page!=='Transmissions'||!id)return;
  const note=s.notices.find(n=>n.id===id&&!n.read);
  const authored=s.correspondence.find(n=>n.id===id&&!n.read_at);
  if(!note&&!authored)return;
  try{
    if(note)await api('core/command?op='+encodeURIComponent(operation),{action:'read',id,commandId:crypto.randomUUID()});
    else await api('field',{action:'read',id});
    if(cv.data===s&&cv.op===operation){
      if(note)note.read=s.serverTime;else authored.read_at=new Date(s.serverTime).toISOString();
      // Update read state without replacing a playing recording or an open response form.
      const row=[...terminal.querySelectorAll('[data-core=selectMessage]')].find(x=>x.dataset.value===id);
      if(row){row.dataset.readState='read';const label=row.querySelector('.message-read-label');if(label)label.textContent='Read'}
      if(cv.selectedTransmission===id){const label=terminal.querySelector('[data-reading-status]');if(label)label.textContent='Read'}
      cvUpdateTransmissionBadge(s);
    }
  }catch{} // A failed read receipt remains unread and retries on the next explicit selection.
}
