// Exercise access is limited to a single synthetic operation per owner or issued link.
const CORE_PRACTICE_TICKETS = [{"digest":"97a98e10c05e209666740f03080e49b87faf97050678444cead26fa128b9668a","until":1799144678994},{"digest":"a98a103b324d81047c9acfc3e6e38292c86fe57c4e5bde0479999bca68a0f99a","until":1796639078994},{"digest":"3e2bd105206561793f82ba7dcea3a1e870ee9ab55827c6b30fa124d9590ff774","until":1796639078994}];
CORE_PRACTICE_TICKETS.push({digest:'64825b58bb2f1ec4de5d3b59c7dabc393f9a03147809bdf6ea13fc1d903cb96d',until:1797233374754});
const corePracticeNames = ['Test Mission Control','ALDER','BIRCH','CEDAR','DOGWOOD','ELM','Independent adjudicator'];
const corePracticeRanks = [[],[],['REASSIGN','RECON'],['COUNTER','DECOY'],['DIVERT','REDEPLOY'],['TRACE','RECON']];
const corePracticeTime = (s, wallTime) => s.practice?.clock ?? wallTime;

function corePracticeCatalogue(at) {
  const subjects = ['harbour','weather','train','clock','orchard','lighthouse','library','beacon',
    'compass','museum','bridge','garden','river','station','lantern','market','forest','coast',
    'quay','plaza','greenhouse','bicycle','fountain','workshop'];
  const examples = {
    Accessible: ['Ask an enrolled witness to suggest a one-word code name for the', 'The witness replies with a code name for the', 'Code names describe everyday places or objects.'],
    Standard: ['Ask an enrolled witness for two contrasting descriptions of the', 'The witness writes two different descriptions of the', 'The operative asks for a comparison.'],
    Stretch: ['Ask an enrolled witness to write a question and a three-word answer about the', 'The witness writes both the question and a three-word answer about the', 'The operative asks for a short answer and its question.']
  };
  return Object.entries(examples).flatMap(([difficulty,[prompt,condition,clue]],index)=>
    subjects.map((subject,i)=>{
      const reference='DRILL-'+(index+1)+'-'+String(i+1).padStart(2,'0');
      const pair=i%5===4;
      return {
        id:reference+'@1',reference,revision:'1',difficulty,channel:'Chat',family:'Topic '+subject,medium:'Simulated chat',
        objective:prompt+' '+subject+'.',
        success_condition:condition+' '+subject+(pair?', independently from a second enrolled witness.':'.'),
        target_count:pair?2:1,camera_required:false,recon_clue:clue+' The file mentions the '+subject+'.',approval_status:'approved',
        legacy_reference:'',mission_type:'field',reviewed:at
      };
    }));
}

async function corePracticeCookie(db,actor,previous=null) {
  const token=random(32);
  const statements=[p(db,'DELETE FROM core_test_sessions WHERE expires<=?',now())];
  if(previous)statements.push(p(db,'DELETE FROM core_test_sessions WHERE token=? AND actor=?',previous.token,previous.id));
  statements.push(p(db,'INSERT INTO core_test_sessions(token,actor,expires) VALUES(?,?,?)',await digest(token),actor,now()+coreTestSessionSeconds));
  await db.batch(statements);
  return coreTestCookie(token,coreTestSessionSeconds);
}

async function corePracticeOpen(request,env,input) {
  const db=env.DB;
  const previous=await coreIdentity(request,db);
  let scope;
  const grant=str(input.grant,65);
  if(grant){
    const hash=/^[a-f0-9]{64}$/.test(grant)?await digest(grant):'';
    const ticket=CORE_PRACTICE_TICKETS.find(x=>equal(hash,x.digest)&&Date.now()<x.until);
    requireValue(ticket,'This private playtest link is invalid or expired.',403);
    scope=ticket.digest;
  }else if(input.fresh===true&&previous?.test){
    const current=await coreGetScoped(db,previous,previous.op);
    const practice=coreParse(current).practice;
    requireValue(practice&&previous.role==='admin','Switch to Test Mission Control to start a fresh rehearsal.',403);
    scope=practice.ownerScope;
    if(!scope){
      const owner=await session(request,db);
      requireValue(owner?.role==='admin','Reopen the original rehearsal through Mission Control.',403);
      scope=await digest('dco-core-practice:'+owner.id);
      requireValue(current.id==='core-practice-'+scope.slice(0,32),'This rehearsal belongs to a different owner.',403);
    }
  }else{
    const owner=await session(request,db);
    requireValue(owner?.role==='admin','Sign in as Mission Control to open a private playtest.',403);
    scope=await digest('dco-core-practice:'+owner.id);
  }
  const existing=input.fresh?null:await get(db,`SELECT id FROM core_operations WHERE test_only=1 AND
    json_extract(state,'$.practice.ownerScope')=? ORDER BY rowid DESC LIMIT 1`,scope);
  const id=input.fresh?'core-practice-'+random(16):existing?.id??'core-practice-'+scope.slice(0,32);
  if(!await get(db,'SELECT 1 FROM core_operations WHERE id=? AND test_only=1',id)){
    const at=Math.floor(Date.now()/1000)*1000;
    const s=coreNew(id,id+'-0','Operation Greenlight', {
      starts:at,ends:at+CORE_DAY*4,resupplyAt:at+CORE_HOUR*10,
      opens:0,closes:24,everyDay:true,supplement:['COUNTER','RECON','REDEPLOY']
    },true);
    s.practice={clock:at,used:[],exchange:false,ownerScope:scope};
    s.phase='enrolment';s.adjudicator=id+'-6';s.adjudicatorName='Independent adjudicator';
    s.catalogue=corePracticeCatalogue(at);
    await coreInheritMedia(db,s);
    s.resupply.qualification={prompt:'Practice code word: ORBIT. Enter it to try priority resupply.',solution:'orbit'};
    const identities=await Promise.all(corePracticeNames.map(async(codename,index)=>{
      const actor=id+'-'+index;
      if(index&&index<6)s.members[actor]=coreMemberRecord(actor,codename);
      if(index>1&&index<6)s.members[actor].ranking=corePracticeRanks[index];
      return [actor,id,'CORE-QA-'+id.slice(14,30).toUpperCase()+'-'+index,await digest(random(32)),codename,index?'agent':'admin'];
    }));
    await db.batch([
      p(db,'INSERT OR IGNORE INTO core_operations(id,state,test_only) VALUES(?,?,1)',id,JSON.stringify(s)),
      ...identities.map(args=>p(db,`INSERT OR IGNORE INTO core_test_accounts(id,op,designation,code_digest,codename,role)
        VALUES(?,?,?,?,?,?)`,...args))
    ]);
  }
  const continuing=previous?.test&&previous.op===id;
  const actor=continuing?previous.id:id+'-1';
  return json({operation:id},200,{'Set-Cookie':await corePracticeCookie(db,actor,previous?.test?previous:null)});
}

async function corePracticeSwitch(db,user,row,input) {
  const s=coreParse(row);
  requireValue(user.test&&row.test_only===1&&s.practice,'Test role switching is unavailable.',403);
  const actor=coreId(input.actor);
  const account=await get(db,'SELECT id FROM core_test_accounts WHERE id=? AND op=?',actor,row.id);
  requireValue(account,'This test identity is unavailable.',404);
  if(actor===user.id)return json({});
  return json({},200,{'Set-Cookie':await corePracticeCookie(db,actor,user)});
}

const corePracticeActions=new Set(['prepareTestRoster','advanceTestClock']);
function corePracticeCommand(s,user,input,ctx) {
  requireValue(user.test&&s.testOnly&&s.practice,'Test controls are unavailable for this operation.',403);
  if(input.action==='prepareTestRoster'){
    requireValue(s.phase==='enrolment','The test roster is already prepared or enrolment is closed.',409);
    const primary=s.members[s.id+'-1'];
    requireValue(primary.state==='enrolled','Join as ALDER first.',409);
    requireValue(primary.ranking.length,'Save at least one starting asset preference as ALDER first.',409);
    let added=0;
    for(const member of Object.values(s.members)){
      if(member.state!=='invited')continue;
      corePlayerCommand(s,member.id,{action:'enrol',consent:true,voice:false,camera:false},ctx.at,ctx);
      added++;
    }
    requireValue(added,'The synthetic roster is already enrolled.',409);
    return 'All five test operatives are enrolled. Switch to Test Mission Control to validate and authorise.';
  }

  const next=choose(input.checkpoint,['story','resupply','intervention','close','verification'],'test checkpoint');
  const pending=Object.values(s.incidents).filter(item=>item.kind==='reassign'&&item.status==='pending'&&!item.heldByClaim);
  const story=typeof coreStory==='undefined'?[]:coreStory.map(e=>coreStoryDue(s,e)).filter(t=>t>=ctx.at);
  const deadlines={story:s.phase==='active'&&story.length?Math.min(...story):null,resupply:s.phase==='active'&&!s.resupply.closed&&!s.resupply.cancelled?s.resupply.at:null,
    intervention:s.phase==='active'&&pending.length?Math.min(...pending.map(item=>item.due)):null,
    close:s.phase==='active'?s.ends:null,verification:s.phase==='verification'?s.freeze.limit:null};
  const to=deadlines[next];
  requireValue(Number.isFinite(to)&&to>=ctx.at-1000,'That checkpoint is unavailable in the current test phase.',409);
  ctx.at=Math.max(ctx.at,to);
  s.practice.clock=ctx.at;
  coreEmit(ctx,'practice.clock.advanced',{checkpoint:next});
  const outcome={story:'Advanced to the next narrative milestone. Open Transmissions to inspect the correspondence.',resupply:'Resupply has run. Open Command Centre to check each opted-in operative’s inventory.',
    intervention:'The response deadline passed. Check the intervention outcome in Transmissions.',
    close:'The operation has entered final verification. Review outstanding claims and check in.',
    verification:'The verification window has closed. Open the debrief to review the result.'};
  return outcome[next];
}

function corePracticeView(s,user) {
  if(!s.practice||!user.test)return null;
  const members=Object.values(s.members);
  const primary=s.members[s.id+'-1'];
  const interventions=Object.values(s.incidents).filter(item=>item.kind==='reassign'&&item.status==='pending');
  const pending=interventions[0];
  return {
    actor:user.id,primary:primary.id,primaryState:primary.state,ranked:primary.ranking.length>0,
    identities:[{id:s.admin,codename:corePracticeNames[0],role:'control'},...(s.adjudicator?[{id:s.adjudicator,codename:s.adjudicatorName,role:'adjudicator'}]:[]),...members.map(a=>({
      id:a.id,codename:a.codename,role:'operative',state:a.state,holdings:coreHoldings(s,a.id).map(([type,state])=>({type,state}))
    }))],
    canPrepare:s.phase==='enrolment'&&primary.state==='enrolled'&&primary.ranking.length>0&&members.some(x=>x.state==='invited'),
    resupplyOptIns:members.filter(a=>a.resupply).length,
    resupplied:members.filter(a=>a.resupplied).length,
    pendingIntervention:pending?{id:pending.id,target:pending.target}:null,
    investigated:Object.values(s.incidents).filter(x=>x.kind==='recon').map(x=>x.target),
    checkpoints:{story:s.phase==='active'&&typeof coreStory!=='undefined'&&coreStory.some(e=>coreStoryDue(s,e)>s.practice.clock),resupply:s.phase==='active'&&!s.resupply.closed&&!s.resupply.cancelled,
      intervention:s.phase==='active'&&interventions.some(item=>!item.heldByClaim),close:s.phase==='active',verification:s.phase==='verification'},
    used:[...s.practice.used],exchange:s.practice.exchange
  };
}
