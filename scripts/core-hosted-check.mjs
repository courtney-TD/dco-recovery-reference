import assert from 'node:assert/strict';
import {createInterface} from 'node:readline';
import {randomUUID,createHash} from 'node:crypto';

const origin=process.argv[2];
assert.ok(origin?.startsWith('https://'));
const lines=createInterface({input:process.stdin});
const input=JSON.parse((await lines[Symbol.asyncIterator]().next()).value);
lines.close();
const base=Date.now();
const hour=3600000;
const {grant}=input;
async function req(path,{cookie,body,status=200}={}){
  const r=await fetch(origin+path,{method:body===undefined?'GET':'POST',headers:{
    ...(cookie?{Cookie:cookie}:{}),...(body!==undefined?{Origin:origin,'Content-Type':'application/json'}:{})
  },body:body===undefined?undefined:JSON.stringify(body)});
  let result;
  const text=await r.text();
  try{result=JSON.parse(text)}catch{result={}}
  assert.equal(r.status,status,path+' · '+(result.error??''));
  return {cookie:r.headers.getSetCookie().find(x=>x.startsWith('__Host-dco-core='))?.split(';')[0],body:result,text};
}
await req('/');
await req('/core');
await req('/api/core/operations',{status:401});
await req('/api/delivery-scheduler',{body:{},status:401});
const options={starts:base-60_000,ends:base+4*24*hour,resupplyAt:base+21*hour,opens:0,closes:24,everyDay:true};
const hash=value=>createHash('sha256').update(value).digest('hex');
const fingerprint=hash(grant).slice(0,12);
const operation='core-qa-'+fingerprint;
const setup=input.resume?{operation,accounts:Array.from({length:6},(_,i)=>({id:operation+'-'+i,
  designation:'CORE-QA-'+fingerprint.slice(0,8).toUpperCase()+'-'+i,code:hash(grant+':test-identity:'+i)}))}:
  (await req('/api/core/test-bootstrap',{body:{grant,...options},status:201})).body;
await req('/api/core/test-bootstrap',{body:{grant,...options},status:409});
const {operation:op}=setup;
const members=await Promise.all(setup.accounts.map(async a=>{
  const identification=await req('/api/core/identify',{body:{designation:a.designation,code:a.code}});
  assert.ok(identification.cookie);
  return {id:a.id,codename:a.codename,cookie:identification.cookie};
}));
const [admin,...players]=members;
const read=(who)=>req('/api/core/state?op='+op,{cookie:who.cookie}).then(r=>r.body);
const command=(who,action,values={},status=200)=>req('/api/core/command?op='+op,{
  cookie:who.cookie,body:{action,commandId:randomUUID(),...values},status
}).then(r=>r.body);
await req('/api/state',{cookie:players[0].cookie,status:401});
await req('/api/core/state?op=initial',{cookie:players[0].cookie,status:404});
let current=await read(admin);
if(current.phase==='draft')await command(admin,'enrolment');
for(let index=0;index<players.length;index++){
  const player=players[index];
  if((await read(player)).membership==='invited')await command(player,'enrol',{consent:true,voice:index!==4,camera:false});
}
console.log('Hosted: isolated roster confirmed.');
await command(players[0],'authorise',{},403);

const columns='reference,revision,objective,success_condition,difficulty,channel,family,medium,target_count,camera_required,recon_clue,approval_status,legacy_reference,mission_type';
const csv=[columns,...[['Accessible',16],['Standard',20],['Stretch',11]].flatMap(([difficulty,count])=>Array.from({length:count},(_,i)=>
  [difficulty.slice(0,3).toUpperCase()+'-'+i,'1','Synthetic '+difficulty+' '+i,'Return acknowledgement '+i,
    difficulty,'Chat','Synthetic family '+i%8,'Internal chat',i===0?2:1,'no','Synthetic clue '+difficulty+' '+i,'draft','','field'].join(',')))].join('\n');
current=await read(admin);
if(!current.catalogue.length){
  const review=await command(admin,'import',{csv});
  assert.equal(review.review.filter(r=>r.status==='Draft').length,47);
  await command(admin,'validate',{},409);
}
const catalogue=(await read(admin)).catalogue.filter(m=>m.approval_status==='draft');
for(let i=0;i<catalogue.length;i+=5){
  await Promise.all(catalogue.slice(i,i+5).map(m=>command(admin,'approve',{id:m.id,decision:'approved'})));
}
console.log('Hosted: synthetic mission revisions approved.');
if((await read(admin)).phase==='enrolment')await command(admin,'validate');
if((await read(admin)).phase==='validated')await command(admin,'authorise');
const views=await Promise.all(players.map(read));
assert.equal(views[0].phase,'active');
assert.equal(new Set(views.flatMap(x=>x.slots.map(m=>m.objective))).size,30);
assert.ok(views.every(x=>x.slots.length===6&&x.holdings.length===2&&x.score===0));
const privateMission=views[1].slots[0].objective;
assert.ok(!JSON.stringify(views[0]).includes(privateMission));
assert.ok(!(await read(admin)).slots);
console.log('Hosted: five synthetic identities enrolled; 47 fixture revisions reviewed; 30 distinct assignments and 10 assets issued privately.');

const a=players[0], b=players[1], c=players[2];
const mission=views[0].slots.find(x=>x.targets===1);
const commandId=randomUUID(), values={commandId,slot:mission.id,revision:mission.revision,witnesses:[b.id],actual:Date.now()};
const [one,two]=await Promise.all([command(a,'claim',values),command(a,'claim',values)]);
assert.deepEqual(one,two);
const claim=(await read(b)).claims.find(x=>x.respond);
assert.equal(claim.objective,mission.objective);
await command(c,'answerClaim',{id:claim.id,answer:'confirm'},404);
assert.ok(!(await read(c)).claims.some(x=>x.id===claim.id));
await command(b,'answerClaim',{id:claim.id,answer:'confirm'});
assert.equal((await read(a)).score,1);
await command(a,'suspect',{target:c.id,interaction:'Synthetic call'},200);
const challenge=(await read(c)).requests.find(x=>x.respond);
await command(c,'answerSuspicion',{id:challenge.id,answer:'caught',slot:views[2].slots[0].id});
const caught=(await read(a)).requests.find(x=>x.id===challenge.id);
assert.equal(caught.status,'caught');
assert.ok(!JSON.stringify(caught).includes(views[2].slots[0].objective));
const second=(await read(a)).slots.find(x=>x.state==='Active'&&x.targets===1);
await command(a,'claim',{slot:second.id,revision:second.revision,witnesses:[b.id],actual:Date.now()});
const secondClaim=(await read(b)).claims.find(x=>x.respond);
await command(b,'answerClaim',{id:secondClaim.id,answer:'dispute'});
assert.equal((await read(admin)).openClaims.length,1);
await command(admin,'decideClaim',{id:secondClaim.id,decision:'reject',reason:'Synthetic disputed claim resolved.'});
assert.equal((await read(a)).score,1);
await command(admin,'pause');
assert.equal((await read(a)).phase,'paused');
await command(admin,'resume');
assert.equal((await read(a)).phase,'active');
console.log('Hosted: concurrent retry, entitled witness only, point credit, private catch, dispute decision and pause/resume verified.');

await command(admin,'offlineCheck',{target:a.id});
const offline=(await read(admin)).offline;
assert.equal(offline.status,'armed');
for(const who of members)await req('/api/core/disconnect',{cookie:who.cookie,body:{}});
await req('/api/core/operations',{cookie:admin.cookie,status:401});
console.log('Hosted: offline transmission queued, all six synthetic sessions closed. Await native scheduler evidence.');
