const SESSION_SECONDS = 60 * 60 * 24 * 7;
const enc = new TextEncoder();
const now = () => Math.floor(Date.now()/1000);
const uuid = () => crypto.randomUUID();
const hex = value => Array.from(new Uint8Array(value), b => b.toString(16).padStart(2,'0')).join('');
const random = size => hex(crypto.getRandomValues(new Uint8Array(size)));
const digest = async value => hex(await crypto.subtle.digest('SHA-256', enc.encode(value)));
const error = (status,message) => Object.assign(new Error(message),{status});
const requireValue = (value, message, status=400) => { if (!value) throw error(status,message); };
const str = (value,max=200) => String(value ?? '').trim().slice(0,max);
const required = (value,max,label) => { const v=str(value,max); requireValue(v,label+' is required.'); return v; };
const validCode = code => /^[!-~]{16,120}$/.test(code);
const p = (db,sql,...args) => db.prepare(sql).bind(...args);
const get = (db,sql,...args) => p(db,sql,...args).first();
const rows = async (db,sql,...args) => (await p(db,sql,...args).all()).results;
const run = (db,sql,...args) => p(db,sql,...args).run();
const changes = result => result?.meta?.changes ?? 0;

function equal(a,b) {
  let diff = a.length ^ b.length;
  for (let i=0; i<Math.max(a.length,b.length); i++) diff |= (a.charCodeAt(i)||0) ^ (b.charCodeAt(i)||0);
  return diff === 0;
}

async function codeHash(code,salt) {
  const key = await crypto.subtle.importKey('raw',enc.encode(code),'PBKDF2',false,['deriveBits']);
  return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:enc.encode(salt),iterations:100000},key,256));
}

function sessionCookie(token='',age=0) {
  return '__Host-dco='+token+'; Path=/; Max-Age='+age+'; Secure; HttpOnly; SameSite=Strict';
}

async function session(request,db) {
  const token=request.headers.get('cookie')?.match(/(?:^|;\s*)__Host-dco=([a-f0-9]{64})(?:;|$)/)?.[1];
  if (!token) return null;
  const tokenHash=await digest(token);
  return get(db,`SELECT u.*,s.token FROM sessions s JOIN users u ON u.id=s.user
   WHERE s.token=? AND s.expires>? AND s.generation=u.generation AND u.revoked=0`,tokenHash,now());
}

async function limit(db,key,max) {
  const window = Math.floor(now()/900);
  const result = await get(db,`INSERT INTO attempts VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET
   hits=CASE WHEN window=excluded.window THEN hits+1 ELSE 1 END, window=excluded.window RETURNING hits`,key,window);
  requireValue(result.hits<=max,'Too many access attempts. Try again in 15 minutes.',429);
}

async function authenticate(request,env,input) {
  const db=env.DB;
  const designation=str(input.designation,45).toUpperCase();
  const code=str(input.code,121);
  const remote=request.headers.get('CF-Connecting-IP') || 'unknown';
  const remoteKey=await digest(remote);
  await limit(db,'client:'+remoteKey,35);
  await limit(db,'identity:'+await digest(remoteKey+':'+designation),8);
  if (Math.random()<0.07) await db.batch([p(db,'DELETE FROM attempts WHERE window<?',Math.floor(now()/900)-4),p(db,'DELETE FROM sessions WHERE expires<?',now())]);

  let user=await get(db,'SELECT * FROM users WHERE designation=?',designation);
  if (!user && designation==='MISSION-CONTROL' && env.DCO_INITIAL_ACCESS_CODE && equal(code,env.DCO_INITIAL_ACCESS_CODE)) {
    const salt=random(16);
    await run(db,`INSERT OR IGNORE INTO users(id,designation,role,hash,salt,real_name,codename,clearance)
      VALUES(?,?,'admin',?,?,'Mission Control','MISSION CONTROL',6)`,uuid(),designation,await codeHash(code,salt),salt);
    user=await get(db,'SELECT * FROM users WHERE designation=?',designation);
    await ensureOperation(db);
  }
  const provided=await codeHash(code || '-',user?.salt ?? 'a83ece7f81cd9b676c455313ec7caa67');
  if (!user || user.revoked || !equal(provided,user.hash)) {
    await run(db,"INSERT INTO activity(action,detail) VALUES('Access denied',?)",designation.slice(0,45));
    throw error(401,'Access denied. Check your identification and access code.');
  }
  const token=random(32);
  await db.batch([
    p(db,'INSERT INTO sessions VALUES(?,?,?,?)',await digest(token),user.id,user.generation,now()+SESSION_SECONDS),
    p(db,'UPDATE users SET last_seen=CURRENT_TIMESTAMP WHERE id=?',user.id),
    p(db,"INSERT INTO activity(user,action,detail) VALUES(?,'Identification',?)",user.id,designation)
  ]);
  return json({role:user.role,codename:user.codename},200,{'Set-Cookie':sessionCookie(token,SESSION_SECONDS)});
}

async function readJSON(request) {
  requireValue(request.headers.get('content-type')?.split(';')[0]==='application/json','Expected a JSON request.',415);
  const reader=request.body?.getReader();
  requireValue(reader,'A request body is required.');
  let total=0;
  const decoder=new TextDecoder();
  let text='';
  for (;;) {
    const {done,value}=await reader.read();
    if (done) break;
    total+=value.length;
    if (total>300000) { await reader.cancel(); throw error(413,'Request is too large.'); }
    text+=decoder.decode(value,{stream:true});
  }
  try {
    const value=JSON.parse(text+decoder.decode());
    requireValue(value && typeof value==='object' && !Array.isArray(value),'Expected an object.');
    return value;
  } catch { throw error(400,'Invalid request body.'); }
}

const fileTypes = {'image/jpeg':[255,216,255],'image/png':[137,80,78,71,13,10,26,10],'image/webp':[82,73,70,70]};
async function upload(request,env,user,kind) {
  requireValue(env.BUCKET,'Private file storage is unavailable.',503);
  requireValue(kind==='evidence' || (['photo','mission','transmission'].includes(kind) && user.role==='admin'),'Access denied.',403);
  const type=request.headers.get('content-type');
  const prefix=fileTypes[type];
  requireValue(prefix,'Use a JPG, PNG or WebP image.',415);
  const reader=request.body?.getReader();
  requireValue(reader,'Select an image.');
  const chunks=[];
  let bytes=0;
  for (;;) {
    const {done,value}=await reader.read();
    if (done) break;
    bytes+=value.length;
    if (bytes>4*1024*1024) { await reader.cancel(); throw error(413,'Images must be 4 MB or smaller.'); }
    chunks.push(value);
  }
  const buffer=new Uint8Array(bytes);
  let offset=0;
  for(const chunk of chunks){buffer.set(chunk,offset);offset+=chunk.length}
  requireValue(prefix.every((byte,index)=>buffer[index]===byte) && (type!=='image/webp' || String.fromCharCode(...buffer.slice(8,12))==='WEBP'),'The file does not match its image format.',415);
  const key=kind+'/'+user.id+'/'+uuid();
  await env.BUCKET.put(key,buffer,{httpMetadata:{contentType:type}});
  if(kind==='mission'){
    const title=str(new URL(request.url).searchParams.get('title'),100)||'Untitled archive photograph';
    try{await run(env.DB,'INSERT INTO mission_images(key,title) VALUES(?,?)',key,title)}
    catch(failure){await env.BUCKET.delete(key);throw failure}
  }
  return {key};
}

async function privateFile(env,user,url) {
  const key=url.searchParams.get('key') ?? '';
  requireValue(/^(evidence|photo|mission|transmission)\/[a-z0-9-]+\/[a-z0-9-]+$/.test(key),'File not found.',404);
  let allowed=false;
  if (key.startsWith('photo/')) {
    allowed=await get(env.DB,'SELECT 1 FROM users WHERE photo=? AND (?=\'admin\' OR id=?)',key,user.role,user.id);
  } else if(key.startsWith('mission/')) {
    allowed=user.role==='admin'
      ? await get(env.DB,'SELECT 1 FROM mission_images WHERE key=?',key)
      : await get(env.DB,`SELECT 1 FROM assignments a JOIN missions m ON m.id=a.mission JOIN operations o ON o.id=a.op
        WHERE m.image=? AND a.agent=? AND o.status NOT IN ('Preparing','Recruitment open') LIMIT 1`,key,user.id);
  } else if(key.startsWith('transmission/')) {
    allowed=await get(env.DB,`SELECT 1 FROM messages m WHERE m.image=? AND (?='admin' OR
      ((m.agent IS NULL OR m.agent=?) AND EXISTS(SELECT 1 FROM participants p WHERE p.op=m.op AND p.agent=?))) LIMIT 1`,key,user.role,user.id,user.id);
  } else {
    allowed=await get(env.DB,`SELECT 1 FROM reports r JOIN assignments a ON a.id=r.assignment JOIN operations o ON o.id=a.op
      WHERE r.evidence=? AND (r.agent=? OR (?='admin' AND (o.blind_draw=0 OR o.published=1)))`,key,user.id,user.role);
  }
  requireValue(allowed,'File not found.',404);
  const object=await env.BUCKET?.get(key);
  requireValue(object,'File not found.',404);
  return response(object.body,object.httpMetadata?.contentType ?? 'application/octet-stream');
}
