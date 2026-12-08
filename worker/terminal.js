'use strict';
const terminal=document.querySelector('#terminal');
const announcement=document.querySelector('#announcement');
const emptyMissionFilters=()=>({search:'',category:'',difficulty:''});
const view={libraryFilters:emptyMissionFilters(),data:null,page:'',selection:'',op:'',notice:'',plan:null,editing:'',recruitment:null,roster:'',missionSort:'position',chapter:0};
const $=(selector,element=document)=>element.querySelector(selector);
const $$=(selector,element=document)=>[...element.querySelectorAll(selector)];
const escapeHTML=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const e=value=>escapeHTML(String(value??'').replace(/\bdon['’]?t\s+get\s+got\b!?/gi,'QUIET SIGNAL'));
const f=(value,empty)=>value?e(value):empty;
const clock=()=>new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Johannesburg',hourCycle:'h23',hour:'2-digit',minute:'2-digit',second:'2-digit'}).format(new Date())+' SAT';
const serverDate=value=>new Date(value?.replace(' ','T').replace(/(T\d\d:\d\d(?::\d\d(?:\.\d+)?)?)$/,'$1Z'));
const formatDate=value=>value?serverDate(value).toLocaleString('en-GB',{timeZone:'Africa/Johannesburg',dateStyle:'medium',timeStyle:'short'})+' SAT':'—';
const checked=value=>value?' checked':'';
const selected=(a,b)=>a===b?' selected':'';
const empty=value=>'<p class="muted">'+e(value)+'</p>';
const privateURL=key=>'/api/file?key='+encodeURIComponent(key);
const button=(label,action,value='',primary=false)=>'<button type="button" data-do="'+e(action)+'" data-value="'+e(value)+'"'+(primary?' class="primary"':'')+'>'+e(label)+'</button>';
const submit=label=>'<button class="primary" type="submit">'+e(label)+'</button>';
const form=(name,content)=>'<form data-form="'+name+'">'+content+'</form>';
const actions=(...buttons)=>'<div class="actions">'+buttons.join('')+'</div>';
const field=(label,name,value='',opts='')=>'<label><span>'+e(label)+'</span><input name="'+e(name)+'" value="'+escapeHTML(value)+'" '+opts+'></label>';
const area=(label,name,value='',opts='')=>'<label><span>'+e(label)+'</span><textarea name="'+e(name)+'" '+opts+'>'+escapeHTML(value)+'</textarea></label>';
const hidden=(name,value)=>'<input type="hidden" name="'+escapeHTML(name)+'" value="'+escapeHTML(value)+'">';
const select=(label,name,options,value,attributes='')=>'<label><span>'+e(label)+'</span><select name="'+e(name)+'" '+attributes+'>'+options.map(item=>{const [key,text]=Array.isArray(item)?item:[item,item];return '<option value="'+e(key)+'"'+selected(key,value)+'>'+e(text)+'</option>'}).join('')+'</select></label>';
const check=(label,name,value,id='')=>'<label class="check"><input type="checkbox" name="'+e(name)+'" value="'+e(id||'1')+'"'+checked(value)+'><span>'+e(label)+'</span></label>';
const options=(legend,body)=>'<fieldset><legend>'+e(legend)+'</legend><div class="options">'+body+'</div></fieldset>';
const panel=(html)=>'<div class="panel">'+html+'</div>';
const doc=(title,text)=>'<details class="panel"><summary>'+e(title)+'</summary><div class="pre">'+e(text)+'</div></details>';
const datum=(label,val)=>'<dt>'+e(label)+'</dt><dd>'+e(val)+'</dd>';
const detail=entries=>'<dl>'+entries.map(([k,v])=>datum(k,v)).join('')+'</dl>';
const table=(head,records)=>'<div class="table-wrap"><table><thead><tr>'+head.map(h=>'<th scope="col">'+e(h)+'</th>').join('')+'</tr></thead><tbody>'+records.map(row=>'<tr>'+row.map(cell=>'<td>'+cell+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
const tag=text=>'<span class="tag">'+e(text)+'</span>';
const heading=(title,reference='')=>terminalPage(title);
const globe='<svg viewBox="0 0 86 86" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><circle cx="43" cy="43" r="36"/><ellipse cx="43" cy="43" rx="25" ry="36"/><ellipse cx="43" cy="43" rx="12" ry="36"/><path d="M43 7v72M7 43h72M12 26c18 9 44 9 62 0M12 60c18-9 44-9 62 0M21 15c12 8 32 8 44 0M21 71c12-8 32-8 44 0"/><path d="M39 42l4-8 4 8-4 9z" fill="#09160c"/></svg>';
const silhouette='<svg class="silhouette" viewBox="0 0 220 240" aria-label="Anonymous personnel silhouette" role="img"><rect width="220" height="240" fill="#142b19"/><path d="M0 40h220M0 80h220M0 120h220M0 160h220M0 200h220M40 0v240M80 0v240M120 0v240M160 0v240M200 0v240" stroke="#284c2e"/><path d="M18 240c5-43 24-63 63-74l7-24c-13-14-19-35-19-55 0-33 15-51 41-51s41 18 41 51c0 20-6 41-19 55l7 24c39 11 58 31 63 74z" fill="#080f09"/></svg>';
const agency='<span>DIRECTORATE OF<br>COVERT OPERATIONS</span>';
const footer=(withSound=false)=>'<footer class="footer"><strong>REMAIN UNDETECTED. TRUST NO ONE.</strong><span>DCO NETWORK // TERMINAL 026 // RESTRICTED ACCESS</span>'+(withSound?soundButton():'')+'</footer>';
const fileInput=(label,name)=>'<label><span>'+e(label)+'</span><input type="file" name="'+e(name)+'" accept="image/jpeg,image/png,image/webp"></label>';

const speakerBody='<path d="M3 9h4l5-4v14l-5-4H3z"/>';
const iconPaths={
  speaker:speakerBody+'<path d="M16 9a4 4 0 0 1 0 6m2-8a7 7 0 0 1 0 10"/>',
  muted:speakerBody+'<path d="m16 9 5 6m0-6-5 6"/>',
  home:'<path d="m2 11 10-8 10 8M5 10v11h5v-7h4v7h5V10"/>',
  target:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.5"/><path d="M12 1v5m0 12v5M1 12h5m12 0h5"/>',
  folder:'<path d="M3 5h6l2 3h10v12H3z"/>',
  inbox:'<rect x="2.5" y="5" width="19" height="14" rx="1"/><path d="m3 6 9 7 9-7"/>',
  radio:'<circle cx="12" cy="8" r="1.5"/><path d="m12 10-5 11m5-11 5 11M9 17h6M7 4a6 6 0 0 0 0 8m10-8a6 6 0 0 1 0 8M4 2a9 9 0 0 0 0 12M20 2a9 9 0 0 1 0 12"/>',
  person:'<circle cx="12" cy="7.5" r="4"/><path d="M3.5 21v-2a5 5 0 0 1 5-5h7a5 5 0 0 1 5 5v2z"/>',
  exit:'<path d="M13 5H3v14h10M9 12h13m-4-4 4 4-4 4"/>',
  layers:'<path d="m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5"/>',
  clipboard:'<rect x="4" y="5" width="16" height="17" rx="1"/><path d="M9 2h6v6H9zm0 10h6m-6 4h6"/>',
  shield:'<path d="M12 2 3.5 6v5c0 5 4 8.5 8.5 11 4.5-2.5 8.5-6 8.5-11V6zM8 12l3 3 5-6"/>',
  log:'<path d="M8 5h13M8 12h13M8 19h13"/><circle cx="3.5" cy="5" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="19" r="1"/>',
  settings:'<circle cx="12" cy="12" r="3.5"/><path d="m10 2-.6 3-2 .9-2.6-1.4-2.4 2.4 1.5 2.6-.8 2-3.1.6v3.2l3.1.6.8 2-1.5 2.5 2.4 2.4 2.6-1.4 2 .8.6 3.2h3.3l.6-3.2 2-.8 2.6 1.4 2.4-2.4-1.5-2.5.8-2 3.1-.6v-3.2l-3.1-.6-.8-2 1.5-2.6-2.4-2.4-2.6 1.4-2-.9-.6-3z" transform="translate(2 0) scale(.85)"/>'
};
const navIcons={Briefing:'home',Missions:'target',Intelligence:'folder',Transmissions:'radio',Profile:'person',Standings:'log',Disconnect:'exit',Operations:'target',Personnel:'person','Mission library':'layers',Assignments:'clipboard',Verification:'shield','Activity log':'log',Settings:'settings',Debrief:'folder'};
const icon=name=>'<svg class="terminal-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+iconPaths[name]+'</svg>';
const archive={
  microphone:'Recording equipment',operative:'Street surveillance',cipher:'Cipher rotors',reflection:'Window reflections',
  radio:'Shortwave radio',harbour:'Harbour surveillance',telephone:'Rotary telephone',paperwork:'Confidential files',
  radar:'Radar station',coffee:'Office desk',terminal:'Computer terminal',corridor:'Office corridor',signals:'Ground station'
};
const missionScenes={ECHO:'microphone',BLACKBIRD:'operative',CIPHER:'cipher',MIRROR:'reflection',SPECTRE:'corridor',REDLINE:'telephone',
  STATIC:'radio',MIRAGE:'radar',PAPERCLIP:'paperwork',FREQUENCY:'harbour',SIDEWINDER:'terminal','DOUBLE TAKE':'coffee'};
const categoryScenes={'Verbal influence':['microphone','telephone'],'Persuasion':['coffee','telephone'],'Misdirection':['reflection','operative'],
  'Digital interaction':['terminal','radio'],'Social interaction':['operative','coffee'],'Visual deception':['paperwork','reflection'],'Improvisation':['corridor','harbour']};
const archiveURL=name=>'/archive/'+name+'.webp';
const missionThumb=mission=>'<span class="mission-thumb photo-surface"><img src="'+e(missionVisual(mission))+'" alt="" decoding="async"></span>';
function missionVisual(mission){
  if(mission.scene)return mission.scene;
  if(mission.image?.startsWith('archive:'))return archiveURL(mission.image.slice(8));
  if(mission.image)return privateURL(mission.image);
  const pool=categoryScenes[mission.category]||['radar','corridor'];
  const variant=[...(mission.reference||mission.id||'')].reduce((total,char)=>total+char.charCodeAt(0),0)%pool.length;
  return archiveURL(missionScenes[mission.codename?.toUpperCase()]||pool[variant]);
}
function distinctMissionPhotos(missions){
  const chosen=new Set(missions.filter(m=>m.image).map(missionVisual));
  const fallbacks=Object.keys(archive).map(archiveURL);
  return missions.map(mission=>{
    const preferred=missionVisual(mission);
    const scene=mission.image||!chosen.has(preferred)?preferred:fallbacks.find(url=>!chosen.has(url))||preferred;
    chosen.add(scene);
    return {...mission,scene};
  });
}
const inspectGlyph='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg>';
const photograph=(src,alt,classes='',caption='')=>'<figure class="photograph '+classes+'"><button type="button" class="photo-surface inspect-photo" data-inspect-photo aria-label="Inspect '+e(alt||'image')+'"><img src="'+e(src)+'" alt="'+e(alt||'Image')+'" decoding="async"><span class="inspect-glyph">'+inspectGlyph+'</span></button>'+(caption?'<figcaption>'+e(caption)+'</figcaption>':'')+'</figure>';
const readouts=items=>'<dl class="readouts">'+items.map(([label,value])=>'<div><dt>'+e(label)+'</dt><dd>'+e(value)+'</dd></div>').join('')+'</dl>';
const screenHeading=(title,meta,extra='')=>terminalPage(title,'',extra);
const recordHeading=(label,extra='')=>'<div class="record-heading"><h2>'+e(label)+'</h2>'+extra+'</div>';
const reference=id=>String(id||'').slice(0,8).toUpperCase();
const timeOnly=value=>value?formatDate(value).split(', ').at(-1):'—';
function navButton(page,unread){
  const disconnect=page==='Disconnect';
  return '<button type="button" data-do="'+(disconnect?'disconnect':'page')+'" data-value="'+e(page)+'"'+(view.page===page?' aria-current="page"':'')+'>'+icon(navIcons[page])+
    '<span>'+e(page)+'</span>'+(unread&&page==='Transmissions'?'<small class="nav-count" aria-label="'+unread+' unread">'+unread+'</small>':'')+'</button>';
}

async function api(path,data,raw){
  const options={credentials:'same-origin',cache:'no-store'};
  if(data!==undefined){options.method='POST';options.headers={'Content-Type':raw?data.type:'application/json'};options.body=raw?data:JSON.stringify(data)}
  const response=await fetch('/api/'+path,options).catch(()=>{
    throw Error('The terminal lost its connection. Check your connection and try again.');
  });
  const body=await response.json().catch(()=>({}));
  if(!response.ok){const failure=new Error(body.error||'Terminal connection failed.');failure.status=response.status;throw failure}
  return body;
}
const refresh=async()=>{
  view.data=await api('state'+(view.op?'?op='+encodeURIComponent(view.op):''));
  if(!view.page)view.page=view.data.role==='admin'?'Operations':'Briefing';
  view.op=view.data.op?.id||'';
};
const showError=(message,formTarget)=>{
  const openDialog=$('dialog[open]');
  const target=formTarget||(openDialog?$('.dialog-error',openDialog):$('#terminal-error'));
  if(target){
    target.textContent=message;
    if(message){target.tabIndex=-1;target.focus({preventScroll:true})}
    if(message)(formTarget?target.parentElement:target).scrollIntoView({block:'nearest'});
  }
  announcement.textContent=message;
};
const preference=(key,value)=>{
  try{if(value!==undefined)localStorage.setItem(key,value);return localStorage.getItem(key)}catch{return null}
};
let soundMuted=preference('dco-sound')==='muted';
let audioContext;
const cueNotes={
  tap:[[155,.034,0]],
  acknowledge:[[275,.045,0],[390,.075,.047]],
  denied:[[230,.065,0],[155,.09,.064]]
};
function playCue(cue='tap'){
  if(soundMuted||document.hidden)return;
  const Context=window.AudioContext||window.webkitAudioContext;
  if(!Context)return;
  try{
    audioContext??=new Context();
    if(audioContext.state==='suspended')audioContext.resume().catch(()=>{});
    const start=audioContext.currentTime;
    for(const [frequency,duration,delay] of cueNotes[cue]){
      const tone=audioContext.createOscillator();
      const volume=audioContext.createGain();
      const at=start+delay;
      tone.type='triangle';
      tone.frequency.setValueAtTime(frequency,at);
      volume.gain.setValueAtTime(.0001,at);
      volume.gain.exponentialRampToValueAtTime(cue==='tap'?.035:.052,at+.008);
      volume.gain.exponentialRampToValueAtTime(.0001,at+duration);
      tone.connect(volume).connect(audioContext.destination);
      tone.start(at);
      tone.stop(at+duration);
    }
  }catch{/* Sound is optional on browsers without usable audio output. */}
}
const soundIcon=()=>icon(soundMuted?'muted':'speaker');
const soundButton=()=>'<button class="sound-toggle" type="button" data-do="sound" aria-label="Interaction sounds" aria-pressed="'+!soundMuted+'">'+soundIcon()+'</button>';
function toggleSound(control){
  soundMuted=!soundMuted;
  preference('dco-sound',soundMuted?'muted':'enabled');
  control.setAttribute('aria-pressed',String(!soundMuted));
  control.innerHTML=soundIcon();
  if(!soundMuted)playCue('acknowledge');
}
function accessStatus(state){
  return '<header class="access-status"><span>DCO OS v2.6<span class="access-divider"> / </span><span class="access-unit">TERMINAL 026</span></span>'+
    '<strong><span class="access-led" aria-hidden="true"></span>'+e(state)+'</strong><time data-clock>'+clock()+'</time></header>';
}

function bootSequence(signal){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return Promise.resolve(false);
  const commands=[
    ['boot --terminal=026','DCO SYSTEM ROM v2.6','ROM initialised',12],
    ['selftest --memory','640 KB conventional memory','Memory check complete',32],
    ['mount /dco/system','System volume mounted','System volume online',56],
    ['load /dco/auth.console','Personnel console loaded','Access console loaded',80],
    ['exec personnel-login','Awaiting agent identification','Access terminal ready',100]
  ];
  terminal.innerHTML=accessStatus('SYSTEM STARTUP')+
    '<main class="boot-screen"><span class="sr-only" role="status">Starting access terminal.</span><section class="boot-console">'+
    '<header class="boot-heading"><div class="boot-seal">'+globe+'</div><div><span>DIRECTORATE OF COVERT OPERATIONS</span><h1>Terminal startup</h1></div></header>'+
    '<ol class="boot-transcript" aria-hidden="true">'+commands.map(([,result])=>'<li class="boot-entry"><div class="boot-prompt">'+
      '<span class="boot-host">DCO:026&gt;</span> <code></code></div>'+
      '<div class="boot-output"><span>[ OK ]</span> '+e(result)+'</div></li>').join('')+'</ol>'+
    '<div class="boot-phase" aria-hidden="true"><span id="boot-phase">Initialising display</span><span id="boot-percent">00%</span></div>'+
    '<div class="boot-progress" aria-hidden="true">'+Array.from({length:15},()=>'<span></span>').join('')+'</div>'+
    '<div class="boot-actions"><button type="button" id="skip-boot">Skip startup <kbd>Esc</kbd></button></div>'+
    '</section></main>'+footer();

  const lines=$$('.boot-entry',terminal);
  const blocks=$$('.boot-progress span',terminal);
  const phase=$('#boot-phase',terminal);
  const percent=$('#boot-percent',terminal);
  const skip=$('#skip-boot',terminal);
  return new Promise(resolve=>{
    let timer;
    let deadline;
    let frame;
    let step=0;
    const finish=(animate=false)=>{
      clearTimeout(timer);
      clearTimeout(deadline);
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown',skipOnEscape);
      signal.removeEventListener('abort',cancel);
      skip.remove();
      phase.textContent='Opening access terminal';
      resolve(animate);
    };
    const cancel=()=>finish();
    const skipOnEscape=event=>{if(event.key==='Escape'){event.preventDefault();cancel()}};
    const typeNext=()=>{
      const [command,,status,progress]=commands[step];
      const line=lines[step];
      const code=$('code',line);
      const start=performance.now();
      line.classList.add('boot-entry-active');
      const type=now=>{
        const count=Math.min(command.length,Math.floor((now-start)/17));
        code.textContent=command.slice(0,count);
        if(count<command.length){
          frame=requestAnimationFrame(type);
          return;
        }
        line.classList.replace('boot-entry-active','boot-entry-done');
        phase.textContent=status;
        percent.textContent=progress+'%';
        blocks.slice(0,Math.round(progress*blocks.length/100)).forEach(block=>block.classList.add('boot-block-lit'));
        step++;
        timer=step===lines.length?setTimeout(()=>finish(true),450):setTimeout(typeNext,105);
      };
      frame=requestAnimationFrame(type);
    };
    skip.addEventListener('click',cancel,{once:true});
    document.addEventListener('keydown',skipOnEscape);
    signal.addEventListener('abort',cancel,{once:true});
    timer=setTimeout(typeNext,200);
    deadline=setTimeout(()=>finish(true),3400);
  });
}

function brand(meta){
  return '<header class="brand"><div class="brand-mark">'+globe+'</div><div class="brand-name">'+agency+'</div><div class="brand-meta">'+meta+'<br><span class="clock" data-clock>'+clock()+'</span></div></header>';
}
function login(message='',animate=false){
  $$('dialog[open]').forEach(box=>box.close());
  terminalDrafts.clear();
  delete terminal.dataset.location;
  view.libraryFilters=emptyMissionFilters();
  terminal.classList.remove('auth-screen');
  view.incoming='';view.data=null;view.page='';view.selection='';view.op='';view.editing='';view.plan=null;view.recruitment=null;view.notice='';view.roster='';view.chapter=0;
  terminal.innerHTML=accessStatus('ACCESS LOCKED')+
    '<main class="login'+(animate?' login-reveal':'')+'"><section class="login-station">'+
    '<header class="login-identity"><div class="login-seal">'+globe+'</div>'+
    '<h1>Directorate of <br>Covert Operations</h1><p>RESTRICTED INTELLIGENCE NETWORK</p></header>'+
    '<section class="login-form" aria-labelledby="access-heading"><h2 id="access-heading">Personnel identification</h2>'+
    '<div class="error-box" id="terminal-error" role="alert">'+e(message)+'</div>'+
    form('identify',field('Agent identification','designation','','required autocomplete="username" spellcheck="false" placeholder="DCO-____" maxlength="45"')+
      field('Personal access code','code','','required type="password" autocomplete="current-password" maxlength="120"')+
      actions(submit('Authorise access'),soundButton()))+
    '</section>'+terminalWorkspaceSwitcher(true)+'<p class="access-notice">AUTHORISED PERSONNEL ONLY. ACCESS ATTEMPTS ARE RECORDED.</p></section></main>'+footer();
}
function list(items,action,active,labeler){
  if(!items.length)return empty('No records on file.');
  return '<div class="list">'+items.map(item=>{
    const [title,meta]=labeler(item);
    return '<button type="button" data-do="'+action+'" data-value="'+e(item.id)+'" aria-pressed="'+(item.id===active)+'"'+(item.unread?' class="read-unread"':'')+'><span>'+e(title)+'</span><small>'+e(meta)+'</small></button>';
  }).join('')+'</div>';
}
function operationSwitcher(data){
  return data.operations.length>1?select('Operation','operation',data.operations.map(o=>[o.id,o.reference?o.reference+' // '+o.name:o.name+' // '+o.status]),data.op?.id):'';
}
function render({background=false}={}){
  const d=view.data;
  if(!d){login();return}
  terminalRememberForms();
  const location=JSON.stringify([view.op,d.profile?.id??d.role,view.page,...(view.page==='Transmissions'?[txView.tab,txView.selected]:[])]);
  const samePage=terminal.dataset.location===location;
  const scrollTop=samePage&&(background||!view.notice)?$('.main',terminal)?.scrollTop:0;
  const openPanels=background?$$('.main details[id][open]',terminal).map(el=>el.id):[];
  const libraryScroll=$('.library-files',terminal)?.scrollTop;
  const rail=$('.rail',terminal);
  const navScroll=[rail?.scrollLeft??0,rail?.scrollTop??0];
  const admin=d.role==='admin';
  const menu=admin?['Personnel']:['Briefing','Missions','Standings','Intelligence','Transmissions','Profile'];
  if(!admin&&d.debrief)menu.push('Debrief');
  const unread=admin?0:d.messages.filter(m=>!m.read_at).length;
  const meta='<strong>DCO OS v2.6</strong><br>STATUS: '+e((d.op?.status??'Standby').toUpperCase())+
    '<br>'+(admin?'COMMAND CLEARANCE':'FIELD CLEARANCE // '+e(d.profile.designation));
  terminalFrame({meta,label:admin?'Mission Control':'Field terminal',identity:admin?'Administrative access':d.profile.designation,
    navigation:menu.map(page=>navButton(page,unread)).join(''),disconnect:navButton('Disconnect',0),
    className:admin?'admin-screen':'agent-screen',
    content:(view.notice?'<div class="notice-box" role="status">'+e(view.notice)+'</div>':'')+
      (!admin&&view.incoming?'<div class="tx-incoming" role="status">'+button('Incoming transmission · Open','openMessage',view.incoming)+'</div>':'')+
      '<div id="terminal-error" class="error-box" role="alert"></div>'+(admin?controlPage(d):agentPage(d))});
  terminal.dataset.location=location;
  terminal.classList.add('auth-screen');
  for(const id of openPanels){
    const panel=$('#'+CSS.escape(id),terminal);
    if(panel)panel.open=true;
  }
  terminalRestoreForms(location,samePage);
  $('.main',terminal).scrollTop=scrollTop??0;
  const menuRail=$('.rail',terminal);
  menuRail.scrollTo(...navScroll);
  if(!samePage)$('[aria-current="page"]',menuRail)?.scrollIntoView({block:'nearest',inline:'nearest'});
  const library=$('.library-files',terminal);
  if(library&&libraryScroll!==undefined)library.scrollTop=libraryScroll;
}
const progress=missions=>({accomplished:missions.filter(m=>m.status==='Accomplished').length,compromised:missions.filter(m=>m.status==='Compromised').length,active:missions.filter(m=>m.status==='Active').length,pending:missions.filter(m=>m.status==='Awaiting verification').length});
function squares(missions){
  return '<div class="progress" aria-label="Mission progress">'+missions.map(m=>{
    const markers={'Accomplished':['done','✓'],'Compromised':['failed','×'],'Awaiting verification':['pending','·']};
    const [cls,mark]=markers[m.status]||['',''];
    return '<span class="square '+cls+'" aria-label="'+e(m.codename+' '+m.status)+'" title="'+e(m.codename+' '+m.status)+'">'+mark+'</span>';
  }).join('')+'</div>';
}
const stat=(label,value)=>'<li>'+e(label)+' <strong>'+e(value)+'</strong></li>';
const fieldAccess='Read your own dossier, assigned mission files and transmissions. Submit field reports.';
const commandAccess='Manage agents and assignments, review field reports and send transmissions.';
const chapters=[
 ['Your assignment','Mission Control has issued confidential objectives to test your ability to influence events discreetly. Review your files before attempting an objective.','signals','Directorate communications station'],
 ['Protect classified material','Your dossier and mission files are for your eyes only. Keep your objectives private until you complete or compromise them.','paperwork','Confidential papers from the archive'],
 ['Maintain your cover','Continue your normal routine. Carry out objectives during ordinary conversations and activities, whenever a suitable opening presents itself.','coffee','A cup on an office desk'],
 ['Work the opening','You may attempt objectives in any order. Approach a participating agent unless your mission file names a specific operative.','reflection','Reflections in office windows'],
 ['Cover compromised','If another agent correctly identifies your attempt before you complete the objective, acknowledge the breach and report the mission as compromised. That assignment is closed.','operative','An unidentified operative on a rain-soaked street'],
 ['File a field report','Once you complete an objective, reveal it to the agent who took part. Submit an account to Mission Control for verification.','microphone','Archival field recording equipment'],
 ['Read the room','An unusual request or an ordinary conversation may conceal another agent’s objective. Pay attention to the details.','cipher','Close-up of cipher rotors'],
 ['Stay within the network','Carry out objectives only with participating agents. Respect personal boundaries, confidential information and essential operations.','corridor','A secured Directorate corridor'],
 ['Elite Operative status','Mission Control awards Elite Operative status to the first agent to reach the operation’s verified mission requirement.','radar','A radar station under night surveillance']
];
function briefingPage(d){
  const op=d.op;
  if(!op)return screenHeading('Standing by','BRIEFING')+empty('Mission Control has yet to enlist this agent into an operation.');
  const score=progress(d.missions);
  const canReport=!reportUnavailable(d);
  const isElite=op.winner===d.profile.id;
  const intro=op.can_submit?'Mission Control has released '+d.missions.length+' classified files to your terminal. Field deployment is authorised.':
    reportingClosed(op);
  const latest=d.messages[0];
  return screenHeading(op.name,'OPERATION // '+op.reference,operationSwitcher(d))+
    '<section class="briefing-grid"><section class="brief-copy">'+
    '<div class="welcome-note"><h2>Welcome, Agent '+e(d.profile.codename)+'.</h2><p>'+e(intro)+'</p></div>'+
    actions(canReport?button('Report accomplished','chooseMissionReport','',true):'',
      button('View my missions','page','Missions',!canReport),button('View standings','page','Standings'))+
    '<h2>Mission progress</h2>'+readouts([['Available',score.active],['Awaiting verification',score.pending],['Accomplished',score.accomplished],['Compromised',score.compromised]])+
    '<div class="goal-line"><strong>Elite Operative progress</strong><span>'+score.accomplished+' / '+op.win_count+' verified</span></div>'+squares(d.missions)+
    '</section><section class="brief-photo"><h2>DCO HEADQUARTERS <span>// ARCHIVE 026</span></h2>'+
    photograph('/hq.webp','Archival photograph of the Directorate headquarters','headquarters-photo')+'</section></section>'+
    (op.winner_name?'<div class="notice-box priority"><strong>'+e(isElite?'FINAL OBJECTIVE VERIFIED // ELITE OPERATIVE':'OPERATION COMPLETE')+'</strong><br>'+
      e(isElite?'Congratulations, Agent '+d.profile.codename+'. Your permanent record has been updated.':'Agent '+op.winner_name+' has completed the required objectives.')+'</div>':'')+
    (latest?'<button class="latest-signal" type="button" data-do="openMessage" data-value="'+e(latest.id)+'">'+icon('inbox')+
      '<span><small>LATEST TRANSMISSION // MISSION CONTROL</small><strong>'+e(latest.subject)+'</strong></span><time>'+e(timeOnly(latest.created))+'</time></button>':'')+
    '<details id="recruitment" class="panel recruitment"><summary>Recruitment briefing</summary><div class="pre">'+e(op.briefing)+'</div></details>';
}

function reportingClosed(op){
  if(!op)return 'Mission Control must enlist you in an operation before you can report.';
  if(['Preparing','Recruitment open'].includes(op.status))return 'Reporting opens when Mission Control starts the operation.';
  if(op.status==='Suspended')return 'Mission Control has paused reporting for this operation.';
  if(op.ends&&serverDate(op.ends)<=Date.now())return 'Reporting closed '+formatDate(op.ends)+'.';
  if(op.starts&&serverDate(op.starts)>Date.now())return 'Reporting opens '+formatDate(op.starts)+'.';
  return 'Reporting is closed for this operation.';
}
function reportUnavailable(d){
  if(!d.op?.can_submit)return reportingClosed(d.op);
  if(!d.missions.some(m=>m.status==='Active'))return 'You can submit a completion report when you have an active mission.';
  if(!d.targets.length)return 'Your completion report needs a second participating operative. Mission Control can enlist one.';
  return '';
}
function openMissionReport(id,chooser){
  const mission=view.data.missions.find(m=>m.id===id&&m.status==='Active');
  if(reportUnavailable(view.data)||!mission)throw Error('Choose an active mission that is open for reporting.');
  if(chooser){
    chooser.close();
    clearPage('Missions');
    view.selection=id;
    render();
    $('[data-do=reportMission]')?.focus();
  }
  const report=dialog('Report accomplished','<p class="report-mission-name">'+e(mission.codename)+'</p>'+
    '<form id="mission-completion-form" data-form="fieldReport">'+hidden('mission',id)+
    '<p class="muted">Reveal the objective to the operative involved, then record what happened.</p>'+
    area('What happened?','description','','required maxlength="5000" rows="3" autofocus')+
    '<details class="report-attachment"><summary>Add a supporting image <span class="muted">(optional)</span></summary>'+
    fileInput('Image (JPG, PNG or WebP, up to 4 MB)','evidence')+'</details></form>',
    {closeLabel:'Cancel',action:'<button class="primary" type="submit" form="mission-completion-form">Submit report</button>'});
  report.classList.add('mission-report-dialog');
}

function missionPage(d){
  const files=distinctMissionPhotos(d.missions);
  const m=missionSelection(files);
  const title=screenHeading('My missions',d.op?'OPERATION // '+d.op.reference:'FIELD TERMINAL',operationSwitcher(d));
  if(!m)return title+panel('<h2>No mission files available</h2>'+empty(!d.op?'Mission Control will issue your files when you join an operation.':
    ['Preparing','Recruitment open'].includes(d.op.status)?'Your files will appear when Mission Control starts the operation.':'There are no assignments for you in this operation.'));
  const missions=[...files].sort((a,b)=>view.missionSort==='position'?a.position-b.position:
    String(a[view.missionSort]).localeCompare(String(b[view.missionSort]))||a.position-b.position);
  const reports=d.reports.filter(r=>r.assignment===m.id);
  const recent=reports[0];
  const followup=recent?.status==='Needs information';
  const followupForm=followup&&d.op.can_submit?form('followup',hidden('mission',m.id)+hidden('report',recent.id)+'<h3>Mission Control requested more information</h3>'+
    '<p class="pre">'+e(recent.response)+'</p>'+area('Your reply','description','','required maxlength="5000" rows="3"')+
    '<div class="form-error error-box" role="alert"></div>'+submit('Send reply')):'';
  const statusNote=!d.op.can_submit&&(m.status==='Active'||followup)?reportingClosed(d.op):
    m.status==='Active'&&!d.targets.length?reportUnavailable(d):
    m.status==='Awaiting verification'&&!followup?'Your report is with Mission Control. Completion counts once it is approved.':'';
  const status=followup?'Reply requested':m.status;
  return title+
    '<div class="mission-desk" data-open="'+Boolean(view.selection)+'"><section class="mission-browser" aria-label="Mission list">'+
    '<div class="mission-list-heading"><h2>Assigned files ('+missions.length+')</h2>'+select('Sort by','missionSort',[['position','Assignment'],['codename','Codename'],['status','Status']],view.missionSort)+'</div>'+
    '<div class="mission-files">'+missions.map(file=>'<button class="mission-row" type="button" data-do="mission" data-value="'+e(file.id)+'" aria-pressed="'+(m.id===file.id)+'">'+
      missionThumb(file)+'<span class="mission-row-name"><strong>'+e(file.codename)+'</strong></span>'+
      '<span class="mission-list-status">'+e(d.reports.some(r=>r.assignment===file.id&&r.status==='Needs information')?'Reply requested':
        file.status==='Awaiting verification'?'In review':file.status)+'</span></button>').join('')+'</div></section>'+
    '<section class="mission-detail decode-in" tabindex="-1" aria-label="'+e(m.codename)+' mission">'+
    '<div class="mission-back">'+button('Back to mission list','missionList',m.id)+'</div>'+
    '<header class="mission-file-heading">'+tag(m.reference+' // TOP SECRET')+
    '<div><h2 class="mission-display-title">'+e(m.codename)+'</h2><span class="mission-file-status">'+e(status)+'</span></div></header>'+
    '<section class="mission-objective"><h3>Objective</h3><p class="pre">'+e(m.objective)+'</p></section>'+
    (m.instructions?'<section class="mission-instructions"><h3>Field instructions</h3><p class="pre">'+e(m.instructions)+'</p></section>':'')+
    (statusNote?'<p class="mission-status-note">'+e(statusNote)+'</p>':'')+
    (m.status==='Active'&&d.op.can_submit?'<div class="mission-outcome">'+
      actions(d.targets.length?button('Report accomplished','reportMission',m.id,true):'',button('Report compromised','reportAction','compromise'))+'</div>':'')+
    followupForm+photograph(missionVisual(m),'Archival illustration for '+m.codename,'mission-photo','Archival photograph')+
    (reports.length?'<div class="division"><h3>Field reports</h3>'+reports.map(r=>'<details id="field-report-'+escapeHTML(r.id)+'"><summary>'+e(r.status+' // '+formatDate(r.submitted))+'</summary><p class="pre">'+e(r.description)+'</p>'+
      (r.response?'<p class="pre">MISSION CONTROL '+e(r.response)+'</p>':'')+(r.evidence?'<p><a href="'+privateURL(r.evidence)+'" target="_blank" rel="noopener">View supporting image</a></p>':'')+'</details>').join('')+'</div>':'')+'</section></div>';
}

function intelligencePage(d){
  const chapter=view.chapter;
  const first=chapter===0;
  const [name,copy,scene,alt]=chapters[chapter];
  const total=chapters.length;
  const number=i=>String(i+1).padStart(2,'0');
  const target=d.op?.win_count??3;
  return '<div class="manual"><section class="chapter-index">'+recordHeading('Intelligence')+
    '<div class="chapter-links">'+chapters.map(([title],i)=>'<button type="button" data-do="chapter" data-value="'+i+'" aria-pressed="'+(i===chapter)+'"><span>'+number(i)+'</span>'+e(title)+'</button>').join('')+'</div></section>'+
    '<article class="chapter-reader decode-in" tabindex="-1">'+screenHeading(first?'Field protocols':name,'INTELLIGENCE // FIELD MANUAL')+
    photograph(archiveURL(scene),alt,'signals-photo chapter-photo-'+scene)+
    '<div class="chapter-content"><section>'+(first?'<h2>Your assignment</h2>':'')+'<p>'+e(copy)+'</p>'+
    (first||chapter===total-1?'<p>Current operation requirement: '+target+' verified '+(target===1?'mission':'missions')+'.</p>':'')+'</section>'+
    (first?'<aside><h3>Your clearance</h3><p><strong>FIELD</strong><br>'+e(fieldAccess)+'</p><p><strong>COMMAND</strong><br>'+e(commandAccess)+'</p></aside>':'')+'</div>'+
    '<div class="chapter-footer">'+actions(chapter>0?button('Previous chapter','chapter',chapter-1):'',chapter+1<total?button('Next chapter','chapter',chapter+1):'')+
    '<span class="muted">'+number(chapter)+' / '+number(total-1)+'</span></div></article></div>';
}

function selectableTable(headers,records,active,handler){
  return '<div class="table-wrap register-scroll"><table class="terminal-register"><thead><tr>'+headers.map(h=>'<th scope="col">'+e(h)+'</th>').join('')+
    '</tr></thead><tbody>'+records.map(({id,cells,status})=>'<tr'+(id===active?' class="is-selected"':'')+'>'+cells.map((cell,i)=>
    '<td>'+(i===(status??1)?'<button type="button" class="row-select" data-do="'+e(handler)+'" data-value="'+e(id)+'" aria-pressed="'+(id===active)+'">'+cell+'</button>':cell)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
}
function inbox(messages,active,handler){
  return messages.length?selectableTable(['','Ref','Sender','Subject','SAT'],messages.map(m=>({id:m.id,status:3,cells:[
    '<span class="signal-dot'+(m.read_at||handler==='select'?' read':'')+'"></span><span class="sr-only">'+(m.read_at||handler==='select'?'Read':'Unread')+'</span>',
    e(m.metadata?.ref||reference(m.id)), e(m.metadata?.sender||'Mission Control'),e(m.subject)+(m.metadata?.priority&&m.metadata.priority!=='Routine'?' <small class="tx-status">'+e(m.metadata.priority)+'</small>':''),e(timeOnly(m.created).replace(' SAT',''))
  ]})),active,handler):empty('No transmissions on this channel.');
}
function transmissions(d){
  const m=d.messages.find(x=>x.id===view.selection);
  return screenHeading('Transmissions','SECURE INBOX // '+d.messages.filter(x=>!x.read_at).length+' UNREAD')+'<div class="terminal-split transmission-desk">'+
    '<section class="record-panel">'+recordHeading('Inbox')+inbox(d.messages,m?.id,'openMessage')+'</section>'+
    '<article class="record-panel message-reader decode-in" tabindex="-1">'+recordHeading('Incoming transmission',m?tag(reference(m.id)):'')+
    (m?'<section class="record-body"><div class="signal-header">'+icon('radio')+'<div><h2>'+e(m.subject)+'</h2>'+
      detail([['From',m.metadata?.sender||'Mission Control'],['To',m.broadcast?'All operatives':d.profile.codename],['Classification',m.classification],['Received',formatDate(m.created)]])+'</div></div>'+
      txMessage(m)+(m.image?photograph(privateURL(m.image),'Photograph attached to the transmission','transmission-photo'):'')+
      (m.metadata?.ack?(m.acknowledged?'<p class="muted">Acknowledged '+e(formatDate(m.acknowledged))+'.</p>':actions(button('Acknowledge transmission','ackMessage',m.id,true))):'')+'</section>':'<div class="record-body">'+empty('Select a transmission to read it.')+'</div>')+'</article></div>';
}
function dossier(d){
  const a=d.profile;
  const score=progress(d.missions);
  const pending=d.missions.length-score.accomplished-score.compromised;
  const image=a.photo?photograph(privateURL(a.photo),'Personnel photograph','dossier-photo'):'<div class="dossier-photo anonymous-photo">'+silhouette+'</div>';
  return screenHeading('Personnel record','PROFILE // '+a.designation,'<span class="classification-tag">FIELD CLEARANCE</span>')+
    '<div class="personnel-dossier"><section class="portrait-panel">'+image+'<div class="portrait-ref">'+icon('person')+'<span>PERSONNEL ARCHIVE<br>'+e(a.designation)+'</span></div></section>'+
    '<section class="dossier-details">'+tag('AGENT PROFILE // PERSONNEL RECORD')+
    '<dl class="dossier-fields">'+[['Codename',a.codename],['Designation',a.designation],['Identity',a.real_name],['Division',a.division],['Security clearance','Field · '+fieldAccess],
      ['Operational status',d.op?.winner===a.id?'Elite Operative':d.op?.status||'Standby'],['Recruitment date',formatDate(a.created)]].map(([label,value])=>
      '<div><dt>'+e(label)+'</dt><dd>'+e(value)+'</dd></div>').join('')+'</dl>'+
    (a.assessment?'<section class="assessment"><h2>Personnel assessment</h2><p class="pre">'+e(a.assessment)+'</p></section>':'')+'</section></div>'+
    '<section class="dossier-summary"><h2>Mission summary</h2>'+readouts([['Accomplished',score.accomplished],['Compromised',score.compromised],['Remaining',pending],['Elite Operative progress',d.op?score.accomplished+' / '+d.op.win_count:'—']])+'</section>';
}

function standingsPage(d){
  let rank=0;
  let lastScore;
  const leaders=d.standings.map((row,index)=>{
    if(row.completed!==lastScore)rank=index+1;
    lastScore=row.completed;
    return [e(String(rank).padStart(2,'0')),e(row.codename)+(row.own?' <small class="standing-self">YOU</small>':''),e(row.completed)];
  });
  return screenHeading('Operative standings',d.op?'OPERATION // '+d.op.reference:'FIELD DASHBOARD')+
    '<section class="record-panel standings">'+recordHeading('Verified completions')+
    (leaders.length?'<p class="muted">Standings count verified missions for this operation.</p>'+table(['Rank','Codename','Missions completed'],leaders):empty('Standings will appear when you are enlisted in an operation.'))+'</section>';
}
function agentPage(d){
  switch(view.page){
    case 'Missions':return missionPage(d);
    case 'Standings':return standingsPage(d);
    case 'Transmissions':return transmissions(d);
    case 'Intelligence':return intelligencePage(d);
    case 'Profile':return dossier(d);
    case 'Debrief':return d.debrief?heading('Operational debrief',d.op.reference)+panel('<h2>'+e(d.op.winner_name?'Elite Operative '+d.op.winner_name:'Operation concluded')+'</h2>'+
      '<ul class="stats">'+stat('OPERATIVES:',new Set(d.debrief.map(x=>x.codename)).size)+stat('VERIFIED:',d.debrief.filter(x=>x.status==='Accomplished').length)+
      stat('COMPROMISED:',d.debrief.filter(x=>x.status==='Compromised').length)+'</ul>'+
      table(['Agent','Mission','Objective','Outcome'],d.debrief.map(m=>[e(m.codename),e(m.mission_name),e(m.objective),e(m.status)]))+
      (d.selectedReports.length?'<div class="division"><h2>Selected field reports</h2>'+
        d.selectedReports.map(r=>doc(r.codename+' // '+r.mission_name,r.description)).join('')+'</div>':'')):empty('Debrief awaiting clearance.');
    default:return briefingPage(d);
  }
}

function controlOverview(d){
  const {op,people,assignments,reports}=d;
  const members=people.filter(a=>a.participating);
  const queue=reports.filter(r=>['Pending','Needs information'].includes(r.status));
  const counts=progress(assignments);
  const person=members.find(a=>a.id===view.roster)||members[0];
  const transitions={Preparing:['Recruitment open','Active','Terminated'],'Recruitment open':['Active','Terminated'],Active:['Suspended','Completed','Terminated'],Suspended:['Active','Completed','Terminated']};
  const labels={Active:op.status==='Suspended'?'Resume operation':'Activate operation','Recruitment open':'Open recruitment',Suspended:'Suspend operation',Completed:'Conclude operation',Terminated:'Terminate operation'};
  return screenHeading('Mission Control admin overview','OPERATIONS // '+op.reference,operationSwitcher(d))+
    readouts([['Operation status',op.status],['Registered agents',members.length],['Accomplished',counts.accomplished],['Compromised',counts.compromised],['Pending verification',queue.length]])+
    '<div class="terminal-split command-desk"><div class="stack"><section class="record-panel">'+recordHeading('Agent roster ('+members.length+')',person?button('Open record','openPersonnel',person.id):'')+
    (members.length?selectableTable(['ID','Codename','Status','Progress','Compromised'],members.map(a=>{
      const scores=progress(assignments.filter(m=>m.agent===a.id));
      return {id:a.id,cells:[e(a.designation),e(a.codename),e(a.revoked?'Revoked':op.status==='Active'?'Active':'Enlisted'),scores.accomplished+' / '+op.win_count,scores.compromised]};
    }),person?.id,'roster'):empty('Recruit agents to establish the operation roster.'))+'</section>'+
    '<section class="record-panel">'+recordHeading('Verification queue ('+queue.length+')')+reportRegister(queue,view.selection||queue[0]?.id)+'</section></div>'+
    reportReader(d,queue.find(r=>r.id===view.selection)||queue[0])+'</div>'+
    '<section class="record-panel operation-controls">'+recordHeading(op.name)+
    '<div class="record-body">'+detail([['Status',op.status],['Elite Operative',people.find(a=>a.id===op.winner)?.codename||'—'],['Starts',formatDate(op.starts)],['Ends',formatDate(op.ends)]])+
    actions(...(transitions[op.status]||[]).map(status=>button(labels[status],'transition',status,status==='Active')),
      ...(['Completed','Terminated'].includes(op.status)?[button(op.published?'Withdraw debrief':'Publish debrief','publish','',!op.published)]:[]))+'</div></section>'+docNewOperation();
}
function docNewOperation(){
  return '<details class="panel"><summary>Prepare another operation</summary>'+form('newOperation',field('Operation name','name','','required maxlength="100"')+
    field('Reference (leave blank to generate)','reference','','maxlength="50"')+submit('Create operation'))+'</details>';
}
function peoplePage(d){
  const a=d.people.find(x=>x.id===view.selection);
  const locked=!['Preparing','Recruitment open'].includes(d.op.status);
  return heading('Personnel','RECRUITMENT AND ACCESS')+
    '<div class="columns"><div class="stack">'+list(d.people,'select',a?.id,x=>[x.codename,x.designation+(x.revoked?' // REVOKED':x.participating?' // ENLISTED':' // RESERVE')])+
    (!locked?actions(button('Recruit an agent','newRecord','people',true),d.op.blind_draw?'':button('Create three test agents','makeDemo')):'')+'</div>'+
    panel(!a&&locked?empty('Select a personnel record. Recruitment opens during operation preparation.'):
      '<h2>'+e(a?'Personnel record':'Recruit an agent')+'</h2>'+
      (a?.photo?'<p><a href="'+privateURL(a.photo)+'" target="_blank" rel="noopener">View personnel photograph</a></p>':'')+
      form('saveAgent','<div class="grid-fields">'+field('Full name','real_name',a?.real_name,'required maxlength="100" autocomplete="off"')+
        field('Codename (optional)','codename',a?.codename,'maxlength="50" placeholder="Autogenerate"')+
        field('Identification (optional)','designation',a?.designation,'maxlength="42" placeholder="Autogenerate"')+
        (a?'':field('Access code (optional)','code','','type="password" minlength="16" maxlength="120" placeholder="Autogenerate" autocomplete="new-password"'))+
        field('Operational division','division',a?.division??'Covert Field Operations','maxlength="90"')+'</div>'+
        fileInput('Profile photograph (JPG, PNG or WebP)','photo')+area('Personnel assessment','assessment',a?.assessment,'maxlength="2000"')+
        actions(submit(a?'Save personnel record':'Issue credentials'),...(a?[
          button('Reset access code','resetCode',a.id),
          ...(!a.revoked?[button('Revoke access','revoke',a.id)]:[]),
          ...(!a.participating&&!a.revoked&&!locked?[button('Enlist in operation','enlist',a.id)]:[])
        ]:[]))))+'</div>';
}
function missionEditor(d,m){
  const archiveChoices=[...Object.entries(archive).map(([key,title])=>['archive:'+key,title]),...d.missionImages.map(image=>[image.key,image.title])];
  return form('saveMission','<fieldset class="image-controls"><legend>MISSION PHOTOGRAPH</legend><div class="image-editor"><div id="mission-image-preview" class="image-editor-preview"><span>Image preview</span>'+
    photograph(missionVisual(m||{category:d.categories[0]}),'Mission image preview','preview-photo')+'</div><div class="image-editor-controls">'+
    select('Archive image','image',[['','Use category fallback'],...archiveChoices],m?.image||'')+
    fileInput('Upload a photograph (JPG, PNG or WebP)','missionUpload')+
    '</div></div>'+(m?.image?'<div class="image-editor-actions">'+button('Remove custom image','removeMissionImage')+'</div>':'')+'</fieldset>'+
    '<div class="grid-fields">'+field('Reference','reference',m?.reference,'placeholder="Autogenerate" maxlength="42"')+
    field('Title','title',m?.title,'required maxlength="120"')+field('Codename','codename',m?.codename,'maxlength="60"')+
    select('Difficulty','difficulty',d.difficulties,m?.difficulty)+select('Category','category',d.categories,m?.category)+'</div>'+
    area('Objective','objective',m?.objective,'required maxlength="4500"')+area('Additional instructions','instructions',m?.instructions,'maxlength="4500"')+
    actions(submit(m&&view.editing!=='duplicate'?'Save changes':'Create mission'),
      ...(m&&view.editing!=='duplicate'?[button('Duplicate','duplicate',m.id),button(m.archived?'Restore mission':'Archive mission','archiveMission',m.id)]:[])));
}
function libraryPage(d){
  const m=d.library.find(x=>x.id===view.selection);
  const filters=view.libraryFilters;
  return screenHeading('Mission library','REUSABLE OBJECTIVES',
    actions(button('New mission','newRecord','',true),button('Import CSV','openImport'),button('Export CSV','export')))+
    '<div class="toolbar">'+field('Search','search',filters.search,'placeholder="Reference, title or objective"')+
      select('Category','filterCategory',[['','All categories'],...d.categories],filters.category)+
      select('Difficulty','filterDifficulty',[['','All levels'],...d.difficulties],filters.difficulty)+'</div>'+
    '<div class="columns"><div id="library-results">'+libraryList(filteredMissions(d))+'</div>'+
    '<section class="panel mission-record" tabindex="-1"><h2>'+e(view.editing==='duplicate'?'Duplicate mission':m?'Mission record':'New mission')+'</h2>'+missionEditor(d,view.editing==='duplicate'&&m?{...m,reference:''}:m)+'</section></div>';
}
function libraryList(items){
  return items.length?'<div class="mission-files library-files">'+items.map(m=>
    '<button class="mission-row" type="button" data-do="select" data-value="'+e(m.id)+'" aria-pressed="'+(m.id===view.selection)+'">'+
    missionThumb(m)+'<span class="mission-row-name"><strong>'+e(m.codename)+'</strong><small>'+e(m.reference+' // '+m.category)+'</small></span>'+
    '<span class="status-tag">'+e(m.archived?'Archived':m.difficulty)+'</span></button>').join('')+'</div>':empty('No missions match the current filters.');
}
function assignmentsPage(d){
  const {op,people,library,assignments}=d;
  const members=people.filter(a=>a.participating&&!a.revoked);
  const active=library.filter(m=>!m.archived);
  const locked=!['Preparing','Recruitment open'].includes(op.status);
  const headingAndPool=heading('Assignments');
  const blindPanel='<section class="panel blind-draw-panel"><h2>Blind draw</h2><p>'+
    e(op.blind_draw?'Assignments are sealed. Operatives see only their own files and completions are recorded automatically.':
      'Draw missions at random without previewing the assignments. Mission Control sees counts, and agents record their own completions.')+'</p>'+
    (!locked?'<p>Taking part? Recruit or enlist a separate operative identity first, then use that identity to access your own files.</p>'+
      actions(button(op.blind_draw?'Redraw privately':'Draw missions privately','blindDraw','',true)):'')+'</section>';
  if(op.blind_draw)return headingAndPool+(!locked?blindPanel:'')+
    '<section class="division"><h2>Sealed distribution</h2>'+table(['Operative','Files issued'],members.map(agent=>
      [e(agent.codename),e(assignments.filter(row=>row.agent===agent.id).length+' / '+op.mission_count)]))+'</section>';
  const person=members.find(a=>a.id===view.selection)||members[0];
  if(!members.length)return heading('Assignments')+distributionBrief(d,active.length,0)+empty('Enlist agents before distributing mission files.');
  const current=Object.fromEntries(members.map(a=>[a.id,assignments.filter(m=>m.agent===a.id).map(m=>m.mission)]));
  const plan=view.plan||current;
  const assigned=person?plan[person.id]||[]:[];
  const open=person&& !locked;
  const review=members.map(a=>[e(a.codename),e((plan[a.id]||[]).map(id=>library.find(m=>m.id===id)?.codename||'Unknown').join(', ')||'Unassigned'),(plan[a.id]||[]).length+' / '+op.mission_count]);
  return headingAndPool+(!locked?blindPanel:'')+
    (open?'<div class="columns">'+panel('<h2>Manual selection</h2>'+
      select('Agent','assignmentAgent',members.map(a=>[a.id,a.codename]),person.id)+
      form('manualPlan',options('Mission files for '+person.codename,active.map(m=>check(m.reference+' // '+m.codename,'mission',assigned.includes(m.id),m.id)).join(''))+submit('Review selected missions')))+
    panel('<h2>Automatic distribution</h2>'+form('autoPlan',
      select('Method','mode',[['auto','Generate entire roster'],['hybrid','Fill open slots']],'hybrid')+
      '<details><summary>Distribution options</summary>'+
      (op.repeats?options('Issue these objectives to all agents',active.map(m=>check(m.codename,'global',false,m.id)).join('')):'')+
      options('Include categories (blank includes all)',d.categories.map(c=>check(c,'category',false,c)).join(''))+
      options('Exclude categories',d.categories.map(c=>check(c,'exclude',false,c)).join(''))+
      d.difficulties.map(k=>field(k+' slots',k,'0','type="number" min="0" max="'+op.mission_count+'"')).join('')+'</details>'+
      submit('Generate review')) )+'</div>':'')+
    '<section class="division"><h2>'+e(view.plan?'Review before saving':'Saved assignments')+'</h2>'+table(['Operative','Files','Count'],review)+
    (!locked&&view.plan?actions(button('Save reviewed assignments','savePlan','',true),button('Discard review','discardPlan')):'')+'</section>';
}
function reportRegister(records,selection){
  return records.length?selectableTable(['Ref','Mission','Source','Status','SAT'],records.map(r=>({id:r.id,cells:[
    e(reference(r.id)),e(r.mission_name),e(r.reporter),e(r.status),e(timeOnly(r.submitted).replace(' SAT',''))
  ]})),selection,'select'):empty('Incoming field reports will appear here.');
}
const verificationAction=(label,outcome,primary=false)=>'<button type="submit" name="outcome" value="'+outcome+'"'+(primary?' class="primary"':'')+'>'+label+'</button>';
function reportReader(d,report){
  const pending=report&&['Pending','Needs information'].includes(report.status);
  return '<article class="record-panel report-reader">'+recordHeading('Report'+(report?' // '+reference(report.id):''),report?tag(report.status):'')+
  (report?'<section class="record-body decode-in"><h2 class="display-heading">'+e(report.mission_name)+'</h2>'+
    detail([['Reporting agent',report.reporter],...(report.target_name?[['Operative involved',report.target_name]]:[]),['Received',formatDate(report.submitted)],['Objective',report.objective]])+
    '<section class="report-summary"><h3>Report summary</h3><p class="pre">'+e(report.description)+'</p></section>'+
    (report.evidence?'<section><h3>Supporting evidence</h3>'+
      photograph(privateURL(report.evidence),'Supporting image for the report','evidence-photo')+'</section>':'')+
    (report.response?'<p class="pre">RESPONSE: '+e(report.response)+'</p>':'')+
    (pending&&d.op.status==='Active'?form('decide','<input type="hidden" name="id" value="'+e(report.id)+'">'+
      actions(verificationAction('Approve','approve',true),verificationAction('Reject','reject'),verificationAction('Request info','information'))+
      '<details class="verification-options"><summary>Response and rejection settings</summary>'+
      '<div class="verification-response"><div class="error-box verification-error" role="alert"></div>'+
      area('Mission Control response','response','','maxlength="3000"')+'</div>'+
      select('If rejected','rejectOutcome',[['active','Return assignment to active'],['compromised','Mark assignment compromised']],'active')+'</details>'):'')+
    (['Completed','Terminated'].includes(d.op.status)&&!d.op.published?actions(button(report.featured?'Remove from debrief selection':'Include report in debrief','feature',report.id)):'')+
    '</section>':'<div class="record-body">'+empty('Select a field report to review evidence and record a decision.')+'</div>')+'</article>';
}
function verifyPage(d){
  const submissionGuide='<p class="muted">Operatives open an assignment under <strong>My missions</strong> and select <strong>Report accomplished</strong>.</p>';
  if(d.op.blind_draw&&!d.op.published)return screenHeading('Verification','BLIND OPERATION')+
    empty('No reports awaiting review.');
  const report=d.reports.find(r=>r.id===view.selection)||d.reports[0];
  const optionsForCorrection=d.assignments.map(a=>[a.id,(d.people.find(p=>p.id===a.agent)?.codename||'')+' // '+a.codename+' // '+a.status]);
  return screenHeading('Verification','FIELD REPORT REVIEW')+submissionGuide+'<div class="terminal-split">'+
    '<section class="record-panel">'+recordHeading('Report register ('+d.reports.length+')')+reportRegister(d.reports,report?.id)+'</section>'+
    reportReader(d,report)+'</div>'+
    (['Active','Suspended'].includes(d.op.status)&&optionsForCorrection.length?'<div class="division"><details class="panel"><summary>Correct an assignment status</summary>'+
      form('correct',select('Assignment','id',optionsForCorrection,'')+select('Corrected status','status',['Active','Compromised','Accomplished'],'Active')+
      area('Reason for correction','response','','required maxlength="1000"')+submit('Record correction'))+'</details></div>':'');
}
const presets={
  'Operational update':'Field operations are underway. Your colleagues have been deemed temporarily trustworthy. Proceed with discretion.',
  'Security alert':'Increased suspicious activity has been reported across the network. Remain alert.',
  'Suspension notice':'Field operations have been suspended. Your mission files remain accessible. Await further instructions.',
  'Final debriefing':'Field operations have concluded. Consult your Operational Debrief for the Directorate’s findings.'
};
function legacyTransmissions(d){
  const legacy=d.messages.filter(x=>!x.transmission);
  const m=legacy.find(x=>x.id===view.selection);
  const recipients=d.people.filter(a=>a.participating&&(!a.revoked||a.id===m?.agent));
  return screenHeading('Transmissions','COMMUNICATIONS MANAGEMENT')+'<div class="terminal-split transmission-desk">'+
    '<section class="record-panel">'+recordHeading('Sent transmissions',button('New transmission','newRecord'))+
    inbox(legacy,m?.id,'select')+'</section>'+
    '<section class="record-panel">'+recordHeading(m?'Revise transmission':'Compose transmission',m?tag(reference(m.id)):'')+
    '<div class="record-body">'+form('send',(m?'':select('Template (optional)','template',[['','Write your own'],...Object.keys(presets)],''))+
      '<div class="grid-fields">'+select('Recipient','agent',[['','All operatives'],...recipients.map(a=>[a.id,a.codename])],m?.agent||'')+
      select('Classification','classification',['Restricted','Top secret','Priority'],m?.classification||'Restricted')+'</div>'+
      field('Subject','subject',m?.subject,'required maxlength="150"')+area('Transmission','content',m?.content,'required maxlength="12000"')+
      (m?.image?photograph(privateURL(m.image),'Current transmission attachment','preview-photo')+check('Remove current attachment','removeAttachment',false):'')+
      fileInput('Attach photograph (optional)','transmissionUpload')+
      actions(submit(m?'Save revision':'Send transmission'),button('Preview','previewMessage')))+'</div></section></div>';
}
const satField=value=>value?new Date(serverDate(value).getTime()+7200000).toISOString().slice(0,16):'';
const satTimestamp=value=>value?new Date(value+'+02:00').toISOString():null;
const distributionName=operation=>operation.repeats?'Shared objectives permitted':'Unique objectives across the operation';
function distributionBrief(d,eligible,enlisted){
  const required=d.op.mission_count*(d.op.repeats&&enlisted>0?1:enlisted);
  return '<div class="distribution-brief"><strong>'+e(distributionName(d.op))+'</strong><p>'+
    e(d.op.repeats?'Different agents can receive the same objective. Each agent’s assignment and outcome stay private.':'Each objective can be issued to only one agent in this operation.')+'</p>'+
    '<p>'+e(eligible+' active files · '+required+' needed for '+enlisted+' '+(enlisted===1?'agent':'agents')+' before filters or difficulty quotas.')+'</p></div>';
}
function settingsPage(d){
  const o=d.op;
  return heading('Settings','OPERATION CONFIGURATION')+'<div class="stack">'+panel(form('settings','<div class="grid-fields">'+
    field('Operation name','name',o.name,'required maxlength="100"')+field('Operation reference','reference',o.reference,'required maxlength="50"')+
    field('Missions per agent','mission_count',o.mission_count,'required type="number" min="1" max="24"')+
    field('Verified missions for Elite Operative status','win_count',o.win_count,'required type="number" min="1" max="24"')+
    field('Starts (SAT)','starts',satField(o.starts),'type="datetime-local"')+field('Ends (SAT)','ends',satField(o.ends),'type="datetime-local"')+'</div>'+
    '<p class="muted">Start and end use South African time (UTC+2). Leave a field blank for no start or end limit.</p>'+
    select('Objective distribution','repeats',[['0','Unique across the operation'],['1','Allow sharing between agents']],String(o.repeats))+
    '<p class="muted">Unique distribution protects the surprise. Shared objectives stretch a smaller archive. Every agent receives distinct files in their own dossier.</p>'+
    (o.blind_draw?'<p class="muted">Completions are recorded automatically in a blind operation.</p>':check('Automatically approve submitted reports','auto_verify',o.auto_verify))+
    area('Recruitment briefing','briefing',o.briefing,'maxlength="14000"')+submit('Save operation settings')))+
    '<details class="panel"><summary>Change Mission Control access code</summary>'+form('adminCode',field('New access code','code','','required type="password" minlength="16" maxlength="120" autocomplete="new-password"')+
    '<p class="muted">Changing the code ends existing Mission Control sessions.</p>'+submit('Change access code'))+'</details>'+
    (['Preparing','Recruitment open','Active','Suspended'].includes(o.status)?'<details class="panel"><summary>Reset operation and archive current records</summary>'+
    form('reset','<p>Enter '+e(o.reference)+' to terminate and archive the current operation and prepare a fresh roster.</p>'+field('Confirm operation reference','confirm','','required')+submit('Archive and reset'))+'</details>':'')+
    '<details class="panel"><summary>Remove demonstration data</summary>'+form('removeDemo','<p>Enter REMOVE DEMO to remove temporary accounts and unassigned example missions. Referenced sample missions are archived.</p>'+
    field('Confirmation','confirm','','required')+submit('Remove demonstration data'))+'</details></div>';
}
function controlPage(d){
  switch(view.page){
    case 'Personnel':return peoplePage(d);
    case 'Mission library':return libraryPage(d);
    case 'Assignments':return assignmentsPage(d);
    case 'Verification':return verifyPage(d);
    case 'Transmissions':return controlTransmissions(d);
    case 'Activity log':return heading('Activity log','RECENT NETWORK EVENTS')+
      table(['Date / SAT','Identity','Event','Record'],d.activity.map(x=>[e(formatDate(x.created)),e(x.designation||'System'),e(x.action),e(x.detail)]));
    case 'Settings':return settingsPage(d);
    default:return controlOverview(d);
  }
}

function dialog(title,html,{closeLabel='Close',action=''}={}){
  const opener=document.activeElement;
  const box=document.createElement('dialog');
  box.setAttribute('aria-label',title);
  box.innerHTML='<h2>'+e(title)+'</h2><div class="dialog-error error-box" role="alert"></div>'+html+
    '<form method="dialog" class="actions dialog-actions"><button type="submit">'+e(closeLabel)+'</button>'+action+'</form>';
  // Preserve the submit buttons inside their original forms so existing validation,
  // submitter handling, and upload progress remain intact.
  const forms=[...box.querySelectorAll('form:not([method="dialog"])')];
  const footer=box.querySelector('.dialog-actions');
  if(!action&&forms.length===1){
    const form=forms[0],groups=[...form.querySelectorAll('.actions')];
    const group=groups[groups.length-1];
    if(group&&group.querySelector('button[type="submit"]')){
      const cancel=footer.querySelector('button');
      cancel.type='button';
      cancel.addEventListener('click',()=>box.close());
      group.prepend(cancel);group.classList.add('dialog-form-actions');
      footer.remove();
    }
  }
  if(!action&&!forms.length&&closeLabel==='Close'){footer.classList.add('v3-close-only');const close=footer.querySelector('button');close.setAttribute('aria-label','Close');close.textContent='×'}
  document.body.append(box);
  box.addEventListener('close',()=>{box.remove();if(opener?.isConnected)opener.focus({preventScroll:true})},{once:true});
  box.showModal();
  return box;
}
function showRecruitment(records){
  const text=records.map(a=>[
    'DIRECTORATE OF COVERT OPERATIONS','TOP SECRET // EYES ONLY','','RECRUITMENT NOTICE','','Agent '+a.codename+',','',
    'You have been selected for a classified assignment. Access the Directorate’s intelligence terminal with the credentials below.','',
    'TERMINAL: '+location.origin,'AGENT IDENTIFICATION: '+a.designation,'CODENAME: '+a.codename,'PERSONAL ACCESS CODE: '+a.code,'',
    'Your instructions await. Maintain absolute discretion.','','MISSION CONTROL','END OF TRANSMISSION.'
  ].join('\n')).join('\n\n------------------------------\n\n');
  const box=dialog('Recruitment notice','<p>Copy or print these credentials now. The access codes are displayed once.</p>'+
    '<textarea aria-label="Recruitment notice" readonly>'+e(text)+'</textarea><div class="print-notice" hidden>'+e(text)+'</div>'+
    actions(button('Copy notice','copyNotice'),button('Print notice','printNotice')));
  $('.print-notice',box).removeAttribute('hidden');
}
const mutate=async(action,values={},notice='Record updated.')=>{
  const result=await api('control',{...values,action,op:view.op});
  if(result.op){view.op=result.op;view.page='Operations';view.selection='';view.roster=''}
  if(result.id&&view.page==='Personnel')view.selection=result.id;
  view.notice=notice;
  return result;
};
async function redraw(){await refresh();render()}
const clearPage=page=>{view.page=page;view.selection='';view.editing='';view.notice='';view.plan=null};
function missionSelection(missions=view.data.missions){
  return missions.find(m=>m.id===view.selection)||
    missions.find(m=>view.data.reports.some(r=>r.assignment===m.id&&r.status==='Needs information'))||
    missions.find(m=>m.status==='Active')||missions[0];
}
const formValues=formElement=>Object.fromEntries(new FormData(formElement));
const uploadFile=(formElement,kind)=>{
  const file=$('input[type=file]',formElement)?.files[0];
  if(file&&!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Choose a JPG, PNG or WebP image.');
  if(file?.size>4*1024*1024)throw Error('Choose an image of 4 MB or less.');
  const title=kind==='mission'&&file?'&title='+encodeURIComponent(file.name.replace(/\.[^.]+$/,'')):'';
  return file?api('upload?kind='+kind+title,file,true).then(r=>r.key):null;
};
function previewMissionImage(formElement){
  const preview=$('#mission-image-preview img',formElement);
  const file=$('[name=missionUpload]',formElement).files[0];
  const mission={image:$('[name=image]',formElement).value,category:$('[name=category]',formElement).value,
    codename:$('[name=codename]',formElement).value,reference:$('[name=reference]',formElement).value};
  preview.src=missionVisual(mission);
  if(file&&file.size<=4*1024*1024&&['image/jpeg','image/png','image/webp'].includes(file.type)){
    const reader=new FileReader();
    reader.onload=()=>{if(preview.isConnected&&$('[name=missionUpload]',formElement).files[0]===file)preview.src=reader.result};
    reader.readAsDataURL(file);
  }
}
const focusPanel=(selector)=>$(selector)?.focus({preventScroll:!matchMedia('(max-width: 960px)').matches});
function focusNotice(){
  const notice=$('.main [role=status]');
  notice?.setAttribute('tabindex','-1');
  notice?.focus();
}
function filteredMissions(data){
  const {search,category,difficulty}=view.libraryFilters;
  const query=search.trim().toLowerCase();
  return data.library.filter(m=>(!query||[m.reference,m.title,m.codename,m.objective].join(' ').toLowerCase().includes(query))&&
    (!category||m.category===category)&&(!difficulty||m.difficulty===difficulty));
}
function filterLibrary(){
  view.libraryFilters={search:$('[name=search]').value,category:$('[name=filterCategory]').value,difficulty:$('[name=filterDifficulty]').value};
  $('#library-results').innerHTML=libraryList(filteredMissions(view.data));
}
function parseImport(text){
  const input=text.trim();
  if(!input)throw Error('This CSV file is empty.');
  const lines=[];
  let row=[],value='',quoted=false,closed=false;
  for(let n=0;n<input.length;n++){
    const ch=input[n];
    if(quoted){
      if(ch!=='"')value+=ch;
      else if(input[n+1]==='"'){value+='"';n++}
      else{quoted=false;closed=true}
    }else if(ch===','||ch==='\n'||ch==='\r'){
      row.push(value.trim());value='';closed=false;
      if(ch!==','){
        if(ch==='\r'&&input[n+1]==='\n')n++;
        if(row.some(Boolean))lines.push(row);
        row=[];
      }
    }else if(ch==='"'&&!closed&&!value.trim()){
      value='';quoted=true;
    }else if(ch!=='"'&&(!closed||/\s/.test(ch))){
      value+=ch;
    }else throw Error('Check the quotes in CSV record '+(lines.length+1)+'.');
  }
  if(quoted)throw Error('Close the quoted field in CSV record '+(lines.length+1)+'.');
  row.push(value.trim());
  if(row.some(Boolean))lines.push(row);
  const headers=lines.shift()?.map(k=>k.toLowerCase().replace(/\s+/g,'_'))||[];
  if(!headers.includes('title')||!headers.includes('objective'))throw Error('Include title and objective in the CSV header row.');
  if(new Set(headers.filter(Boolean)).size!==headers.filter(Boolean).length)throw Error('Use each column name once in the CSV header.');
  if(!lines.length||lines.length>150)throw Error('Include between 1 and 150 mission rows per file.');
  const columns=['reference','title','codename','objective','instructions','difficulty','category','archived'];
  return lines.map((line,index)=>{
    const record=index+2;
    if(line.length>headers.length)throw Error('CSV record '+record+' has extra fields. Put text containing commas in double quotes.');
    const mission=Object.fromEntries(columns.map(key=>[key,line[headers.indexOf(key)]||'']));
    if(!mission.title||!mission.objective)throw Error('Enter a title and objective in CSV record '+record+'.');
    for(const [field,allowed] of [['difficulty',view.data.difficulties],['category',view.data.categories]]){
      if(!mission[field])continue;
      const canonical=allowed.find(value=>value.toLowerCase()===mission[field].toLowerCase());
      if(!canonical)throw Error('Choose a valid '+field+' in CSV record '+record+'. Accepted values: '+allowed.join(', ')+'.');
      mission[field]=canonical;
    }
    mission.archived=/^(1|true)$/i.test(mission.archived);
    return mission;
  });
}
async function readMissionCSV(file){
  if(!file||!/\.csv$/i.test(file.name))throw Error('Choose a CSV file.');
  if(file.size>2*1024*1024)throw Error('Choose a CSV file up to 2 MB.');
  const missions=parseImport(await file.text());
  if(new TextEncoder().encode(JSON.stringify({missions})).length>298000)throw Error('Split these mission records into smaller CSV files.');
  return missions;
}
async function reviewMissionCSV(input){
  const form=input.form;
  const file=input.files[0];
  const status=$('#import-status',form);
  const submitButton=$('[type=submit]',form);
  submitButton.disabled=true;
  showError('');
  status.textContent=file?'Checking file…':'';
  if(!file)return;
  try{
    const missions=await readMissionCSV(file);
    if(input.isConnected&&input.files[0]===file){
      status.textContent=missions.length+' '+(missions.length===1?'mission row':'mission rows')+' ready to import.';
      submitButton.disabled=false;
    }
  }catch(failure){
    if(input.isConnected&&input.files[0]===file){
      status.textContent='';
      showError(failure.message);
    }
  }
}
function exportCSV(missions,filename='dco-mission-library.csv'){
  const columns=['reference','title','codename','objective','instructions','difficulty','category','archived'];
  const cell=value=>{
    let text=String(value??'');
    if(/^[=+@\-\t\r]/.test(text))text="'"+text;
    return '"'+text.replaceAll('"','""')+'"';
  };
  const csv=[columns.join(','),...missions.map(m=>columns.map(k=>cell(m[k])).join(','))].join('\r\n');
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download=filename;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
let working=false;
async function perform(control,callback,acknowledge=false){
  if(working)return;
  working=true;
  if(control)control.disabled=true;
  showError('');
  const formError=control?.form?.querySelector('.verification-error,.form-error');
  if(formError)formError.textContent='';
  playCue();
  try{
    await callback();
    if(acknowledge)playCue('acknowledge');
  }catch(failure){
    playCue('denied');
    if(failure.status===401&&view.data)login('Session closed. Identify again to reconnect.');
    else showError(failure.message,failure.noticeTarget||formError);
  }finally{working=false;if(control?.isConnected)control.disabled=false}
}

async function submitForm(el,pressed){
  const kind=el.dataset.form;
  if(kind.startsWith('tx'))return txFormSubmit(el,pressed);
  const value=formValues(el);
  const d=view.data;
  if(kind==='chooseMissionReport'){
    openMissionReport(value.mission,el.closest('dialog'));
    return;
  }
  if(kind==='identify'){
    if(/^CORE-QA-[A-F0-9]+-[0-5]$/i.test(value.designation)){
      await api('core/identify',{designation:value.designation,code:value.code});
      await switchTerminal('operations');return;
    }
    const identity=await api('identify',{designation:value.designation,code:value.code});
    view.notice='IDENTITY CONFIRMED. WELCOME, '+identity.codename+'.';
    if(terminalWorkspace==='operations'){await switchTerminal('operations',{historyEntry:false});return;}
    // Existing personnel credentials also authorise the operation workspace.
    // Preserve recruitment as the default for personnel without a current operation.
    try{
      const directory=await api('core/operations');
      if(directory.operations.some(x=>!x.practice&&['enrolment','validated','scheduled','active','paused','verification'].includes(x.phase))){
        cv.directory=null;cv.op=null;cv.page='';
        await switchTerminal('operations');return;
      }
    }catch(failure){if(failure.status===401)throw failure;}
    await redraw();
    if(view.data.role==='agent'&&view.data.op&&!preference('seen-'+view.data.profile.id+'-'+view.op)){
      const briefing=$('#recruitment');
      if(briefing)briefing.open=true;
      preference('seen-'+view.data.profile.id+'-'+view.op,'yes');
    }
    return;
  }
  if(kind==='fieldReport'||kind==='followup'){
    const mission=d.missions.find(m=>m.id===value.mission);
    if(!mission)throw Error('This mission is no longer available. Reopen it from My missions.');
    if(kind==='fieldReport'){
      const evidence=await uploadFile(el,'evidence');
      const result=await api('field',{action:'report',op:view.op,id:mission.id,description:value.description,evidence});
      view.notice=result.auto?'Mission accomplished. Your completion is recorded in Standings.':'Report submitted. Mission Control will review it before it counts in Standings.';
      el.closest('dialog')?.close();
    }else{
      await api('field',{action:'followup',op:view.op,id:mission.id,report:value.report,description:value.description});
      view.notice='Reply sent. Your report is back with Mission Control for review.';
    }
    view.selection=mission.id;
    await redraw();
    focusNotice();
    return;
  }
  let result;
  switch(kind){
    case 'saveAgent':
      delete value.photo;
      value.photo=await uploadFile(el,'photo');
      result=await mutate(kind,{...value,id:view.selection},'Personnel record saved.');
      break;
    case 'saveMission':{
      const m=d.library.find(x=>x.id===view.selection);
      const image=(await uploadFile(el,'mission'))||value.image;
      delete value.missionUpload;
      await mutate(kind,{...value,image,id:view.editing==='duplicate'?'':m?.id,archived:view.editing==='duplicate'?false:m?.archived},'Mission file saved.');
      if(view.editing==='duplicate')view.selection='';
      view.editing='';
      break;
    }
    case 'import':{
      const missions=await readMissionCSV(value.missionCSV);
      const {imported,skipped}=await mutate(kind,{missions});
      view.notice=imported+' '+(imported===1?'mission':'missions')+' imported.'+
        (skipped?' '+skipped+' '+(skipped===1?'row skipped because its reference already exists.':'rows skipped because their references already exist.'):'');
      el.closest('dialog')?.close();
      await redraw();
      $('[data-do=openImport]')?.focus({preventScroll:true});
      return;
    }
    case 'manualPlan':{
      const people=d.people.filter(a=>a.participating&&!a.revoked);
      const current=Object.fromEntries(people.map(a=>[a.id,d.assignments.filter(m=>m.agent===a.id).map(m=>m.mission)]));
      const agent= $('[name=assignmentAgent]').value;
      const plan={...(view.plan||current),[agent]:new FormData(el).getAll('mission')};
      const preview=await api('control',{action:'plan',op:view.op,mode:'manual',plan});
      view.plan=preview.plan;render();return;
    }
    case 'autoPlan':{
      const choices=new FormData(el);
      const preview=await api('control',{action:'plan',op:view.op,mode:value.mode,plan:view.plan,global:choices.getAll('global'),categories:choices.getAll('category'),
        exclude:choices.getAll('exclude'),quotas:Object.fromEntries(d.difficulties.map(k=>[k,value[k]]))});
      view.plan=preview.plan;render();return;
    }
    case 'decide': {
      const outcome=pressed?.value==='reject'?value.rejectOutcome:pressed?.value;
      if(!outcome)throw Error('Choose a verification action.');
      if(outcome==='information'&&!value.response.trim()){
        $('details',el).open=true;
        $('[name=response]',el).focus({preventScroll:true});
        throw Object.assign(Error('Enter the information you’re requesting, then select Request info.'),{noticeTarget:$('.verification-error',el)});
      }
      await mutate(kind,{id:value.id,outcome,response:value.response},'Verification decision recorded.');
      break;
    }
    case 'send': {
      const image=(await uploadFile(el,'transmission'))||(value.removeAttachment?'':undefined);
      delete value.transmissionUpload;
      await mutate(kind,{...value,image,id:view.selection},view.selection?'Transmission revised.':'Transmission sent.');
      break;
    }
    case 'settings':
      await mutate(kind,{...value,repeats:value.repeats==='1',auto_verify:!!value.auto_verify,
        starts:satTimestamp(value.starts),ends:satTimestamp(value.ends)});
      break;
    case 'adminCode':
      await mutate(kind,value);
      login('Mission Control access code updated. Identify with your new access code.');
      return;
    default:await mutate(kind,value);
  }
  await redraw();
  if(result?.code)showRecruitment([result]);
}

document.addEventListener('submit',event=>{
  const el=event.target.closest('form[data-form]');
  if(!el)return;
  event.preventDefault();
  perform(event.submitter,()=>submitForm(el,event.submitter),true);
});
document.addEventListener('input',event=>{if(event.target.name==='search'&&view.page==='Mission library')filterLibrary()});
document.addEventListener('change',event=>{
  const el=event.target;
  if(el.name?.startsWith('txFilter-'))txFilters();
  if(el.name==='txUseTemplate'&&el.value)perform(null,()=>txAct('txUseTemplate',el.value,el));
  if(el.form?.dataset.form==='txPlan'){
    if(['method','anchor','audience','format'].includes(el.name))txUpdateFields(el);
    if(el.name==='classification'){
      const c=txView.data.classes.find(item=>item.name===el.value);
      if(c){el.form.elements.sender.value=c.sender;el.form.elements.priority.value=c.priority}
    }
    if(el.name==='txVariable'&&el.value){
      const message=el.form.elements.content;
      message.setRangeText('{{'+el.value+'}}',message.selectionStart,message.selectionEnd,'end');
      el.value='';message.focus();
    }
  }
  if(el.matches('select,input[type=checkbox]'))playCue();
  if(el.name==='missionCSV')reviewMissionCSV(el);
  if(el.name==='filterCategory'||el.name==='filterDifficulty')filterLibrary();
  if(el.name==='assignmentAgent'){view.selection=el.value;render()}
  if(el.name==='missionSort'){view.missionSort=el.value;render();$('[name=missionSort]')?.focus({preventScroll:true})}
  if(el.form?.dataset.form==='saveMission'&&['image','missionUpload','category'].includes(el.name)){
    if(el.name==='image')$('[name=missionUpload]',el.form).value='';
    previewMissionImage(el.form);
  }
  if(el.name==='operation')perform(null,async()=>{
    const keepTransmissions=view.data.role==='admin'&&view.page==='Transmissions';
    view.op=el.value;
    view.incoming='';
    clearPage(keepTransmissions?'Transmissions':view.data.role==='admin'?'Operations':view.page==='Missions'?'Missions':'Briefing');
    if(keepTransmissions)await loadTransmissions();
    await redraw();
    $('[name=operation]')?.focus({preventScroll:true});
  });
  if(el.name==='template'&&presets[el.value]){
    const f=el.closest('form');
    $('[name=subject]',f).value=el.value.toUpperCase();
    $('[name=content]',f).value=presets[el.value];
  }
});

async function act(name,value,control){
  if(name.startsWith('tx'))return txAct(name,value,control);
  switch(name){
    case 'page':
      if(value==='Transmissions'&&view.data.role==='admin')await loadTransmissions();
      clearPage(value);render();$('#main-content h1')?.setAttribute('tabindex','-1');$('#main-content h1')?.focus();
      return;
    case 'disconnect':await api('disconnect',{});login('SECURE SESSION CLOSED.');return;
    case 'select': {
      view.selection=value;view.editing='';view.notice='';render();
      if(view.page==='Mission library'&&matchMedia('(max-width: 680px)').matches)focusPanel('.mission-record');
      else $$('button[data-do=select]').find(button=>button.dataset.value===value)?.focus({preventScroll:true});
      return;
    }
    case 'mission':
      view.selection=value;
      view.notice='';
      render();
      $('.main',terminal).scrollTop=0;
      focusPanel('.mission-detail');
      return;
    case 'missionList':
      view.selection='';view.notice='';render();
      $$('[data-do=mission]').find(item=>item.dataset.value===value)?.focus();
      return;
    case 'chapter':
      view.chapter=Number(value);render();focusPanel('.chapter-reader');return;
    case 'roster':view.roster=value;view.notice='';render();return;
    case 'openPersonnel':clearPage('Personnel');view.selection=value;render();return;
    case 'removeMissionImage': {
      const editor=control.closest('form');
      $('[name=image]',editor).value='';
      $('[name=missionUpload]',editor).value='';
      previewMissionImage(editor);
      return;
    }
    case 'chooseMissionReport':{
      const missions=view.data.missions.filter(m=>m.status==='Active');
      dialog('Report accomplished','<p>Choose the mission you completed.</p>'+
        '<form id="mission-report-picker" data-form="chooseMissionReport">'+select('Mission','mission',[['','Select an active mission'],...missions.map(m=>[m.id,m.codename+' // '+m.title])],'','required autofocus')+'</form>',
        {closeLabel:'Cancel',action:'<button class="primary" type="submit" form="mission-report-picker">Open report</button>'});
      return;
    }
    case 'reportMission':openMissionReport(value);return;
    case 'reportAction':
      dialog('Warning // Cover compromised','<p>Confirming this report permanently closes the selected mission.</p>',
        {closeLabel:'Return to file',action:button('Confirm compromise','confirmCompromise',missionSelection().id,true)});
      return;
    case 'confirmCompromise':
      await api('field',{action:'compromise',op:view.op,id:value});
      control.closest('dialog')?.close();
      view.selection=value;view.notice='Mission marked compromised. This assignment is closed.';
      await redraw();focusNotice();return;
    case 'ackMessage':
      await api('field',{action:'ack',id:value});
      await redraw();focusPanel('.message-reader');return;
    case 'openMessage':
      view.incoming='';
      clearPage('Transmissions');view.selection=value;
      await api('field',{action:'read',id:value});
      await redraw();focusPanel('.message-reader');return;
    case 'newRecord':
      view.selection='';view.editing='';view.notice='';render();
      if(view.page==='Mission library')focusPanel('.mission-record');
      return;
    case 'duplicate':view.editing='duplicate';render();return;
    case 'archiveMission':await mutate(name,{id:value,archived:!view.data.library.find(m=>m.id===value)?.archived});break;
    case 'openImport':
      dialog('Import missions from CSV',
        '<p>Upload a CSV with a header row and up to 150 missions. Each row needs a title and an objective. Existing references are skipped.</p>'+
        form('import','<label><span>Mission CSV file</span><input type="file" name="missionCSV" accept=".csv,text/csv" required autofocus aria-describedby="import-status"></label>'+
          '<p id="import-status" class="muted" role="status"></p>'+actions('<button class="primary" type="submit" disabled>Import missions</button>',button('Download CSV template','importTemplate'))));
      return;
    case 'importTemplate':exportCSV([],'dco-mission-template.csv');return;
    case 'export':exportCSV(view.data.library);return;
    case 'makeDemo':{
      const result=await mutate('recruitDemo',{},'Three temporary agents were recruited and assigned distinct mission lists.');
      await redraw();showRecruitment(result.credentials);return;
    }
    case 'resetCode':{
      if(!confirm('Issue a new access code and end all existing sessions for this agent?'))return;
      const result=await mutate(name,{id:value},'Old access credentials revoked.');
      await redraw();showRecruitment([result]);return;
    }
    case 'revoke':
      if(!confirm('Revoke access and end all existing sessions for this agent?'))return;
      await mutate(name,{id:value},'Personnel access revoked.');break;
    case 'enlist':await mutate(name,{id:value},'Agent enlisted in this operation.');break;
    case 'copyNotice':{
      const area=$('textarea',control.closest('dialog'));
      try{await navigator.clipboard.writeText(area.value);control.textContent='Copied'}catch{area.focus();area.select()}
      return;
    }
    case 'printNotice':window.print();return;
    case 'discardPlan':view.plan=null;render();return;
    case 'blindDraw':
      dialog('Blind mission draw','<p>This will replace the current draft assignments with a private random draw. Command will see counts. Operatives will see their own files when the operation starts.</p>',
        {closeLabel:'Cancel',action:button('Seal the draw','sealDraw','',true)});
      return;
    case 'sealDraw': {
      const result=await mutate('blindDraw',{},'Blind draw sealed. Mission files issued: '+view.data.op.mission_count+' per operative.');
      control.closest('dialog')?.close();
      view.notice='Blind draw sealed. '+result.drawn+' mission files assigned privately.';
      view.plan=null;
      break;
    }
    case 'savePlan':await mutate('assign',{mode:'apply',plan:view.plan},'Mission assignment review committed.');view.plan=null;break;
    case 'transition':
      if(['Terminated','Completed'].includes(value)&&!confirm('Close field submissions and change the operation to '+value+'?'))return;
      await mutate(name,{status:value},'Operation status updated.');break;
    case 'feature':
      await mutate(name,{id:value,featured:!view.data.reports.find(r=>r.id===value)?.featured},'Debrief report selection updated.');break;
    case 'publish':
      if(!view.data.op.published&&!confirm('Publish all assigned objectives and mission outcomes to participating agents?'))return;
      await mutate(name,{publish:!view.data.op.published},view.data.op.published?'Debrief withdrawn.':'Debrief published to all participating operatives.');break;
    case 'previewMessage':{
      const values=formValues(control.closest('form'));
      const recipient=view.data.people.find(a=>a.id===values.agent)?.codename||'All operatives';
      dialog('Transmission preview',detail([['To',recipient],['Classification',values.classification],['Subject',values.subject]])+'<p class="pre">'+e(values.content)+'</p>');
      return;
    }
    default:return;
  }
  await redraw();
}

document.addEventListener('click',event=>{
  const control=event.target.closest('button[data-do]');
  if(control?.dataset.do==='workspace'){perform(control,()=>switchTerminal(control.dataset.value));return;}
  if(control?.dataset.do==='sound'){toggleSound(control);return}
  if(control)perform(control,()=>act(control.dataset.do,control.dataset.value,control));
});
setInterval(()=>{$$('[data-clock]').forEach(el=>{el.textContent=clock()})},1000);
const operativeViewInUse=()=>terminalWorkspace!=='recruitment'||working||document.hidden||
  $('dialog[open]')||document.activeElement?.closest('form')||
  $$('audio,video',terminal).some(media=>!media.paused&&!media.ended)||
  $$('[data-form=followup] textarea',terminal).some(reply=>reply.value!==reply.defaultValue);
function backgroundFocusSelector(element){
  if(!element||!terminal.contains(element))return '';
  if(element.dataset.do){
    return 'button[data-do="'+CSS.escape(element.dataset.do)+'"][data-value="'+CSS.escape(element.dataset.value??'')+'"]';
  }
  if(element.matches('summary')&&element.parentElement.id)return '#'+CSS.escape(element.parentElement.id)+' > summary';
  if(element.id)return '#'+CSS.escape(element.id);
  if(element.matches('select[name]'))return 'select[name="'+CSS.escape(element.name)+'"]';
  return ['.main h1','.mission-detail','.message-reader','.chapter-reader','.main [role=status]'].find(selector=>element.matches(selector))||'';
}
setInterval(async()=>{
  if(!view.data||view.data.role==='admin'||operativeViewInUse())return;
  const previous=view.data;
  try{
    const latest=await api('state'+(view.op?'?op='+encodeURIComponent(view.op):''));
    if(operativeViewInUse()||view.data!==previous||JSON.stringify(previous)===JSON.stringify(latest))return;
    const selector=backgroundFocusSelector(document.activeElement);
    const incoming=latest.messages.find(m=>!m.read_at&&!previous.messages.some(old=>old.id===m.id));
    if(incoming){view.incoming=incoming.id;playCue('acknowledge')}
    view.data=latest;
    render({background:true});
    const focusTarget=selector&&$(selector,terminal);
    if(focusTarget){
      if(focusTarget.matches('h1,[role=status]'))focusTarget.tabIndex=-1;
      focusTarget.focus({preventScroll:true});
    }
  }catch(failure){if(failure.status===401&&view.data===previous)login('Session closed. Identify again to reconnect.')}
},15000);
queueMicrotask(async()=>{
  const boot=new AbortController();
  const startup=bootSequence(boot.signal);
  let message='';
  try{
    if(terminalWorkspace==='operations'){
      if(location.pathname==='/core'&&!coreTestLogin)history.replaceState(null,'',terminalWorkspaceURL('operations')+location.hash);
      if(!coreTestLogin){
        const grant=new URLSearchParams(location.hash.slice(1)).get('practice');
        if(grant)await cvOpenPractice(grant);else await cvRefresh();
      }
    }else await refresh();
    boot.abort();
  }catch(failure){if(failure.status!==401)message=failure.message}
  const animate=await startup;
  if(terminalWorkspace==='operations'&&cv.directory)cvRender();
  else if(view.data)render();
  else login(message,animate);
});

/* Document and object inspection uses the original authorised asset, without a persistent toolbar. */
document.addEventListener('click',event=>{
  const trigger=event.target.closest('[data-inspect-photo]');if(!trigger)return;
  event.preventDefault();const source=trigger.querySelector('img');if(!source)return;
  const box=dialog('Image inspection','<div class="inspect-viewport" tabindex="0" aria-label="Image inspection. Click to magnify, scroll to zoom, drag to pan, Escape to close."><div class="inspect-canvas"><img alt="'+e(source.alt)+'"></div></div><p class="sr-only" data-inspect-status aria-live="polite"></p>');
  box.classList.add('image-inspector','v3-lightbox');
  const viewport=box.querySelector('.inspect-viewport'),canvas=box.querySelector('.inspect-canvas'),img=canvas.querySelector('img'),status=box.querySelector('[data-inspect-status]');
  let scale=1,fit=true,drag=null,moved=false;
  const base=()=>Math.max(.001,Math.min(1,(viewport.clientWidth-48)/img.naturalWidth,(viewport.clientHeight-48)/img.naturalHeight));
  function update(){if(!img.naturalWidth)return;const factor=fit?base():scale;img.style.width=Math.round(img.naturalWidth*factor)+'px';img.style.height=Math.round(img.naturalHeight*factor)+'px';viewport.classList.toggle('can-pan',!fit);status.textContent=Math.round(factor*100)+' percent'}
  function zoom(direction){if(!img.naturalWidth)return;scale=Math.min(4,Math.max(base(),(fit?base():scale)*(direction>0?1.25:.8)));fit=scale<=base();update()}
  img.addEventListener('click',()=>{if(moved){moved=false;return}fit=!fit;if(!fit)scale=Math.max(1,base()*1.5);viewport.scrollTo(0,0);update()});
  viewport.addEventListener('wheel',ev=>{ev.preventDefault();zoom(ev.deltaY<0?1:-1)},{passive:false});
  box.addEventListener('click',ev=>{if(ev.target===box||ev.target===viewport||ev.target===canvas)box.close()});
  box.addEventListener('keydown',ev=>{if(['+','=','-','0'].includes(ev.key)){ev.preventDefault();if(ev.key==='0'){fit=true;update()}else zoom(ev.key==='-'?-1:1)}});
  img.draggable=false;img.addEventListener('load',update);img.addEventListener('error',()=>{status.classList.remove('sr-only');status.textContent='Image unavailable. Close and reopen to retry.'});img.src=source.currentSrc||source.src;
  const observer=new ResizeObserver(()=>{if(fit)update()});observer.observe(viewport);box.addEventListener('close',()=>observer.disconnect(),{once:true});
  viewport.addEventListener('pointerdown',ev=>{if(ev.button!==0||fit)return;moved=false;drag={x:ev.clientX,y:ev.clientY,left:viewport.scrollLeft,top:viewport.scrollTop};});
  viewport.addEventListener('pointermove',ev=>{if(!drag)return;const dx=ev.clientX-drag.x,dy=ev.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>4){moved=true;viewport.setPointerCapture(ev.pointerId);viewport.scrollLeft=drag.left-dx;viewport.scrollTop=drag.top-dy;}});
  const end=()=>{drag=null};viewport.addEventListener('pointerup',end);viewport.addEventListener('pointercancel',end);viewport.addEventListener('lostpointercapture',end);
  if(img.complete)update();
});
