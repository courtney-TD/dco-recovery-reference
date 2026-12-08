const operationName=value=>required(value,100,'Operation name').replace(/\bdon['’]?t\s+get\s+got\b!?/gi,'QUIET SIGNAL');
const briefing=`Agent,

If you are reading this, you have been successfully recruited into one of the world's most secretive intelligence organisations.

For years, the Directorate has been identifying individuals with extraordinary powers of deception, persuasion and quick thinking. Following an extensive surveillance operation, your name has made its way onto our shortlist.

The Directorate is currently searching for its next elite agent. To determine who is worthy of the title, we have devised a series of covert missions designed to test your abilities in the field.

Several agents have already been deployed within your network. Like you, they have been issued secret instructions. At any given moment, one of them could be attempting to outsmart you.

Your training begins now.`;
const operationFields='id,name,reference,briefing,status,mission_count,win_count,auto_verify,repeats,starts,ends,winner,published,blind_draw,created';
const personnelFields='id,designation,real_name,codename,division,clearance,assessment,photo,created,revoked,demo';
const activeOps=['Preparing','Recruitment open','Active','Suspended'];
const categories=['Verbal influence','Persuasion','Misdirection','Digital interaction','Social interaction','Visual deception','Improvisation'];
const difficulties=['Standard','Advanced','Expert'];
const demoMissions=[
 ['Echo','Get another agent to refer to an everyday item as “classified”.',0],
 ['Blackbird','Get another agent to sketch a bird on a piece of scrap paper.',4],
 ['Cipher','Get another agent to ask what an invented word means.',0],
 ['Mirror','Get another agent to repeat a fictional agency motto you have invented.',2],
 ['Spectre','Get another agent to suggest a name for an imaginary secret hideout.',6],
 ['Redline','Get another agent to describe an imaginary red telephone.',1],
 ['Static','Get another agent to describe a sound they associate with old computers.',0],
 ['Mirage','Get another agent to pitch a title for a fictional spy film.',6],
 ['Paperclip','Get another agent to nominate an everyday object as a spy gadget.',5],
 ['Frequency','Get another agent to send you the word “suspicious”.',3],
 ['Sidewinder','Get another agent to use an emoji that you secretly chose in advance.',3],
 ['Double Take','Get another agent to ask you to repeat the same made-up phrase twice.',4]
];

async function ensureOperation(db) {
  await run(db,`INSERT OR IGNORE INTO operations(id,name,reference,briefing) VALUES('initial',?,?,?)`,
    'QUIET SIGNAL','DCO-026',briefing);
  if (!(await get(db,'SELECT 1 FROM missions LIMIT 1')) && !(await get(db,"SELECT 1 FROM activity WHERE action='Demo library initialised'"))) {
    await db.batch([
      ...demoMissions.map(([title,objective,cat],i)=>p(db,`INSERT OR IGNORE INTO missions(id,reference,title,codename,objective,difficulty,category,demo) VALUES(?,?,?,?,?,?,?,1)`,
        'demo-'+i,'M-'+String(i+1).padStart(3,'0'),'Operation '+title,title.toUpperCase(),objective,difficulties[i%3],categories[cat])),
      p(db,"INSERT INTO activity(op,action,detail) VALUES('initial','Demo library initialised','Example missions loaded')")
    ]);
  }
}

const audit = (db,op,user,action,detail) => p(db,'INSERT INTO activity(op,user,action,detail) VALUES(?,?,?,?)',op,user,action,detail);
const message = (db,op,agent,subject,content,classification='Restricted') =>
  p(db,'INSERT INTO messages(id,op,agent,subject,content,classification) VALUES(?,?,?,?,?,?)',uuid(),op,agent,subject,content,classification);
const int = (value,min,max,label) => { const v=Number(value); requireValue(Number.isInteger(v)&&v>=min&&v<=max,label+' must be between '+min+' and '+max+'.'); return v; };
const choose = (value,options,label) => { requireValue(options.includes(value),'Select a valid '+label+'.'); return value; };
const editable = op => requireValue(['Preparing','Recruitment open'].includes(op.status),'Assignment changes are available before activation.',409);
const opById=async(db,id)=>{
  const op=await get(db,'SELECT '+operationFields+' FROM operations WHERE id=?',str(id,60));
  requireValue(op,'Operation not found.',404);
  return op;
};
const agentById=async(db,id)=>{
  const a=await get(db,'SELECT '+personnelFields+' FROM users WHERE role=\'agent\' AND id=?',str(id,60));
  requireValue(a,'Agent not found.',404);
  return a;
};
const participant=async(db,op,id)=>{
  const a=await get(db,'SELECT u.id,u.codename FROM participants p JOIN users u ON u.id=p.agent WHERE p.op=? AND u.id=? AND u.revoked=0',op,id);
  requireValue(a,'Select an authorised participant.',404);
  return a;
};
const operationDate = value => new Date(value.replace(' ','T').replace(/(T\d\d:\d\d(?::\d\d(?:\.\d+)?)?)$/,'$1Z'));
const isRunning = op => {
  const now=Date.now();
  return op.status==='Active' && (!op.starts||operationDate(op.starts)<=now) && (!op.ends||operationDate(op.ends)>now);
};
const keepRunning = "EXISTS(SELECT 1 FROM operations o WHERE o.id=assignments.op AND o.status='Active' AND (o.starts IS NULL OR julianday(o.starts)<=julianday('now')) AND (o.ends IS NULL OR julianday(o.ends)>julianday('now')))";
const shuffle = values => {
  const copy=[...values];
  const sample=new Uint32Array(1);
  for(let i=copy.length-1;i>0;i--){
    const bound=Math.floor(0x100000000/(i+1))*(i+1);
    do {crypto.getRandomValues(sample)} while(sample[0]>=bound);
    const j=sample[0]%(i+1);
    [copy[i],copy[j]]=[copy[j],copy[i]];
  }
  return copy;
};

async function control(db,id) {
  const operations=await rows(db,'SELECT '+operationFields+' FROM operations WHERE id NOT IN (SELECT op FROM transmission_scheduler_checks) ORDER BY rowid DESC');
  const op=operations.find(o=>o.id===id) ?? operations[0];
  const people=await rows(db,'SELECT '+personnelFields.split(',').map(f=>'u.'+f).join(',')+
    ', EXISTS(SELECT 1 FROM participants p WHERE p.agent=u.id AND p.op=?) AS participating FROM users u WHERE role=\'agent\' AND id NOT IN (SELECT agent FROM transmission_scheduler_checks) ORDER BY u.created DESC',op.id);
  const sealed=Boolean(op.blind_draw&&!op.published);
  const [library,assignments,reports,messages,activity,missionImages]=await Promise.all([
    rows(db,'SELECT * FROM missions ORDER BY archived,reference'),
    rows(db,sealed?'SELECT agent,status FROM assignments WHERE op=? ORDER BY agent,status':'SELECT * FROM assignments WHERE op=? ORDER BY agent,position',op.id),
    sealed?[]:rows(db,`SELECT r.*,a.objective,a.codename AS mission_name,u.codename AS reporter,t.codename AS target_name FROM reports r
      JOIN assignments a ON a.id=r.assignment JOIN users u ON u.id=r.agent LEFT JOIN users t ON t.id=r.target
      WHERE a.op=? ORDER BY CASE WHEN r.status='Pending' THEN 0 ELSE 1 END,r.submitted DESC`,op.id),
    rows(db,`SELECT m.*,u.codename AS recipient FROM messages m LEFT JOIN users u ON m.agent=u.id WHERE m.op=? ORDER BY m.rowid DESC`,op.id),
    rows(db,`SELECT log.*,u.designation FROM activity log LEFT JOIN users u ON log.user=u.id
      WHERE (log.op=? OR log.op IS NULL)
      AND (?=0 OR log.action NOT IN ('Mission compromised','Mission automatically verified','Mission report submitted','Follow-up submitted','Assignment corrected'))
      ORDER BY log.id DESC LIMIT 125`,op.id,sealed?1:0),
    rows(db,'SELECT key,title FROM mission_images ORDER BY created DESC,key')
  ]);
  return {role:'admin',op,operations,people,library,assignments,reports,messages,activity,missionImages,categories,difficulties};
}

async function saveAgent(env,user,op,input) {
  const db=env.DB;
  const old=input.id ? await agentById(db,input.id) : null;
  const name=required(input.real_name,100,'Full name');
  const codename=required(input.codename || (old?.codename ?? 'FIELD-'+random(2)),50,'Codename').toUpperCase();
  const designation=required(input.designation || (old?.designation ?? 'DCO-'+random(3)),42,'Agent identification').toUpperCase();
  requireValue(/^DCO-[A-Z0-9-]+$/.test(designation),'Agent identifications must begin with DCO-.');
  requireValue(!(await get(db,'SELECT 1 FROM users WHERE designation=? AND id<>?',designation,old?.id ?? '')),'That identification is already in use.',409);
  const division=str(input.division,90)||'Covert Field Operations';
  const clearance=int(input.clearance??old?.clearance??5,1,5,'Clearance');
  const assessment=str(input.assessment,2000);
  const photo=str(input.photo,140)||old?.photo||null;
  if (photo && photo!==old?.photo) {
    requireValue(photo.startsWith('photo/'+user.id+'/') && await env.BUCKET?.head(photo),'Upload the profile photograph first.');
  }
  const id=old?.id??uuid();
  const statements=[];
  let code;
  if (old) {
    statements.push(p(db,'UPDATE users SET real_name=?,codename=?,designation=?,division=?,clearance=?,assessment=?,photo=? WHERE id=?',
      name,codename,designation,division,clearance,assessment,photo,id));
  } else {
    editable(op);
    const salt=random(16);
    code=str(input.code,121)||random(12);
    requireValue(validCode(code),'Use an access code of 16–120 characters without spaces.');
    statements.push(p(db,`INSERT INTO users(id,designation,role,hash,salt,real_name,codename,division,clearance,assessment,photo)
      VALUES(?,?,'agent',?,?,?,?,?,?,?,?)`,id,designation,await codeHash(code,salt),salt,name,codename,division,clearance,assessment,photo));
    statements.push(p(db,'INSERT INTO participants(op,agent) VALUES(?,?)',op.id,id));
  }
  statements.push(audit(db,op.id,user.id,old?'Personnel updated':'Agent recruited',designation+' / '+codename));
  await db.batch(statements);
  return {id,designation,codename,code};
}

async function assignmentPlan(db,op,input) {
  editable(op);
  const people=await rows(db,'SELECT u.id,u.codename FROM participants p JOIN users u ON u.id=p.agent WHERE p.op=? AND u.revoked=0 ORDER BY u.designation',op.id);
  requireValue(people.length,'Recruit at least one agent first.');
  const library=await rows(db,'SELECT * FROM missions WHERE archived=0');
  const current=await rows(db,'SELECT agent,mission FROM assignments WHERE op=? ORDER BY position',op.id);
  const mode=choose(input.mode,['manual','auto','hybrid','apply'],'assignment method');
  const supplied=input.plan && typeof input.plan==='object' ? input.plan : {};
  const global=Array.isArray(input.global) ? [...new Set(input.global.map(v=>str(v,60)))] : [];
  requireValue(!global.length || op.repeats || people.length===1,'Enable shared objectives in Settings before assigning one objective to everyone.');
  const all=new Map(library.map(m=>[m.id,m]));
  const filters=Array.isArray(input.categories)?input.categories:[];
  const omit=Array.isArray(input.exclude)?input.exclude:[];
  const quotas=input.quotas && typeof input.quotas==='object' ? input.quotas : {};
  const target=Object.fromEntries(difficulties.map(d=>[d,int(quotas[d]??0,0,op.mission_count,d+' slots')]));
  const hasQuotas=Object.values(target).some(Boolean);
  requireValue(!hasQuotas||Object.values(target).reduce((a,b)=>a+b,0)===op.mission_count,'Difficulty slots must add up to '+op.mission_count+'.');
  const pool=library.filter(m=>(!filters.length||filters.includes(m.category))&&!omit.includes(m.category));
  if(mode==='auto'&&!op.repeats){
    const needed=people.length*op.mission_count;
    requireValue(pool.length>=needed,'Unique distribution needs '+needed+' eligible mission files for this roster. The selected pool has '+pool.length+'. Expand the pool or allow shared objectives in Settings.');
  }
  const used=new Set();
  const plan=Object.fromEntries(people.map(person=>{
    const selected=supplied[person.id];
    const existing=current.filter(a=>a.agent===person.id).map(a=>a.mission);
    const entries=mode==='apply'?selected:mode==='auto'?global:[...global,...(Array.isArray(selected)?selected:existing)];
    requireValue(Array.isArray(entries),'A reviewed assignment list is required for every agent.');
    const unique=[...new Set(entries)];
    requireValue(unique.length<=op.mission_count,'Too many missions for '+person.codename+'.');
    for(const id of unique){
      requireValue(all.has(id),'Choose active missions from the library.');
      requireValue(op.repeats||!used.has(id),'A mission was selected for more than one agent while repetition is disabled.');
      used.add(id);
    }
    return [person.id,unique];
  }));
  for(const person of people){
    const ids=plan[person.id];
    if(mode==='auto'||mode==='hybrid'){
      const candidates=shuffle(pool).filter(m=>!ids.includes(m.id)&&(op.repeats||!used.has(m.id)));
      if(hasQuotas){
        for(const d of difficulties){
          const count=target[d]-ids.filter(id=>all.get(id).difficulty===d).length;
          requireValue(count>=0,'Selected missions exceed the '+d+' quota for '+person.codename+'.');
          ids.push(...candidates.filter(m=>m.difficulty===d).slice(0,count).map(m=>m.id));
          requireValue(ids.filter(id=>all.get(id).difficulty===d).length===target[d],'There are too few '+d+' missions for '+person.codename+'.');
        }
      } else ids.push(...candidates.slice(0,op.mission_count-ids.length).map(m=>m.id));
      ids.forEach(id=>used.add(id));
    }
    requireValue(mode==='manual'||ids.length===op.mission_count,'There are too few eligible missions for '+person.codename+'.');
  }
  return {plan,all};
}

async function decide(db,user,op,input) {
  const report=await get(db,`SELECT r.*,a.op FROM reports r JOIN assignments a ON a.id=r.assignment WHERE r.id=? AND a.op=?`,str(input.id,60),op.id);
  requireValue(report,'Report not found.',404);
  const outcome=choose(input.outcome,['approve','active','compromised','information'],'verification outcome');
  const status={approve:'Approved',active:'Rejected',compromised:'Rejected',information:'Needs information'}[outcome];
  const assignmentStatus={approve:'Accomplished',active:'Active',compromised:'Compromised',information:'Awaiting verification'}[outcome];
  const responseText=str(input.response,3000);
  requireValue(outcome!=='information'||responseText,'Specify what information is needed.');
  const key=uuid();
  const statement=p(db,`UPDATE reports SET status=?,response=?,decided=CURRENT_TIMESTAMP,decision_key=?,verifier=?
    WHERE id=? AND status IN ('Pending','Needs information') AND EXISTS(SELECT 1 FROM assignments WHERE id=reports.assignment AND ${keepRunning})`,
    status,responseText,key,user.id,report.id);
  const result=await db.batch([
    statement,
    p(db,`UPDATE assignments SET status=?,closed=CASE WHEN ? IN ('Accomplished','Compromised') THEN CURRENT_TIMESTAMP ELSE NULL END
      WHERE id=? AND EXISTS(SELECT 1 FROM reports WHERE id=? AND decision_key=?)`,assignmentStatus,assignmentStatus,report.assignment,report.id,key),
    p(db,`INSERT INTO messages(id,op,agent,subject,content) SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM reports WHERE id=? AND decision_key=?)`,
      uuid(),op.id,report.agent,status==='Approved'?'MISSION ACCOMPLISHED':'MISSION REPORT REVIEWED',
      (status==='Approved'?'Objective verified. Operational record updated.':status==='Needs information'?'Mission Control requires further information.':'Verification unsuccessful.')+(responseText?'\n\n'+responseText:''),report.id,key),
    p(db,`INSERT INTO activity(op,user,action,detail) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM reports WHERE id=? AND decision_key=?)`,
      op.id,user.id,'Report '+status,report.id,report.id,key)
  ]);
  requireValue(changes(result[0]),'The report has already been resolved or the operation is closed.',409);
}

function missionValues(input) {
  const title=required(input.title,120,'Mission title');
  return [
    (str(input.reference,42)||'M-'+random(3)).toUpperCase(),title,
    (str(input.codename,60)||title).toUpperCase(),required(input.objective,4500,'Objective'),
    str(input.instructions,4500),choose(input.difficulty||'Standard',difficulties,'difficulty'),
    choose(input.category||categories[0],categories,'category'),input.archived?1:0
  ];
}

async function recruitDemo(db,user,op) {
  editable(op);
  requireValue(!op.blind_draw,'Recruit operatives individually for a blind operation.',409);
  requireValue(op.mission_count===6 && op.repeats,'The test roster requires six missions and shared mission definitions.');
  const library=await rows(db,'SELECT * FROM missions WHERE archived=0 ORDER BY reference');
  requireValue(library.length>=9,'Load at least nine active missions first.');
  const suffix=random(2).toUpperCase();
  const credentials=[];
  const statements=[];
  const names=['NIGHTINGALE','LANTERN','KITE'];
  for(let index=0;index<names.length;index++){
    const id=uuid(), salt=random(16), code=random(12), codename=names[index], designation='DCO-TEST-'+suffix+'-'+(index+1);
    const hash=await codeHash(code,salt);
    credentials.push({id,code,codename,designation});
    statements.push(
      p(db,`INSERT INTO users(id,designation,role,hash,salt,codename,real_name,demo) VALUES(?,?,'agent',?,?,?,?,1)`,
        id,designation,hash,salt,codename,'Test Operative '+(index+1)),
      p(db,'INSERT INTO participants(op,agent) VALUES(?,?)',op.id,id),
      ...library.slice(index,index+6).map((m,pos)=>assignmentStatement(db,op.id,id,m,pos+1))
    );
  }
  await db.batch([...statements,audit(db,op.id,user.id,'Test roster created',suffix)]);
  return {credentials};
}

const assignmentStatement=(db,op,agent,m,pos,guard,guardArgs=[])=>p(db,`INSERT INTO assignments(id,op,agent,mission,position,reference,codename,title,objective,instructions)
 ${guard?'SELECT ?,?,?,?,?,?,?,?,?,? WHERE '+guard:'VALUES(?,?,?,?,?,?,?,?,?,?)'}`,
 uuid(),op,agent,m.id,pos,m.reference,m.codename,m.title,m.objective,m.instructions,...guardArgs);

async function storeAssignments(db,user,op,plan,all,blind){
  const sealed=blind?1:0;
  const guard="EXISTS(SELECT 1 FROM operations WHERE id=? AND status IN ('Preparing','Recruitment open') AND mission_count=? AND repeats=? AND blind_draw=?)";
  const guardArgs=[op.id,op.mission_count,op.repeats,sealed];
  const assigned=Object.entries(plan).flatMap(([agent,ids])=>ids.map((id,i)=>assignmentStatement(db,op.id,agent,all.get(id),i+1,guard,guardArgs)));
  const result=await db.batch([
    p(db,`UPDATE operations SET blind_draw=?,auto_verify=CASE WHEN ?=1 THEN 1 ELSE auto_verify END
      WHERE id=? AND status IN ('Preparing','Recruitment open') AND mission_count=? AND repeats=? AND (blind_draw=0 OR ?=1)`,
      sealed,sealed,op.id,op.mission_count,op.repeats,sealed),
    p(db,'DELETE FROM assignments WHERE op=? AND '+guard,op.id,...guardArgs),
    ...assigned,
    p(db,'INSERT INTO activity(op,user,action,detail) SELECT ?,?,?,? WHERE '+guard,
      op.id,user.id,blind?'Blind draw sealed':'Assignments saved',assigned.length+' mission files assigned',...guardArgs)
  ]);
  requireValue(changes(result[0]),'The operation changed. Reload and review its current distribution settings.',409);
  return assigned.length;
}

const timeInput=(value,label)=>{
  if(!value)return null;
  const date=operationDate(str(value,45));
  requireValue(Number.isFinite(date.valueOf()),'Enter a valid '+label+'.');
  return date.toISOString();
};

async function operate(env,user,input) {
  const db=env.DB;
  const action=input.action;
  if(action==='newOperation'){
    const id=uuid();
    await db.batch([
      p(db,'INSERT INTO operations(id,name,reference,briefing) VALUES(?,?,?,?)',id,
        operationName(input.name),str(input.reference,50)||'DCO-'+random(2).toUpperCase(),briefing),
      audit(db,id,user.id,'Operation created','New operation opened')
    ]);
    return {op:id};
  }
  const op=await opById(db,input.op);
  switch(action){
    case 'saveAgent': return saveAgent(env,user,op,input);
    case 'recruitDemo': return recruitDemo(db,user,op);
    case 'resetCode':
    case 'adminCode': {
      const agent=action==='adminCode'?user:await agentById(db,input.id);
      const code=action==='adminCode'?required(input.code,121,'New access code'):random(12);
      requireValue(validCode(code),'Use an access code of 16–120 characters without spaces.');
      const salt=random(16);
      await db.batch([
        p(db,'UPDATE users SET hash=?,salt=?,generation=generation+1,revoked=0 WHERE id=?',await codeHash(code,salt),salt,agent.id),
        p(db,'DELETE FROM sessions WHERE user=?',agent.id),
        audit(db,op.id,user.id,'Access code reset',agent.designation)
      ]);
      return {id:agent.id,designation:agent.designation,codename:agent.codename,code:action==='resetCode'?code:undefined};
    }
    case 'revoke': {
      const agent=await agentById(db,input.id);
      await db.batch([
        p(db,'UPDATE users SET revoked=1,generation=generation+1 WHERE id=?',agent.id),
        p(db,'DELETE FROM sessions WHERE user=?',agent.id),
        audit(db,op.id,user.id,'Access revoked',agent.designation)
      ]);
      return {};
    }
    case 'enlist': {
      editable(op);
      const agent=await agentById(db,input.id);
      requireValue(!agent.revoked,'Reset this agent’s access code before enlisting them.');
      await db.batch([p(db,'INSERT OR IGNORE INTO participants(op,agent) VALUES(?,?)',op.id,agent.id),audit(db,op.id,user.id,'Agent enlisted',agent.designation)]);
      return {};
    }
    case 'saveMission':
    case 'import': {
      const list=action==='import'?input.missions:[input];
      requireValue(Array.isArray(list)&&list.length>0&&list.length<=150,'Provide between 1 and 150 mission rows.');
      const statements=[];
      for(const m of list){
        const values=missionValues(m);
        const existing=m.id&&action==='saveMission'?await get(db,'SELECT image FROM missions WHERE id=?',str(m.id,60)):null;
        if(m.id&&action==='saveMission')requireValue(existing,'Mission not found.',404);
        const image=m.image===undefined?existing?.image??null:str(m.image,140)||null;
        if(image){
          requireValue(/^archive:[a-z-]+$/.test(image)&&Object.hasOwn(assets,'/archive/'+image.slice(8)+'.webp') ||
            await get(db,'SELECT 1 FROM mission_images WHERE key=?',image),'Select an available archive photograph.');
        }
        statements.push(existing?p(db,`UPDATE missions SET reference=?,title=?,codename=?,objective=?,instructions=?,difficulty=?,category=?,archived=?,image=?,demo=0 WHERE id=?`,...values,image,str(m.id,60)):
          p(db,`INSERT INTO missions(id,reference,title,codename,objective,instructions,difficulty,category,archived,image) VALUES(?,?,?,?,?,?,?,?,?,?)${action==='import'?' ON CONFLICT(reference) DO NOTHING':''}`,uuid(),...values,image));
      }
      const results=await db.batch([...statements,audit(db,op.id,user.id,action==='import'?'Mission CSV processed':'Mission library updated',list.length+' mission records')]);
      if(action==='import'){
        const imported=results.slice(0,-1).reduce((count,result)=>count+changes(result),0);
        return {imported,skipped:list.length-imported};
      }
      return {};
    }
    case 'archiveMission': {
      await db.batch([p(db,'UPDATE missions SET archived=? WHERE id=?',input.archived?1:0,str(input.id,60)),audit(db,op.id,user.id,'Mission archive updated',str(input.id,60))]);
      return {};
    }
    case 'blindDraw': {
      const {plan,all}=await assignmentPlan(db,op,{mode:'auto'});
      requireValue(Object.keys(plan).length>=2,'Enlist at least two operatives before running a blind draw.');
      if(op.repeats)requireValue(all.size>op.mission_count,'Add more eligible missions than each operative receives so their objectives remain a surprise.');
      const drawn=await storeAssignments(db,user,op,plan,all,true);
      return {drawn};
    }
    case 'plan':
    case 'assign': {
      requireValue(!op.blind_draw,'This operation uses a sealed blind draw.',409);
      const {plan,all}=await assignmentPlan(db,op,input);
      if(action==='assign')await storeAssignments(db,user,op,plan,all,false);
      return {plan};
    }
    case 'decide':
      requireValue(!op.blind_draw,'Blind operations record completions automatically.',409);
      await decide(db,user,op,input); return {};
    case 'correct': {
      requireValue(!op.blind_draw,'Blind operations keep individual objectives sealed.',409);
      const assignment=await get(db,'SELECT * FROM assignments WHERE id=? AND op=?',str(input.id,60),op.id);
      const status=choose(input.status,['Active','Compromised','Accomplished'],'mission status');
      requireValue(assignment,'Assignment not found.',404);
      requireValue(isRunning(op)||op.status==='Suspended','Corrections are available during active or suspended operations.',409);
      requireValue(isRunning(op)||status!=='Accomplished','Resume the operation before recording a verified success.',409);
      const note=required(input.response,1000,'Correction reason');
      await db.batch([
        p(db,"UPDATE reports SET status='Superseded',decided=CURRENT_TIMESTAMP,verifier=?,response=? WHERE assignment=? AND status IN ('Pending','Needs information')",user.id,note,assignment.id),
        p(db,"UPDATE assignments SET status=?,closed=CASE WHEN ?='Active' THEN NULL ELSE CURRENT_TIMESTAMP END WHERE id=?",status,status,assignment.id),
        message(db,op.id,assignment.agent,'MISSION RECORD CORRECTED',assignment.codename+': '+status+'.\n\n'+note),
        audit(db,op.id,user.id,'Assignment corrected',assignment.id+' / '+status+' / '+note)
      ]);
      return {};
    }
    case 'send': {
      const subject=required(input.subject,150,'Subject');
      const content=required(input.content,12000,'Transmission');
      const classification=choose(input.classification,['Restricted','Top secret','Priority'],'classification');
      const agent=input.agent?(await participant(db,op.id,input.agent)).id:null;
      const existing=input.id?await get(db,'SELECT agent,image FROM messages WHERE id=? AND op=? AND transmission IS NULL',str(input.id,60),op.id):null;
      if(input.id){
        requireValue(existing,'Transmission not found.',404);
        requireValue(existing.agent===agent,'Send a new transmission to change the recipient.');
      }
      const image=input.image===undefined?existing?.image??null:str(input.image,140)||null;
      if(image&&image!==existing?.image)requireValue(image.startsWith('transmission/'+user.id+'/')&&await env.BUCKET?.head(image),'Upload the transmission photograph first.');
      const statements=[existing?p(db,'UPDATE messages SET subject=?,content=?,classification=?,image=? WHERE id=? AND op=?',subject,content,classification,image,input.id,op.id):
        p(db,'INSERT INTO messages(id,op,agent,subject,content,classification,image) VALUES(?,?,?,?,?,?,?)',uuid(),op.id,agent,subject,content,classification,image)];
      await db.batch([...statements,audit(db,op.id,user.id,input.id?'Transmission revised':'Transmission sent',subject)]);
      return {};
    }
    case 'settings': {
      const count=int(input.mission_count,1,24,'Mission count');
      const win=int(input.win_count,1,count,'Verified mission requirement');
      const starts=timeInput(input.starts,'start date');
      const ends=timeInput(input.ends,'end date');
      requireValue(!starts||!ends||starts<ends,'The end must follow the start.');
      const repeats=input.repeats?1:0;
      const structural=count!==op.mission_count||win!==op.win_count||repeats!==op.repeats;
      if(structural)editable(op);
      await db.batch([
        p(db,`UPDATE operations SET name=?,reference=?,briefing=?,mission_count=?,win_count=?,repeats=?,auto_verify=CASE WHEN blind_draw=1 THEN 1 ELSE ? END,starts=?,ends=? WHERE id=?`,
          operationName(input.name),required(input.reference,50,'Operation reference'),str(input.briefing,14000),count,win,repeats,input.auto_verify?1:0,starts,ends,op.id),
        audit(db,op.id,user.id,'Settings updated','Operation settings saved')
      ]);
      return {};
    }
    case 'transition': {
      const next=choose(input.status,['Recruitment open','Active','Suspended','Terminated','Completed'],'operation status');
      const possible={Preparing:['Recruitment open','Active','Terminated'],'Recruitment open':['Active','Terminated'],Active:['Suspended','Terminated','Completed'],Suspended:['Active','Terminated','Completed']};
      requireValue(possible[op.status]?.includes(next),'That transition is unavailable.',409);
      if(next==='Active'){
        const another=await get(db,`SELECT 1 FROM operations WHERE id<>? AND status IN ('Active','Suspended')`,op.id);
        requireValue(!another,'Close the other live operation before activating this one.',409);
        const participants=await rows(db,`SELECT u.codename,COUNT(a.id) AS n FROM participants e JOIN users u ON u.id=e.agent AND u.revoked=0
         LEFT JOIN assignments a ON a.op=e.op AND a.agent=e.agent WHERE e.op=? GROUP BY e.agent`,op.id);
        requireValue(participants.length>=2,'Recruit at least two operatives.');
        requireValue(participants.every(a=>a.n===op.mission_count),'Every participating agent needs '+op.mission_count+' assigned missions.');
        if(!op.repeats)requireValue(!(await get(db,'SELECT 1 FROM assignments WHERE op=? GROUP BY mission HAVING count(*)>1',op.id)),'Remove shared assignments before activation.');
        requireValue(!op.ends||Date.parse(op.ends)>Date.now(),'Change the expired end date before activating.');
      }
      const result=await db.batch([
        p(db,'UPDATE operations SET status=? WHERE id=? AND status=?',next,op.id,op.status),
        message(db,op.id,null,'OPERATION '+next.toUpperCase(),next==='Active'?'Your classified assignments have been authorised. Proceed with discretion.':'Mission Control has updated the operational status to '+next.toLowerCase()+'.','Priority'),
        audit(db,op.id,user.id,'Operation '+next,op.name)
      ]);
      requireValue(changes(result[0]),'Operation status changed. Reload and try again.',409);
      return {};
    }
    case 'reset': {
      requireValue(input.confirm===op.reference,'Enter the operation reference to confirm.');
      requireValue(activeOps.includes(op.status),'Archived operations are preserved. Open a new operation for the next deployment.');
      const id=uuid();
      await db.batch([
        p(db,"UPDATE operations SET status='Terminated' WHERE id=?",op.id),
        p(db,`INSERT INTO operations(id,name,reference,briefing,mission_count,win_count,auto_verify,repeats)
          SELECT ?,name,reference||'-R',briefing,mission_count,win_count,auto_verify,repeats FROM operations WHERE id=?`,id,op.id),
        p(db,'INSERT INTO participants(op,agent) SELECT ?,agent FROM participants WHERE op=?',id,op.id),
        audit(db,op.id,user.id,'Operation reset','This operation was archived. A fresh roster was prepared.')
      ]);
      return {op:id};
    }
    case 'feature': {
      requireValue(op.status==='Completed'||op.status==='Terminated','Conclude the operation before selecting debrief reports.');
      requireValue(!op.published,'Withdraw the debrief before changing the published selection.');
      const id=str(input.id,60);
      const result=await run(db,`UPDATE reports SET featured=? WHERE id=? AND EXISTS(SELECT 1 FROM assignments WHERE id=reports.assignment AND op=?)`,
        input.featured?1:0,id,op.id);
      requireValue(changes(result),'Report not found.',404);
      await db.batch([audit(db,op.id,user.id,'Debrief report selection',id)]);
      return {};
    }
    case 'publish': {
      requireValue(['Completed','Terminated'].includes(op.status),'Conclude the operation before publishing.');
      await db.batch([p(db,'UPDATE operations SET published=? WHERE id=?',input.publish?1:0,op.id),
        audit(db,op.id,user.id,input.publish?'Debrief published':'Debrief withdrawn',op.name)]);
      return {};
    }
    case 'removeDemo': {
      requireValue(input.confirm==='REMOVE DEMO','Enter REMOVE DEMO to confirm.');
      requireValue(!(await get(db,`SELECT 1 FROM operations o JOIN participants pa ON pa.op=o.id JOIN users u ON u.id=pa.agent WHERE u.demo=1 AND o.status IN ('Active','Suspended')`)),'Conclude any live test operations first.');
      await db.batch([
        p(db,'DELETE FROM reports WHERE agent IN (SELECT id FROM users WHERE demo=1) OR target IN (SELECT id FROM users WHERE demo=1)'),
        p(db,'DELETE FROM message_reads WHERE agent IN (SELECT id FROM users WHERE demo=1)'),
        p(db,'DELETE FROM messages WHERE agent IN (SELECT id FROM users WHERE demo=1)'),
        p(db,'DELETE FROM assignments WHERE agent IN (SELECT id FROM users WHERE demo=1)'),
        p(db,'DELETE FROM participants WHERE agent IN (SELECT id FROM users WHERE demo=1)'),
        p(db,'DELETE FROM users WHERE demo=1'),
        p(db,'DELETE FROM missions WHERE demo=1 AND id NOT IN (SELECT mission FROM assignments)'),
        p(db,'UPDATE missions SET archived=1 WHERE demo=1'),
        audit(db,op.id,user.id,'Demonstration data removed','Test accounts removed and referenced sample missions archived')
      ]);
      return {};
    }
    default: throw error(404,'Action not recognised.');
  }
}
