const CORE_COLUMNS = ['reference', 'revision', 'objective', 'success_condition', 'difficulty', 'channel', 'family',
  'medium', 'target_count', 'camera_required', 'recon_clue', 'approval_status', 'legacy_reference', 'mission_type'];
const CORE_MIX = {Accessible:2, Standard:3, Stretch:1};
const CORE_CHANNELS = ['Voice', 'Chat', 'Flexible', 'Camera'];
const CORE_POOL = {REASSIGN:2, RECON:3, COUNTER:2, DIVERT:2, REDEPLOY:2, DECOY:2, TRACE:1};
const CORE_ASSETS = Object.keys(CORE_POOL);
const coreObjKey = text => text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const coreOrder = (list, seed, key = x => x) => {
  const rank = x => {
    let n = 2166136261;
    for (const char of seed + ':' + key(x)) n = Math.imul(n ^ char.charCodeAt(0), 16777619);
    n ^= n >>> 16;
    n = Math.imul(n, 0x7feb352d);
    n ^= n >>> 15;
    return n >>> 0;
  };
  return [...list].sort((a,b) => rank(a)-rank(b) || String(key(a)).localeCompare(String(key(b))));
};

function coreParseCSV(raw) {
  requireValue(typeof raw === 'string' && raw.length > 0 && raw.length <= 200000, 'Choose a CSV file up to 200 KB.');
  const input = raw.replace(/^\uFEFF/, '');
  const lines = [];
  let row = [], cell = '', quoted = false, closed = false;
  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (input[i + 1] === '"') {cell += char; i++}
      else {quoted = false; closed = true}
    } else if (char === ',' || char === '\r' || char === '\n') {
      row.push(cell.trim());
      cell = ''; closed = false;
      if (char === ',') continue;
      if (char === '\r' && input[i+1] === '\n') i++;
      if (row.some(Boolean)) lines.push(row);
      row = [];
    } else if (char === '"' && !cell && !closed) quoted = true;
    else if (char !== '"' && (!closed || /\s/.test(char))) cell += char;
    else throw error(400, 'Check the quotes in CSV record ' + (lines.length + 1) + '.');
  }
  requireValue(!quoted, 'Close the quoted field in the last CSV record.');
  if (cell || row.length) lines.push([...row,cell.trim()]);
  const headers = lines.shift() ?? [];
  requireValue(new Set(headers).size === headers.length && CORE_COLUMNS.every(column=>headers.includes(column)), 'Use the core mission CSV headers.');
  requireValue(lines.length > 0 && lines.length <= 120, 'Include 1–120 records in each upload.');
  return lines.map((line,i)=>({line:i+2,length:line.length,expected:headers.length,
    mission:Object.fromEntries(CORE_COLUMNS.map(k=>[k,line[headers.indexOf(k)] ?? '']))}));
}

function coreReviewCSV(s, raw) {
  const references = new Set(s.catalogue.map(m=>m.reference+'@'+m.revision));
  const objectives = new Map(s.catalogue.map(m=>[coreObjKey(m.objective),m.reference]));
  const rows = [];
  const added = [];
  for (const {line,length,expected,mission:m} of coreParseCSV(raw)) {
    const key = m.reference+'@'+m.revision;
    const objectiveKey = coreObjKey(m.objective);
    const camera = /^yes$/i.test(m.camera_required);
    const reasons = [];
    if (length !== expected) reasons.push('Check the number of columns.');
    if (!/^[A-Z0-9-]{2,30}$/.test(m.reference) || !/^[a-z0-9.-]{1,25}$/i.test(m.revision)) reasons.push('Enter a valid reference and revision.');
    if (!objectiveKey || m.objective.length > 420 || !m.success_condition || m.success_condition.length > 550 ||
        !m.recon_clue || m.recon_clue.length > 240 || !m.family || m.family.length > 65 || !m.medium || m.medium.length > 100) reasons.push('Check objective, success condition, clue, family and medium.');
    if (!Object.hasOwn(CORE_MIX,m.difficulty) || !CORE_CHANNELS.includes(m.channel) ||
        !['1','2'].includes(m.target_count) || !/^(yes|no)$/i.test(m.camera_required) ||
        camera !== (m.channel==='Camera') || !['draft','approved'].includes(m.approval_status) ||
        m.mission_type !== 'field' || (m.legacy_reference && !/^[A-Z0-9-]{2,30}$/.test(m.legacy_reference))) reasons.push('Check the difficulty, channel, participants, camera and review fields.');
    if (references.has(key)) reasons.push('This reference and revision already exist.');
    if (objectives.has(objectiveKey) && objectives.get(objectiveKey)!==m.reference) reasons.push('This objective duplicates another mission.');
    rows.push({line,reference:m.reference.slice(0,30),status:reasons.length?'Needs correction':'Draft',reasons});
    if (reasons.length) continue;
    references.add(key);
    objectives.set(objectiveKey,m.reference);
    added.push({id:key,...m,target_count:Number(m.target_count),camera_required:camera,approval_status:'draft'});
  }
  requireValue(s.catalogue.length + added.length <= 240, 'This operation can hold up to 240 mission revisions.');
  s.catalogue.push(...added);
  return {rows, added:added.length};
}

const coreCompatible = (m,a) => (
  (m.channel==='Chat' ? a.chat : m.channel==='Voice' ? a.voice : m.channel==='Camera' ? a.camera && a.voice : a.chat || a.voice)
  && !a.exposed.includes(coreObjKey(m.objective))
);
function coreRosterCompatible(s,m,a){
  if(!coreCompatible(m,a))return false;
  const targets=Object.values(s.members).filter(t=>t.id!==a.id&&t.state==='enrolled'&&
    (m.channel==='Camera'?t.camera&&t.voice:m.channel==='Voice'||m.medium==='audio-message'?t.voice:true));
  return targets.length>=m.target_count;
}
const coreMinimumTime=m=>/Separate exchanges must be at least 30 minutes apart\./.test(m.success_condition)?30*60000:0;
// Conservative cross-family exclusions found in v3.2 functional testing.
// Source objectives and intelligence wording remain frozen.
const CORE_CLUE_OVERLAPS=[
  ['M-003','M-114','M-183','M-202','M-213','M-228','M-235'],
  ['M-036','M-189','M-227','M-234'],['M-077','M-191','M-216'],
  ['M-118','M-212'],['M-096','M-236'],['M-181','M-215'],['M-029','M-037'],
  ['M-021','M-031','M-094','M-184','M-193','M-204','M-221','M-225','M-151','M-121','M-209'],
  ['M-199','M-210','M-222'],['M-039','M-196','M-198','M-211'],['M-190','M-224'],
  ['M-026','M-203','M-231'],['M-023','M-185'],['M-085','M-177','M-206'],['M-097','M-205']
];
const coreFalseClueCompatible=(m,active)=>!active.some(a=>a.family===m.family||coreObjKey(a.recon_clue)===coreObjKey(m.recon_clue)||
  CORE_CLUE_OVERLAPS.some(group=>group.includes(m.reference)&&group.includes(a.reference)));
const coreWritten = (m,a) => a.chat&&(m.channel==='Chat'||m.channel==='Flexible');
const coreApproved = s => {
  const latest = new Map();
  for (const mission of s.catalogue) if (mission.approval_status==='approved') latest.set(mission.reference,mission);
  return [...latest.values()];
};

function coreAllocate(s) {
  const players = coreOrder(Object.values(s.members).filter(a=>a.state==='enrolled'),s.seed,a=>a.id);
  requireValue(players.length===5 && players.every(a=>a.chat), 'Five consenting operatives with a written channel are required for this ruleset.',409);
  const catalogue = coreOrder(coreApproved(s),s.seed,m=>m.id);
  const used = new Set();
  const hand = Object.fromEntries(players.map(a=>[a.id,[]]));
  const tasks = Object.entries(CORE_MIX).reverse().flatMap(([difficulty,count])=>
    Array.from({length:count},()=>players.map(a=>[a,difficulty])).flat());
  let steps = 0;
  function search(index) {
    if (++steps>25000) return false;
    if (index===tasks.length) {
      const reserve = catalogue.filter(m=>!used.has(m.id));
      // Reserve one distinct compatible option of each difficulty per operative.
      const matching = new Map();
      function match(a,difficulty,seen) {
        const options = reserve.filter(m=>m.difficulty===difficulty && !m.camera_required && coreRosterCompatible(s,m,a));
        for (const m of options) {
          if (seen.has(m.id)) continue;
          seen.add(m.id);
          const previous = matching.get(m.id);
          if (!previous || match(...previous,seen)) {
            matching.set(m.id,[a,difficulty]);
            return true;
          }
        }
        return false;
      }
      return players.every(a=>Object.keys(CORE_MIX).every(d=>match(a,d,new Set())));
    }
    const [agent,difficulty]=tasks[index];
    const current=hand[agent.id];
    const written=current.filter(m=>coreWritten(m,agent)).length;
    const families=new Set(current.map(m=>m.family));
    const available=catalogue.filter(m=>m.difficulty===difficulty && !used.has(m.id) && coreRosterCompatible(s,m,agent)
      && current.filter(x=>x.family===m.family).length<2
      && (!m.camera_required || !current.some(x=>x.camera_required))
      && (written >= 2 || written+6-current.length>2 || coreWritten(m,agent)));
    available.sort((a,b)=>Number(families.has(a.family))-Number(families.has(b.family)) ||
      (written<2?Number(coreWritten(b,agent))-Number(coreWritten(a,agent)):0));
    for (const mission of available) {
      used.add(mission.id);
      current.push(mission);
      if (search(index+1)) return true;
      current.pop();
      used.delete(mission.id);
      if (steps>25000) break;
    }
    return false;
  }
  requireValue(catalogue.length>=45 && search(0), 'The approved catalogue cannot supply six compatible missions and distinct reserves for each operative. Review approvals and channel coverage.',409);
  return {players,hand};
}

function coreDraftChoices(s, players) {
  const order=coreOrder(players,s.seed+':draft',a=>a.id);
  const sequence=[...order,...order.toReversed()];
  const pool={...CORE_POOL};
  const picked=Object.fromEntries(order.map(a=>[a.id,[]]));
  function pick(index) {
    if (index===sequence.length) return true;
    const a=sequence[index];
    const ranking=[...new Set([...a.ranking,...CORE_ASSETS])];
    for (const type of ranking) {
      if (!pool[type] || picked[a.id].includes(type)) continue;
      pool[type]--;
      picked[a.id].push(type);
      if (pick(index+1)) return true;
      picked[a.id].pop();
      pool[type]++;
    }
    return false;
  }
  requireValue(pick(0),'The starting asset pool cannot supply two distinct assets to everyone.',409);
  return {order:order.map(a=>a.id),pool,picked};
}
