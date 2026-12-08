const cvMediaURL=id=>'/api/core/media?op='+encodeURIComponent(cv.op)+'&id='+encodeURIComponent(id);
function cvCoreMedia(items,compact=false){
  return (items??[]).map(item=>{
    const src=cvMediaURL(item.id),name=e(item.filename??item.name??'Classified attachment');
    if(item.type.startsWith('audio/'))return crtAudio(src,item.filename??item.name??'Recorded transmission',compact);
    if(item.type.startsWith('video/'))return crtVideo(src,item.filename??item.name??'Recorded transmission');
    return '<div class="tx-media">'+photograph(src,item.filename??item.name??'Classified attachment','transmission-photo',item.filename??item.name??'Classified attachment')+'</div>';
  }).join('');
}
function cvCoreNote(n){
  const recorded=n.attachments?.some(a=>a.type.startsWith('audio/'));
  const written=txLines(n.body)+(n.enrichment&&n.enrichment.body!==n.body?txLines(n.enrichment.body):'');
  const ref=n.resultReference??n.reference;
  const intel=cv.data?.intel?.find(x=>x.reference===ref&&x.at===n.at)??cv.data?.intel?.find(x=>x.reference===ref);
  const target=['CORE-44','CORE-45'].includes(ref)?{page:'Past operations',focus:'',label:'View debrief'}:['CORE-27','CORE-29','CORE-33'].includes(ref)?{page:'Archive',focus:intel?'intel:'+intel.id:'',label:'Open intelligence'}:n.action?{...n.action,label:({'CORE-01':'Join operation','CORE-02':'Set protocol preferences','CORE-03':'View issued protocols','CORE-04':'View assignments','CORE-34':'Open Special Operation','CORE-35':'View allocation','CORE-36':'View allocation','CORE-37':'View allocation','CORE-38':'View issued protocols','CORE-42':'Open final verification'})[ref]??(n.action.page==='Missions'?'View assignments':n.action.page==='Protocols'?'View protocols':'Open operation record')}:null;
  return cvDetails(e(n.subject+(n.read?'':' · Unread')),
    '<p class="muted">'+e(cvDate(n.at))+'</p>'+
    (recorded?'<div data-audio-transmission>'+cvCoreMedia(n.attachments,true)+'<div data-recording-fallback hidden>'+written+'</div></div>':written+cvCoreMedia(n.attachments,true))+
    (target&&target.page!=='Transmissions'?cvActions(cvButton(target.label,'context',JSON.stringify(target))):'')+
    ((cv.data?.classifiedArchive?.records??[]).filter(r=>r.transmission&&(r.transmission===n.reference||r.transmission===n.resultReference)).map(r=>cvActions(cvLink('Open '+r.title,'Archive','record:'+r.id))).join(''))+
    (n.ackRequired&&!n.acknowledged?cvForm('ack',cvActions(submit('Acknowledge')),n.id):'')+
    (n.acknowledged?cvNotice('Acknowledged'):'') ,n.id);
}

function cvTransmissionControl(s){
  const t=s.transmissions,eligible=s.roster.filter(p=>p.state==='enrolled');
  const draft=cv.correspondenceDraft??{};
  const assets=[...new Map([...(s.uploads??[]).filter(a=>!a.removed_at),...Object.values(t.media).map(m=>({...m,status:'ready'}))].map(a=>[a.id,a])).values()];
  const tab=cv.transmissionTab??'Register';
  const parts={
sequence:()=>'<div class="admin-settings">'+cvSettingRow('Automatic delivery',t.enabled?'Enabled for this isolated operation.':'Disabled',
      cvSetupTask(t.enabled?'Disable delivery':'Enable delivery','sequence-delivery',cvNotice('This changes delivery for this operation only.')+cvForm('sequence',cvValue('enabled',t.enabled?'0':'1')+cvActions(submit(t.enabled?'Disable delivery':'Enable delivery')))))+
      (['draft','enrolment','validated'].includes(s.phase)?cvSettingRow('Closing revelation',t.revealEmbedded?'Included in closing media':'Separate revelation',cvSetupTask('Edit revelation','sequence-revelation',cvForm('revealEmbedded',check('Closing media already contains the revelation','enabled',t.revealEmbedded)+cvActions(submit('Save setting'))))):'')+'</div>'+
      '<section class="admin-collection"><h2>Delivery schedule</h2>'+table(['Reference','Trigger','Working time','Next planned time','State'],t.timeline.map(x=>[e(x.id),e(t.library.find(item=>item.id===x.id)?.binding??'Operation milestone'),e(x.percent+'%'),e(cvDate(x.due)),e(x.status)]))+'</section>',
media:()=>cvMediaRegister(s,t),
preview:()=>cvMessage('Preview as recipient',cvForm('previewCorrespondence',select('Preview recipient','recipient',eligible.map(p=>[p.id,p.codename]),eligible[0]?.id)+cvActions(submit('Preview recipient inbox')))+
      (cv.recipientPreview?cvDetails(e('Preview · '+cv.recipientPreview.recipient),cv.recipientPreview.notices.map(n=>'<h3>'+e(n.subject)+'</h3>'+txLines(n.body)+cvCoreMedia(n.attachments)).join('')||cvNotice('No delivered correspondence.')):'')),
delivery:()=>cvMessage('Delivery overview','<div class="v3-admin-summary"><div><strong>'+t.deliveries.filter(n=>n.reference).length+'</strong><small>Delivered</small></div><div><strong>'+t.decisions.filter(d=>['failed','retry','pending'].includes(d.status)).length+'</strong><small>Needs attention</small></div><div><strong>'+t.deliveries.filter(n=>n.acknowledged).length+'</strong><small>Acknowledged</small></div></div>'+
      table(['Reference','Recipient','Delivered','Read','Acknowledged'],t.deliveries.filter(n=>n.reference).map(n=>
      [e(n.reference),e(n.recipient),e(cvDate(n.at)),e(cvDate(n.read)),e(cvDate(n.acknowledged))]))+
      cvDetails('Skipped, cancelled and delivery decisions',t.decisions.map(d=>'<p>'+e(d.reference+' · '+d.recipient+' · '+d.status+' · '+d.reason)+'</p>').join(''))+
      cvForm('retryDelivery',cvActions(submit('Retry eligible delivery')))),
audit:()=>cvMessage('Delivery audit log',t.audit.map(a=>'<p>'+e(cvDate(a.at,true)+' · '+a.action+' · '+a.actor)+'</p>').join('')||cvNotice('No manual configuration changes.'))
  };
  return terminalPage(tab==='Compose'?(draft.id?'Edit transmission':'Create transmission'):'Transmissions',s.name,
    tab==='Compose'?cvButton('Cancel','clearCorrespondence'):tab==='Register'?cvButton('Create transmission','transmissionTab','Compose',true):'')+
    (tab==='Compose'?cvCoreCompose(s,draft,assets,eligible):
      terminalTabs(['Register','Sequences','Media','Delivery log'],tab,'transmissionTab')+
      (tab==='Media'?parts.media():tab==='Sequences'?parts.sequence():tab==='Delivery log'?parts.delivery()+cvDetails('Delivery audit',parts.audit()):
        cvCoreRegister(s)+cvDetails('Recipient preview',parts.preview())));
}
function cvMediaRegister(s,t){
  const upload=cvSetupTask('Upload media','upload-media',
    '<form class="core-form" data-core-form="uploadCoreMedia"><div class="core-error error-box" role="alert"></div>'+cvUploadReference(t.library)+
    '<label>File<input name="mediaFile" type="file" accept=".mp4" required></label><p class="muted" data-media-help>Choose 001 — Recruitment briefing.mp4.</p>'+cvActions(submit('Upload file'))+'<p data-upload-progress role="status"></p></form>',true);
  const listed=t.library.filter(x=>x.mediaFilename||x.documentHold).map(x=>{
    const associated=t.media[x.id],uploaded=(s.uploads??[]).some(a=>!a.removed_at&&a.reference===x.id);
    return {id:'library:'+x.id,reference:x.id,title:x.title,status:associated?'Associated':uploaded?'Awaiting association':x.documentHold?'Optional image':'Missing recording',action:associated||uploaded?'Inspect':x.documentHold?'Add image':'Upload'};
  });
  const loose=(s.uploads??[]).filter(a=>!a.removed_at&&t.media[a.reference]?.id!==a.id).map(a=>({id:'upload:'+a.id,reference:a.reference,title:a.filename,status:a.status==='ready'?'Verified · unassociated':a.status,action:'Inspect'}));
  const rows=[...listed,...loose];
  return '<section class="admin-collection"><div class="admin-collection-heading"><h2>Media library</h2>'+upload+'</div>'+
    '<p class="muted">'+listed.filter(x=>x.status==='Associated').length+' associated · '+listed.filter(x=>x.status==='Missing recording').length+' recordings missing · '+loose.length+' uploads awaiting association or verification</p>'+
    field('Find media','mediaSearch','','type="search" data-collection-search="core-media-list"')+
    '<div class="v3-register-scroll"><table class="v3-register"><thead><tr><th>Reference</th><th>Recording or document</th><th>Status</th><th>Action</th></tr></thead><tbody id="core-media-list">'+rows.map(x=>
      '<tr data-collection-item data-search="'+e([x.reference,x.title,x.status].join(' '))+'"><td>'+e(x.reference)+'</td><td>'+e(x.title)+'</td><td>'+e(x.status)+'</td><td>'+cvButton(x.action,x.action==='Inspect'?'mediaInspect':'uploadMediaFor',x.action==='Inspect'?x.id:x.reference)+'</td></tr>').join('')+
      '<tr data-filter-empty'+(rows.length?' hidden':'')+'><td colspan="4">No media matches your search.</td></tr></tbody></table></div>'+
    ((s.uploads??[]).some(a=>a.removed_at)?cvDetails('Removed uploads',(s.uploads??[]).filter(a=>a.removed_at).map(a=>'<p>'+e(a.reference+' · '+a.filename)+'</p>'+cvActions(cvButton('Restore upload','restoreUpload',a.id))).join('')):'')+'</section>';
}
function cvMediaInspect(s,value){
  const [kind,id]=value.split(':');
  if(kind==='library'){
    const entry=s.transmissions.library.find(x=>x.id===id);if(!entry)return;
    const media=s.transmissions.media[id],uploads=(s.uploads??[]).filter(a=>!a.removed_at&&a.reference===id);
    dialog(entry.id+' · '+entry.title,media?cvCoreMedia([media])+cvDetails('File details','<p>'+e(media.sha256??'Checksum unavailable')+'</p>'):
      cvNotice(uploads.length?'A file is uploaded and awaiting association. Inspect it in the media register.':entry.documentHold?'The written document is available without an image.':'The required recording has not been uploaded.')+
      cvActions(cvButton('Upload file','uploadMediaFor',entry.id)));return;
  }
  const a=(s.uploads??[]).find(x=>x.id===id&&!x.removed_at);if(!a)return;
  const document=['005B','020B','009B'].includes(a.reference);
  const wrongType=document&&!a.type.startsWith('image/');
  const body='<p class="muted">'+e(a.reference+' · '+a.status)+'</p>'+
    (a.status==='ready'?cvCoreMedia([a])+(!wrongType?cvForm('associateMedia',cvValue('media',a.id)+(document?check('I verified the complete text and official insignia against the approved source','approved',false):'')+cvActions(submit('Associate verified media'))):cvNotice('This is a recording under a document reference. Select its recording reference.')):'')+
    (['uploading','verifying'].includes(a.status)?cvActions(cvButton('Retry completion','completeUpload',a.id)):'')+
    cvActions(cvButton('Remove upload','removeUpload',a.id))+
    cvDetails('File details','<p>'+e(a.bytes+' bytes · '+(a.sha256??'Checksum verification pending'))+'</p>');
  dialog(a.filename,body,{closeLabel:'Close'});
}
function cvCoreCompose(s,draft,assets,eligible){
  const method=draft.trigger?'event':draft.at?'scheduled':'manual';
  return cvForm('saveCorrespondence',
    '<section class="form-section">'+field('Subject','title',draft.title??'','required maxlength="150"')+area('Message','body',draft.body??'','required maxlength="12000"')+'</section>'+
    '<fieldset class="form-section"><legend>Recipients</legend><div class="checkbox-grid">'+eligible.map(p=>check(p.codename,'recipient',(draft.people??eligible.map(p=>p.id)).includes(p.id),p.id)).join('')+(eligible.length?'':cvNotice('Enrol an operative before sending.'))+'</div></fieldset>'+
    '<section class="form-section"><h2>Delivery</h2>'+cvChoiceList('Delivery method','deliveryMethod',[{id:'manual',label:'Manual'},{id:'scheduled',label:'Scheduled time'},{id:'event',label:'Operation event'}],method)+
      '<div data-delivery-group="scheduled"'+(method==='scheduled'?'':' hidden')+'>'+field('Send at (SAT)','at',draft.at?cvInput(draft.at):'','type="datetime-local" step="1"'+(method==='scheduled'?'':' disabled'))+'</div>'+
      '<div data-delivery-group="event"'+(method==='event'?'':' hidden')+'>'+select('Operation event','trigger',[['operation.started','Operation activated'],['operation.verification','Final verification entered'],['operation.completed','Verified result locked'],['resupply.closed','Resupply resolved']],draft.trigger??'operation.started',method==='event'?'':'disabled')+'</div>'+
      check('Require acknowledgement','ack',draft.ack)+'</section>'+
    cvDetails('Attachments'+(draft.attachments?.length?' ('+draft.attachments.length+')':''),assets.filter(a=>a.status==='ready'&&(!['005B','020B','009B'].includes(a.reference)||s.transmissions.media[a.reference]?.id===a.id)).map(a=>check(a.reference+' · '+a.filename,'attachment',draft.attachments?.some(x=>x.id===a.id),a.id)).join('')||cvNotice('Associate a verified file in Media to attach it.'))+
    cvDetails('Advanced delivery',check('Permit after the operation concludes','post',draft.post))+
    cvActions(submit('Save draft'),cvButton('Preview','previewDraft'),cvButton('Cancel','clearCorrespondence')),draft.id??'');
}

async function cvUploadCoreMedia(form){
  const file=form.elements.mediaFile.files[0];if(!file)throw Error('Choose a production file.');
  const progress=form.querySelector('[data-upload-progress]');
  const base='core/media?op='+encodeURIComponent(cv.op);
  const result=await api(base+'&action=begin',{reference:form.elements.reference.value,filename:file.name,bytes:file.size});
  try{
    for(let offset=0,part=1;offset<file.size;offset+=result.chunkSize,part++){
      if(result.parts?.includes(part))continue;
      progress.textContent='Uploading '+Math.round(100*offset/file.size)+'%';
      let response;
      for(let attempt=0;attempt<3;attempt++){
        response=await fetch('/api/'+base+'&id='+result.id+'&part='+part,{method:'PUT',headers:{'Content-Type':'application/octet-stream'},body:file.slice(offset,offset+result.chunkSize)});
        if(response.ok)break;
        if(response.status<500)throw Error((await response.json()).error);
      }
      if(!response.ok)throw Error('Upload interrupted. Select the same file to retry.');
    }
    progress.textContent='Verifying stored checksum…';
    await api(base+'&action=complete&id='+result.id,{});
  }catch(error){progress.textContent='Upload incomplete. The media library retains its status.';throw error}
  terminalClearForm(form);form.reset();progress.textContent='';
  form.closest('dialog')?.close();
  cv.notice='File verified. Review and associate it below.';await cvRefresh(false);cvRender({focus:true});
}

function cvCoreRegister(s){
  const t=s.transmissions;
  const rows=[
    ...t.templates.map(x=>({id:'template:'+x.id,reference:x.reference??'—',title:x.title,status:x.status,delivery:x.trigger?'Operation event':x.at?'Scheduled · '+cvDate(x.at):'Manual'})),
    ...t.library.map(x=>({id:'release:'+x.id,reference:x.id,title:x.title,status:'release',delivery:x.binding??x.disposition??'Operation release'}))
  ];
  return '<div class="collection-tools">'+field('Find a transmission','transmissionSearch','','type="search" data-collection-search="core-transmission-register"')+
    select('Show','transmissionKind',[['','All correspondence'],['draft','Drafts'],['scheduled','Scheduled'],['delivered','Delivered'],['cancelled','Cancelled'],['release','Release library']],'','data-collection-select="core-transmission-register"')+'</div>'+
    '<div class="v3-register-scroll"><table class="v3-register"><thead><tr><th>Reference</th><th>Subject</th><th>Delivery</th><th>Status</th><th>Action</th></tr></thead><tbody id="core-transmission-register">'+rows.map(x=>
      '<tr data-collection-item data-filter="'+e(x.status)+'" data-search="'+e([x.reference,x.title,x.status,x.delivery].join(' '))+'"><td>'+e(x.reference)+'</td><td>'+e(x.title)+'</td><td>'+e(x.delivery)+'</td><td>'+e(x.status)+'</td><td>'+cvButton('Inspect','transmissionInspect',x.id)+'</td></tr>').join('')+
      '<tr data-filter-empty'+(rows.length?' hidden':'')+'><td colspan="5">No transmissions match these filters.</td></tr></tbody></table></div>';
}
function cvTransmissionInspect(s,id){
  const [kind,reference]=id.split(':');
  if(kind==='template'){
    const x=s.transmissions.templates.find(t=>t.id===reference);if(!x)return;
    const body='<p class="muted">'+e(x.status+' · '+(x.trigger?'Operation event':x.at?'Scheduled · '+cvDate(x.at):'Manual'))+'</p>'+txLines(x.body)+
      cvNotice('Recipients: '+x.people.map(person=>s.roster.find(p=>p.id===person)?.codename??'Unavailable').join(', '))+
      cvActions(...(x.status==='draft'?[cvButton('Edit draft','editCorrespondence',x.id)]:[]),cvButton('Duplicate','duplicateCorrespondence',x.id))+
      (x.status==='draft'?cvForm('sendCorrespondence',field('Type ISSUE to send once','confirm','','required pattern="ISSUE"')+cvActions(submit('Issue correspondence')),x.id)+
        (x.at||x.trigger?cvForm('scheduleCorrespondence',cvActions(submit('Schedule correspondence')),x.id):''):'')+
      (['draft','scheduled'].includes(x.status)?cvDetails('Cancel delivery',cvForm('cancelCorrespondence',field('Cancellation reason','reason','','required maxlength="400"')+cvActions(submit('Cancel correspondence')),x.id)):'')+
      (x.reason?cvNotice(x.reason):'');
    dialog(x.title,body,{closeLabel:'Close'});return;
  }
  const x=s.transmissions.library.find(t=>t.id===reference);if(!x)return;
  dialog(x.id+' · '+x.title,txLines(x.body)+cvNotice((x.disposition??'')+' · '+(x.binding??'')));
}

function cvUploadReference(library){
  const options=(items,kind)=>items.map(x=>'<option value="'+e(x.id)+'" data-media-kind="'+kind+'" data-filename="'+e(x.mediaFilename??'')+'"'+(x.id==='001'?' selected':'')+'>'+e(x.id+' · '+x.title+(kind==='document'?' (optional image)':''))+'</option>').join('');
  return '<label>Recording or document<select name="reference" data-upload-reference><optgroup label="Audio and video recordings">'+options(library.filter(x=>x.mediaFilename),'recording')+'</optgroup><optgroup label="Documents — optional images">'+options(library.filter(x=>x.documentHold),'document')+'</optgroup></select></label>';
}
function cvUpdateUploadReference(select){
  const option=select.selectedOptions[0],form=select.form,input=form.elements.mediaFile;
  const document=option.dataset.mediaKind==='document',filename=option.dataset.filename;
  input.value='';input.accept=document?'.png,.jpg,.jpeg':filename.slice(filename.lastIndexOf('.'));
  form.querySelector('[data-media-help]').textContent=document?'Optional PNG or JPEG artwork. The approved written document is already available.':'Choose '+filename+'.';
  const progress=form.querySelector('[data-upload-progress]');if(progress)progress.textContent='';
}
document.addEventListener('change',event=>{if(event.target.matches('[data-upload-reference]'))cvUpdateUploadReference(event.target)});
