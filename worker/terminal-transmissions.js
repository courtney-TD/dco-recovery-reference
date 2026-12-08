const transmissionTabs=['Timeline','Editor','Issued','Sequences','Library','Delivery health'];
const transmissionClassifications=['Operational briefing','Handler communication','Mission Control directive','Operational advisory','Priority transmission','Intercepted intelligence','Internal correspondence','Personnel communication','Field assessment update','Mission notification','Operational debriefing'];
const transmissionFormats=['Written','Voice','Video','Classified document','Multimedia'];
const transmissionPriorities=['Routine','Priority','Urgent'];
const transmissionAnchors=[['operationStart','Operation start'],['operationEnd','Scheduled conclusion'],['activation','Operative enlistment'],['firstLogin','First login'],['previous','Previous transmission']];
const transmissionTriggers=[...transmissionAnchors.slice(0,4),['completed','Operative completes missions'],['compromised','Operative reports compromised'],['percentCompleted','Operation completion percentage'],['agentsCompleted','Number of operatives with a completion'],['winner','Winner recorded'],['operationConcluded','Operation concluded']];
const transmissionVariables=['codename','identification','operation','handler','starts','ends','completed','remaining','status','winner'];
const transmissionFile=id=>'/api/transmission-media?id='+encodeURIComponent(id);
const transmissionLocal=value=>value?new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Johannesburg',dateStyle:'medium',timeStyle:'short'}).format(serverDate(value))+' SAT':'—';
const transmissionInput=value=>{
  if(!value)return '';
  return new Date(serverDate(value).getTime()+2*3600000).toISOString().slice(0,16);
};
const transmissionUTC=value=>value?new Date(value+':00+02:00').toISOString():'';
const txView={data:null,op:'',tab:'Timeline',selected:'',draft:null};
function txLocalSelect(label,name,value,options){
  return select(label,name,[['','Choose…'],...options],value||'');
}
async function loadTransmissions(){
  if(txView.op!==view.op){
    Object.assign(txView,{op:view.op,tab:'Timeline',selected:'',draft:null,data:null});
  }
  txView.data=await api('transmissions?op='+encodeURIComponent(view.op));
}
const txCall=(action,args={})=>api('transmissions',{...args,action,op:view.op});
function txLines(text){
  const inline=value=>String(value).split(/(https?:\/\/[^\s<>()]+)/g).map((bit,index)=>
    index%2?'<a href="'+escapeHTML(bit)+'" target="_blank" rel="noopener noreferrer">'+e(bit)+'</a>':e(bit)).join('');
  return String(text||'').split(/\n\s*\n/).map(part=>{
    const lines=part.split('\n');
    if(lines.every(line=>/^[-*] /.test(line)))return '<ul>'+lines.map(line=>'<li>'+inline(line.slice(2))+'</li>').join('')+'</ul>';
    if(lines.every(line=>/^\d+\. /.test(line)))return '<ol>'+lines.map(line=>'<li>'+inline(line.replace(/^\d+\. /,''))+'</li>').join('')+'</ol>';
    if(/^#{1,3} /.test(lines[0]))return '<h3>'+inline(lines[0].replace(/^#{1,3} /,''))+'</h3>'+
      (lines.length>1?'<p>'+lines.slice(1).map(inline).join('<br>')+'</p>':'');
    return part?'<p>'+lines.map(inline).join('<br>')+'</p>':'';
  }).join('');
}
function txMessage(m){
  const meta=m.metadata||m.meta||{};
  const recorded=(meta.attachments||[]).some(a=>a?.type.startsWith('audio/'));
  return (recorded?'<div data-audio-transmission>':'<div>')+(recorded?'':'<div class="tx-message-copy">'+txLines(m.content)+'</div>')+(meta.attachments||[]).map(item=>{
    if(!item)return '';
    const src=transmissionFile(item.id),name=e(item.name);
    if(item.type.startsWith('image/'))return '<div class="tx-media">'+photograph(src,item.name,'transmission-photo',item.name)+'</div>';
    if(item.type.startsWith('audio/'))return crtAudio(src,item.name,true);
    if(item.type.startsWith('video/'))return crtVideo(src,item.filename??item.name??'Recorded transmission');
    return '<p class="tx-document"><a href="'+src+'" target="_blank" rel="noopener">Download '+name+'</a> <small>PDF</small></p>';
  }).join('')+(meta.external?crtVideo(meta.external,'Recorded briefing'):'')+(recorded?'<div data-recording-fallback hidden>'+txLines(m.content)+'</div>':'')+'</div>';
}
function txControls(plan){
  if(!plan)return '';
  if(plan.status==='Draft')return button('Delete draft','txDelete',plan.id);
  return ['Scheduled','Awaiting trigger','Paused','Failed'].includes(plan.status)?
    (plan.status==='Paused'?'':button('Pause','txPause',plan.id))+button('Cancel delivery','txCancel',plan.id):'';
}
function txAttachmentRow(media,id=''){
  return '<div class="tx-attachment-row">'+select('Attachment','media',media,id)+button('Remove','txRemoveAttachment')+'</div>';
}
function txConditionRow(index,condition={}){
  return '<div class="tx-condition-row" data-condition-index="'+index+'"><div class="grid-fields">'+
    txLocalSelect('Condition','event'+index,condition.event,transmissionTriggers)+field('Threshold','value'+index,condition.value??1,'type="number" min="1" max="100"')+'</div>'+button('Remove','txRemoveCondition')+'</div>';
}
function txEditor(d,data){
  const t=txView.draft||data.plans.find(p=>p.id===txView.selected)||{},c=t.config||{};
  const recs=d.people.filter(a=>a.participating&&!a.revoked),media=[['','Choose a file'],...data.media.map(a=>[a.id,a.name])];
  const classes=[...new Set([...transmissionClassifications,...data.classes.map(a=>a.name)])];
  const sequences=data.sequences.filter(s=>s.op===d.op.id),sent=['Transmitted','Cancelled','Expired'].includes(t.status);
  const method=c.method||'manual',audience=c.audience||'all',format=t.format||'Written';
  const group=(key,when,html)=>'<div data-tx-group="'+key+'"'+(when?'':' hidden')+'>'+html+'</div>';
  return '<section class="transmission-editor">'+
    '<div class="editor-heading"><h2>'+e(t.id?'Edit transmission':'Create transmission')+'</h2>'+(sent?tag(t.status):'')+'</div>'+
    (data.templates.length?txLocalSelect('Use a saved template','txUseTemplate','',data.templates.map(item=>[item.id,item.title])):'')+
    form('txPlan',hidden('id',t.id||'')+'<fieldset'+(sent?' disabled':'')+'>'+
      '<section class="form-section"><h3>Message</h3>'+field('Subject','subject',t.subject,'required maxlength="150"')+
      area('Message or transcript','content',t.content,'maxlength="12000"')+'<div class="grid-fields">'+field('Sender','sender',t.sender||'Mission Control','maxlength="80"')+select('Format','format',transmissionFormats,format)+'</div>'+
      '<details><summary>Template variables</summary>'+select('Insert a template variable','txVariable',[['','Choose a variable'],...transmissionVariables],'')+'<p class="muted">Use # for headings, blank lines for paragraphs and - for lists.</p></details></section>'+
      '<section class="form-section"><h3>Recipients</h3>'+select('Recipient group','audience',[['all','All operatives'],['selected','Selected operatives'],['minimum','Minimum completions'],['noneComplete','No completions'],['eventAgent','Triggering operative'],['winner','Winning operative'],['command','Mission Control only']],audience)+
      group('selected',audience==='selected','<fieldset><legend>Select operatives</legend><div class="checkbox-grid">'+recs.map(a=>check(a.codename,'recipient',c.people?.includes(a.id),a.id)).join('')+'</div></fieldset>')+
      group('minimum',audience==='minimum',field('Minimum completions','minimum',c.minimum||1,'type="number" min="1" max="24"'))+'</section>'+
      '<section class="form-section"><h3>Delivery</h3>'+cvChoiceList('Delivery method','method',[{id:'manual',label:'Manual'},{id:'fixed',label:'Scheduled time'},{id:'relative',label:'Relative to an event'},{id:'event',label:'Gameplay rule'}],method)+
      group('fixed',method==='fixed',field('Send at (SAT)','at',transmissionInput(c.at),'type="datetime-local"'))+
      group('relative',method==='relative',select('Schedule relative to','anchor',transmissionAnchors,c.anchor||'operationStart'))+
      group('previous',method==='relative'&&c.anchor==='previous',txLocalSelect('Previous transmission','previous',c.previous,data.plans.filter(p=>p.id!==t.id).map(p=>[p.id,p.title])))+
      group('offset',['event','relative'].includes(method),field('Offset in minutes','offset',c.offset||0,'type="number" min="-43200" max="43200"'))+
      group('event',method==='event',select('Condition logic','logic',[['and','All conditions'],['or','Any condition']],c.logic||'and')+
        '<div data-tx-conditions>'+((c.conditions?.length?c.conditions:[{}]).map((x,i)=>txConditionRow(i,x)).join(''))+'</div>'+button('Add condition','txAddCondition'))+
      check('Require an acknowledgement','ack',c.ack)+'</section>'+
      '<details class="form-section"'+(t.media?.length?' open':'')+'><summary>Attachments'+(t.media?.length?' ('+t.media.length+')':'')+'</summary><div data-tx-attachments>'+ (t.media??[]).map(id=>txAttachmentRow(media,id)).join('')+'</div>'+button('Add attachment','txAddAttachment')+
        group('external',['Video','Multimedia'].includes(format),field('External video (optional)','external',c.external,'type="url" placeholder="https://…/briefing.mp4"'))+
        (data.media.length?'':cvNotice('Upload recordings or documents in Media before attaching them.'))+'</details>'+
      '<details class="form-section"><summary>Advanced settings</summary><div class="grid-fields">'+
        field('Internal title (optional)','title',t.title,'maxlength="150"')+field('Reference (optional)','ref',c.ref,'maxlength="45"')+
        select('Classification','classification',classes,t.classification||classes[0])+select('Priority','priority',transmissionPriorities,t.priority||'Routine')+
        group('cadence',method!=='manual',select('Run','cadence',[['operation','Once per operation'],['agent','Once per operative'],['repeat','Every matching occurrence']],c.cadence||'operation'))+
        field('Expires (optional, SAT)','expiry',transmissionInput(c.expiry),'type="datetime-local"')+field('Deliver after (SAT)','windowFrom',c.windowFrom,'type="time"')+field('Deliver before (SAT)','windowTo',c.windowTo,'type="time"')+
        select('Sequence','sequence',[['','None'],...sequences.map(x=>[x.id,x.name])],t.sequence||'')+field('Sequence position','position',t.position||0,'type="number" min="0" max="999"')+'</div>'+
        check('Permit delivery after the operation ends','post',c.post)+area('Internal notes','notes',c.notes,'maxlength="4000"')+'</details></fieldset>'+
      (recs.length?select('Preview as','previewAgent',[['','First available operative'],...recs.map(a=>[a.id,a.codename])],''):'')+
      (sent?cvNotice('This record is locked. Duplicate it to create an editable draft.'):'<div class="form-actions"><button class="primary" type="submit" value="save">Save draft</button>'+button('Preview','txPreview')+
        '<button type="submit" value="send" data-tx-group="send"'+(method==='manual'?'':' hidden')+'>Issue now</button>'+
        '<button type="submit" value="activate" data-tx-group="activate"'+(method==='manual'?' hidden':'')+'>Activate delivery</button>'+button('Cancel','txCancelEdit')+'<button type="submit" value="template">Save as template</button></div>') )+
      '<details class="editor-secondary"><summary>Record actions</summary>'+actions(...(t.id?[button('Duplicate','txDuplicate',t.id),txControls(t)]:[]))+'</details></section>';
}

function txTimeline(d,data){
  const sequences=data.sequences.filter(s=>s.op===d.op.id);
  const planRows=data.plans.map(p=>{
    const meta=p.config;
    const schedule=meta.at?transmissionLocal(meta.at):meta.anchor?transmissionAnchors.find(t=>t[0]===meta.anchor)?.[1]:meta.conditions?.length?
      meta.conditions.map(rule=>transmissionTriggers.find(t=>t[0]===rule.event)?.[1]).join(meta.logic==='and'?' + ':' or '):'Manual';
    const timing=(schedule||'Awaiting reference')+(meta.offset?' · '+Math.abs(meta.offset)+' min '+(meta.offset<0?'before':'after'):'');
    return '<li class="tx-timeline-row" data-status="'+e(p.status)+'" data-sender="'+e(p.sender)+'" data-format="'+e(p.format)+'" data-classification="'+e(p.classification)+'" data-audience="'+e(meta.audience)+'">'+
      '<div><span class="tx-status">'+e(p.status)+'</span><strong>'+e(p.title)+'</strong><small>'+e(p.sender+' · '+p.format+' · '+p.classification)+'</small></div>'+
      '<div><small>'+e(timing)+'</small>'+ (p.error?'<small class="tx-failure">'+e(p.error)+'</small>':'')+
      (p.sequence?'<small>'+e(sequences.find(s=>s.id===p.sequence)?.name)+'</small>':'')+'</div>'+button('Open','txOpen',p.id)+'</li>';
  });
  const filters=[['Status','status',[...new Set(data.plans.map(p=>p.status))]],['Sender','sender',[...new Set(data.plans.map(p=>p.sender))]],
    ['Format','format',transmissionFormats],['Classification','classification',[...new Set(data.plans.map(p=>p.classification))]],['Recipient group','audience',
    [['all','All operatives'],['selected','Selected operatives'],['minimum','Minimum completions'],['noneComplete','No completions'],['eventAgent','Triggering operative'],['winner','Winner'],['command','Mission Control']]]];
  return '<div class="tx-summary">'+detail([['Operation',d.op.name],['Scheduled start',transmissionLocal(d.op.starts)],['Scheduled conclusion',transmissionLocal(d.op.ends)]])+'</div>'+
    '<div class="toolbar tx-filters">'+filters.map(([label,key,opts])=>select(label,'txFilter-'+key,[['','All'],...opts],'')).join('')+'</div>'+
    (planRows.length?'<ol class="tx-timeline">'+planRows.join('')+'</ol><p class="muted" id="tx-no-filter-results" hidden>No transmissions match the filters.</p>':empty('Create a transmission to begin planning this operation.'))+
    (data.milestones.length?'<details class="panel"><summary>Operational milestones</summary>'+
      table(['Event','South Africa time'],data.milestones.map(m=>[e(m.action),e(transmissionLocal(m.created))]))+'</details>':'');
}

function txIssued(d,data){
  const sent=d.messages.filter(m=>!m.transmission);
  return '<section class="record-panel">'+recordHeading('Transmission delivery log')+'<div class="record-body">'+
    (data.deliveries.length?table(['Transmission','Recipient','Issued (SAT)','Read','Acknowledged'],data.deliveries.map(m=>[
      e(data.plans.find(p=>p.id===m.transmission)?.title||m.transmission),e(m.codename||'Mission Control'),e(transmissionLocal(m.created)),e(m.read_at?transmissionLocal(m.read_at):'—'),
      e(m.acknowledged?transmissionLocal(m.acknowledged):'—')])):empty('No managed transmissions have been issued.'))+'</div></section>'+
    '<section class="record-panel">'+recordHeading('Earlier and system transmissions',button('Open legacy editor','txTab','Legacy'))+'<div class="record-body">'+
    (sent.length?table(['Subject','Classification','Issued'],sent.map(m=>[e(m.subject),e(m.classification),e(transmissionLocal(m.created))])):empty('No earlier transmissions.'))+'</div></section>';
}

function txLibrary(data){
  return '<div class="stack">'+panel('<h2>Media archive</h2>'+form('txUpload',fileInput('Media file (up to 24 MB)','asset').replace('accept="image/jpeg,image/png,image/webp"','accept="image/jpeg,image/png,image/webp,application/pdf,audio/mpeg,audio/wav,audio/ogg,audio/mp4,video/mp4,video/webm"')+
    '<p class="muted">Images, PDF, MP3, WAV, Ogg, M4A, MP4 and WebM.</p>'+submit('Upload media'))+
    (data.media.length?table(['File','Type','Size'],data.media.map(m=>['<a href="'+transmissionFile(m.id)+'" target="_blank" rel="noopener">'+e(m.name)+'</a>',e(m.type),e((m.bytes/1048576).toFixed(2)+' MB')])):'') )+
    panel('<h2>Classifications</h2>'+form('txClassification','<div class="grid-fields">'+field('Name','name','','required maxlength="90"')+
      field('Default sender','sender','Mission Control','maxlength="80"')+select('Default priority','priority',transmissionPriorities,'Routine')+'</div>'+submit('Save classification'))+
      (data.classes.length?table(['Custom classification','Sender','Priority'],data.classes.map(c=>[e(c.name),e(c.sender),e(c.priority)])):'') )+
    panel('<h2>Saved templates</h2>'+(data.templates.length?'<ul>'+data.templates.map(t=>'<li>'+e(t.title)+' '+button('Use template','txUseTemplate',t.id)+'</li>').join('')+'</ul>':empty('Save a draft as a template from the editor.')))+'</div>';
}

function txSequences(d,data){
  const scoped=data.sequences.filter(s=>s.op===d.op.id);
  const other=data.sequences.filter(s=>s.op!==d.op.id);
  return '<div class="stack">'+panel('<h2>New sequence</h2>'+form('txSequence',field('Name','name','','required maxlength="120"')+submit('Create sequence')))+
    scoped.map(s=>panel('<h2>'+e(s.name)+'</h2><p class="muted">'+(s.paused?'Paused':'Active')+'</p>'+
      '<ol>'+data.plans.filter(p=>p.sequence===s.id).map(p=>'<li>'+e(p.title)+' <small>'+e(p.status)+'</small> '+button('Edit','txOpen',p.id)+'</li>').join('')+'</ol>'+
      actions(button(s.paused?'Resume sequence':'Pause sequence','txSequencePause',s.id),button('Duplicate sequence','txSequenceCopy',s.id)))).join('')+
    (other.length?panel('<h2>Reuse a sequence</h2><ul>'+other.map(s=>'<li>'+e(s.name)+' '+button('Copy to this operation','txSequenceCopy',s.id)+'</li>').join('')+'</ul>'):'')+'</div>';
}
function txHealth(_,data){
  const {runs,sources,checks}=data.scheduler;
  const label=source=>sources.find(item=>item.source===source)?.label||source;
  return '<section class="record-panel">'+recordHeading('Scheduler status',button('Refresh','txRefreshHealth'))+
    '<div class="record-body"><div class="tx-health-sources">'+sources.map(source=>
      '<section><h3>'+e(source.label)+'</h3>'+detail([
        ['Status',source.status],['Last successful run',transmissionLocal(source.lastSuccess)],
        ['Next expected run',source.period?transmissionLocal(source.next):'No interval configured']
      ])+'</section>').join('')+'</div><p class="muted">Site activity also checks for due transmissions.</p></div></section>'+
    '<section class="record-panel">'+recordHeading('Recent executions')+'<div class="record-body">'+(runs.length?
      '<ul class="tx-health-log">'+runs.map(run=>'<li><strong>'+e(label(run.source))+'</strong><time datetime="'+e(run.started)+'">'+e(transmissionLocal(run.started))+
        '</time><span>'+e(run.status)+'</span><span>'+e(run.issued)+' issued · '+e(run.failures)+' failed</span></li>').join('')+'</ul>':
      '<p class="muted">No scheduler executions recorded.</p>')+'</div></section>'+
    (checks.length?'<section class="record-panel">'+recordHeading('Isolated delivery checks')+'<div class="record-body"><ul class="tx-health-log">'+
      checks.map(check=>'<li><strong>'+e(label(check.source))+'</strong><span>Due '+e(transmissionLocal(check.due))+'</span><span>'+
        (check.delivered?'Delivered '+e(transmissionLocal(check.delivered)):'Awaiting delivery')+'</span></li>').join('')+'</ul></div></section>':'');
}
function controlTransmissions(d){
  if(txView.tab==='Legacy')return actions(button('Return to transmission control','txTab','Issued'))+legacyTransmissions(d);
  const data=txView.data;
  if(!data||txView.op!==d.op.id)return screenHeading('Transmissions','MISSION CONTROL')+empty('Loading transmissions…');
  const body={Timeline:txTimeline,Editor:txEditor,Issued:txIssued,Sequences:txSequences,Library:(_,data)=>txLibrary(data),'Delivery health':txHealth}[txView.tab];
  return screenHeading('Transmissions','MISSION CONTROL',operationSwitcher(d))+
    '<div class="actions tx-tabs">'+transmissionTabs.map(tab=>'<button type="button" data-do="txTab" data-value="'+tab+'" aria-pressed="'+(txView.tab===tab)+'">'+tab+'</button>').join('')+
    button('New transmission','txNew','',true)+'</div>'+body(d,data);
}
function txFormData(el){
  const form=new FormData(el),v=Object.fromEntries(form);
  const conditions=Array.from({length:5},(_,i)=>({event:v['event'+i],value:v['value'+i]})).filter(c=>c.event);
  return {...v,media:form.getAll('media').filter(Boolean),config:{method:v.method,audience:v.audience,
    people:form.getAll('recipient'),minimum:v.minimum,external:v.external,notes:v.notes,offset:v.offset,cadence:v.cadence,
    conditions,logic:v.logic,anchor:v.anchor,previous:v.previous,windowFrom:v.windowFrom,windowTo:v.windowTo,
    at:transmissionUTC(v.at),expiry:transmissionUTC(v.expiry),post:Boolean(v.post),ack:Boolean(v.ack)}};
}
function txUpdateFields(el){
  const f=el.form;
  const method=f.elements.method.value,audience=f.elements.audience.value;
  const groups={selected:audience==='selected',minimum:audience==='minimum',external:['Video','Multimedia'].includes(f.elements.format.value),fixed:method==='fixed',
    relative:method==='relative',previous:method==='relative'&&f.elements.anchor.value==='previous',offset:['event','relative'].includes(method),cadence:method!=='manual',
    event:method==='event',send:method==='manual',activate:method!=='manual'};
  $$('[data-tx-group]',f).forEach(node=>{node.hidden=!groups[node.dataset.txGroup]});
}
function txFilters(){
  const filters=$$('.tx-filters select').filter(el=>el.value).map(el=>[el.name.slice(9),el.value]);
  const entries=$$('.tx-timeline-row');
  for(const row of entries)row.hidden=!filters.every(([key,value])=>row.dataset[key]===value);
  const empty=$('#tx-no-filter-results');
  if(empty)empty.hidden=entries.some(row=>!row.hidden);
}
async function txFormSubmit(el,pressed){
  const value=formValues(el);
  if(el.dataset.form==='txPlan'){
    const action=pressed?.value||'save';
    if(action==='send'&&!confirm('Issue this transmission to the selected audience now?'))return;
    const result=await txCall(action,txFormData(el));
    view.notice=action==='send'?(result.failures?'Delivery failed. Open the transmission for details.':result.issued?'Transmission issued.':'No eligible recipients yet. The transmission remains queued.'):
      action==='template'?'Template saved.':action==='activate'?'Delivery activated.':'Draft saved.';
    if(result.id)txView.selected=result.id;
  }else if(el.dataset.form==='txUpload'){
    const file=value.asset;
    if(!file?.size)throw Error('Choose a media file.');
    if(file.size>24*1024*1024)throw Error('Choose a file of 24 MB or less.');
    await api('transmission-media?title='+encodeURIComponent(file.name),file,true);
    view.notice='Media added to the archive.';
  }else{
    const action=el.dataset.form==='txSequence'?'sequence':'classification';
    await txCall(action,value);
    view.notice=action==='sequence'?'Sequence created.':'Classification saved.';
  }
  terminalClearForm(el);
  txView.draft=null;
  await loadTransmissions();
  await redraw();
}
async function txAct(name,value,control){
  view.notice='';
  if(['txAddAttachment','txRemoveAttachment','txAddCondition','txRemoveCondition'].includes(name)){
    const f=control.closest('form');
    if(name==='txRemoveAttachment'){control.closest('.tx-attachment-row').remove();return}
    if(name==='txRemoveCondition'){control.closest('.tx-condition-row').remove();return}
    if(name==='txAddAttachment'){
      const list=f.querySelector('[data-tx-attachments]');if(list.children.length>=12){showError('A transmission can have up to 12 attachments.');return}
      list.insertAdjacentHTML('beforeend',txAttachmentRow([['','Choose a file'],...txView.data.media.map(a=>[a.id,a.name])]));list.lastElementChild.querySelector('select').focus();return;
    }
    const list=f.querySelector('[data-tx-conditions]'),used=[...list.children].map(x=>Number(x.dataset.conditionIndex));
    const index=[0,1,2,3,4].find(i=>!used.includes(i));if(index===undefined){showError('A gameplay rule can have up to five conditions.');return}
    list.insertAdjacentHTML('beforeend',txConditionRow(index));list.lastElementChild.querySelector('select').focus();return;
  }
  if(name==='txCancelEdit'){for(const f of terminal.querySelectorAll('form'))terminalClearForm(f);txView.draft=null;txView.selected='';txView.tab='Timeline';render();return}
  if(name==='txRefreshHealth'||(name==='txTab'&&value==='Delivery health'))await loadTransmissions();
  if(name==='txRefreshHealth')return redraw();
  if(name==='txTab'){
    txView.tab=value;
    if(value==='Legacy')view.selection='';
  }else if(name==='txNew'||name==='txOpen'){
    txView.tab='Editor';txView.draft=null;txView.selected=value;
  }else if(name==='txUseTemplate'){
    const source=txView.data.templates.find(t=>t.id===value);
    txView.draft={...source.draft,id:'',status:'Draft',sequence:'',config:{...source.draft.config,people:[],previous:'',method:'manual',at:null,expiry:null}};
    if(txView.draft.config.audience==='selected')txView.draft.config.audience='all';
    txView.selected='';txView.tab='Editor';
  }else if(name==='txPreview'){
    const result=await txCall('preview',txFormData(control.form));
    const m=result.message;
    dialog('Operative preview','<h3>'+e(m.subject)+'</h3>'+detail([['From',m.metadata.sender],['Classification',m.classification],['Priority',m.metadata.priority]])+txMessage(m)+
      (m.metadata.ack?'<p class="muted">Acknowledgement required.</p>':''));
    return;
  }else{
    const actions={txDuplicate:'duplicate',txDelete:'delete',txPause:'pause',txCancel:'cancel',txSequencePause:'sequencePause',txSequenceCopy:'sequenceCopy'};
    const action=actions[name];
    if(!action)return;
    if(['delete','cancel'].includes(action)&&!confirm(action==='delete'?'Delete this draft?':'Cancel this pending delivery?'))return;
    const result=await txCall(action,{id:value,paused:!txView.data.sequences.find(s=>s.id===value)?.paused});
    if(action==='duplicate'){txView.selected=result.id;txView.tab='Editor'}
    if(action==='delete'){txView.selected='';txView.tab='Timeline'}
    await loadTransmissions();
  }
  render();
}
