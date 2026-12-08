// Operative archive receives only authorised metadata. Never bundle the private register.
const cvArchiveView=()=>cv.controlFor===cv.op?'&view=control':'';
const cvArchiveURL=(id,page)=>'/api/core/archive?op='+encodeURIComponent(cv.op)+cvArchiveView()+'&id='+encodeURIComponent(id)+'&page='+encodeURIComponent(page);
const cvArchiveCommand=(action,data={})=>api('core/command?op='+encodeURIComponent(cv.op)+cvArchiveView(),{...data,action,commandId:crypto.randomUUID()});
let cvArchiveSelection=null,cvArchivePage=1,cvArchiveQuery='',cvArchiveScope='';
function cvArchiveRow(r,control=false){
  const selected=r.id===cvArchiveSelection;
  return '<div class="archive-row" data-search="'+e([r.reference,r.title,r.department,r.date,r.status??''].join(' '))+'"><button type="button" data-core="archiveSelect" data-value="'+e(r.id)+'" aria-pressed="'+selected+'"><span class="archive-row-reference">'+e(r.reference)+'</span><strong>'+e(r.title)+'</strong><span class="archive-row-status">'+e(control?r.status+' · '+r.pages.filter(p=>p.ready).length+'/'+r.pages.length+' pages':(r.read?'Read':'Unread')+' · '+r.classification)+'</span></button></div>';
}
function cvArchiveRecord(r,control=false){
  const number=Math.max(1,Math.min(r.pages.length,cvArchivePage)),p=r.pages[number-1];
  const management=control?'<div class="archive-record-actions">'+cvActions(cvButton('Edit metadata','archiveTitleOpen',r.id),...(r.ready&&r.status!=='published'?[cvButton('Publish reviewed record','archivePublish',r.id,true)]:[]),...(r.published&&r.category==='shared'&&r.id!=='ARC-012'?[cvButton('Release now','archiveRelease',r.id)]:[]),...(r.published?[cvButton('Withdraw','archiveWithdraw',r.id)]:[]))+'</div>':'';
  return '<article class="archive-record"><header><p class="archive-row-reference">'+e(r.reference)+'</p><h2>'+e(r.title)+'</h2><p class="muted">'+e(r.date+' · '+r.department+' · '+r.classification)+'</p>'+
    (control?'<p class="muted">'+e(r.status+' · '+r.category+' · '+(r.transmission??r.prerequisite??'')+' · v'+r.version)+(r.status==='review'?' · Approved copy remains accessible':'')+'</p>':'')+'</header>'+management+
    (r.pages.length>1?'<div class="archive-page-navigation">'+(number>1?cvButton('Previous','archivePage',String(number-1)):'<button type="button" disabled>Previous</button>')+'<span>Page '+number+' of '+r.pages.length+'</span>'+(number<r.pages.length?cvButton('Next','archivePage',String(number+1)):'<button type="button" disabled>Next</button>')+'</div>':'')+
    (p.ready?photograph(cvArchiveURL(r.id,number),r.title+' — page '+number,'transmission-photo archive-document',p.kind==='exhibit'?'Associated photographic exhibit':'Original record'):'<p class="muted">Page awaiting upload.</p>')+
    (r.clues?.length?'<section class="archive-cross-index"><h3>Cross-index</h3>'+r.clues.map(x=>'<p>'+e(x)+'</p>').join('')+'</section>':'')+'</article>';
}
function cvClassifiedArchive(s){
  const a=s.classifiedArchive??{enabled:false,records:[]};
  const scope=[s.id,s.mode,s.identity??'',s.practice?.actor??''].join(':');
  if(scope!==cvArchiveScope){cvArchiveScope=scope;cvArchiveSelection=null;cvArchivePage=1;cvArchiveQuery=''}
  const control=s.mode==='control',records=a.records;
  let selected=records.find(r=>r.id===cvArchiveSelection)??null;
  if(control&&!selected&&records.length){selected=records[0];cvArchiveSelection=selected.id;cvArchivePage=1}
  const directory='<section class="archive-directory"><h2>'+(control?'Record catalogue':'Accessible records')+'</h2>'+field(control?'Filter catalogue':'Filter accessible records','archiveFilter','','type="search" data-collection-search="classified-record-list"')+'<div id="classified-record-list">'+
    (records.length?records.map(r=>cvArchiveRow(r,control)).join(''):'<p class="muted">No records are available at this clearance.</p>')+'<p data-filter-empty hidden>No accessible records match.</p></div></section>';
  const reader=selected?cvArchiveRecord(selected,control):'<div class="empty-state"><p>Select an available record or enter a reference to query the archive.</p></div>';
  if(control)return terminalPage('Archive',s.name,(a.enabled||s.test?cvButton(a.enabled?'Suspend archive':'Enable archive','archiveToggle',a.enabled?'0':'1',false):''))+
    cvNotice(a.enabled?'Archive enabled. Published records follow their individual release conditions.':s.test?'Archive disabled for operatives. Prepare and publish the approved records before enabling it.':'Archive is available for preparation. Real-player activation is disabled for this release.')+
    '<div class="archive-management admin-toolbar">'+cvButton('Upload approved pages','archiveUploadOpen','',!records.every(r=>r.ready))+cvButton('Preview operative access','archivePreview')+(records.length&&records.every(r=>r.ready)&&records.some(r=>r.status!=='published')?cvButton('Publish reviewed collection','archivePublishAll','',true):'')+'</div>'+
    '<div class="archive-layout">'+directory+reader+'</div>'+
    cvDetails('Archive audit',a.audit?.map(x=>'<p>'+e(cvDate(x.at)+' · '+x.action+' · '+x.id)+'</p>').join('')||cvNotice('No archive changes.'));
  return terminalPage('Archive','Directorate Archives')+
    (a.enabled?cvForm('archiveSearch',field('Query archive by exact reference','query',cvArchiveQuery,'type="search" required maxlength="100"')+cvActions(submit('Query archive')))+
      '<div class="archive-layout">'+directory+reader+'</div>':cvNotice('Archive service unavailable.'));
}
async function cvArchiveSubmit(form,input,action){
  if(action==='archiveQuery'){
    cvUnifiedQuery=String(input.query??'').trim();cvUnifiedType=form.closest('main')?.querySelector('[name=archiveType]')?.value??'';
    if(!cvUnifiedQuery)return;
    const normalize=x=>String(x??'').toUpperCase().replace(/[\s\-–—_]/g,'');
    const existing=cvCollectionEntries(cv.data).find(x=>x.reference&&normalize(x.reference)===normalize(cvUnifiedQuery));
    if(existing){terminalClearForm(form);await cvArchiveAct('archiveItem',existing.id);return}
    const query=cvUnifiedQuery.toLocaleLowerCase();if(cvCollectionEntries(cv.data).some(x=>[x.title,x.reference,x.source,x.type].join(' ').toLocaleLowerCase().includes(query))){terminalFilterCollection(form.elements.query);return}
    if(!cv.data.classifiedArchive?.enabled){cv.notice='Historical reference retrieval is unavailable. Accessible items can still be searched.';cvRender();return}
    const result=await cvArchiveCommand('archiveSearch',{query:cvUnifiedQuery});cv.notice=result.message;terminalClearForm(form);await cvRefresh(false);cvRender({focus:true});if(result.record)await cvArchiveAct('archiveItem','record:'+result.record);return;
  }
  if(action==='archiveUpload'){
    const selected=[...form.elements.pages.files],records=cv.data.classifiedArchive.records;
    const lookup=new Map(records.flatMap(r=>r.pages.map(p=>[p.filename,{id:r.id,page:p.number}])));
    if(!selected.length)throw Error('Choose the approved PNG files.');
    for(const f of selected)if(!lookup.has(f.name)||f.type!=='image/png'||f.size>12*1024*1024)throw Error('Choose approved archive page filenames in PNG format, up to 12 MB each.');
    const status=form.querySelector('[data-archive-upload-progress]');
    let count=0;
    for(const f of selected){
      const target=lookup.get(f.name);status.textContent='Uploading '+f.name+' ('+(count+1)+'/'+selected.length+')';
      const response=await fetch(cvArchiveURL(target.id,target.page),{method:'PUT',headers:{'Content-Type':'image/png'},body:f});
      if(!response.ok)throw Error((await response.json()).error??'Upload failed. Completed pages have been retained.');
      count++;
    }
    cv.notice=count+' archive page(s) uploaded. Review and publish each record.';
  }else{
    if(action==='archiveSearch')cvArchiveQuery=input.query;
    const result=await cvArchiveCommand(action,input);cv.notice=result.message;
    if(result.record){cvArchiveSelection=result.record;cvArchivePage=1;await cvArchiveCommand('archiveRead',{id:result.record})}
  }
  form.closest('dialog')?.close();terminalClearForm(form);await cvRefresh(false);cvRender({focus:true});
}
async function cvArchiveAct(action,value){
  if(action==='archiveLayout'){cvUnifiedGrid=value==='grid';cvUnifiedDetail=false;cvUnifiedQuery=terminal.querySelector('[name=query]')?.value??cvUnifiedQuery;cvUnifiedType=terminal.querySelector('[name=archiveType]')?.value??cvUnifiedType;cvRender();terminalFilterCollection(document.getElementById('v3-archive-type'));return}
  if(action==='archiveBack'){cvUnifiedDetail=false;cvRender();terminalFilterCollection(document.getElementById('v3-archive-type'));document.getElementById('v3-archive-list')?.focus({preventScroll:true});return}
  if(action==='archivePin'){if(!cvCollectionState(cv.data).some(x=>x.id===value))return;const scope=document.activeElement?.closest('#v3-archive-reader')?'#v3-archive-reader':'#v3-archive-list';cvUnifiedQuery=terminal.querySelector('#unified-query')?.value??cvUnifiedQuery;cvUnifiedType=terminal.querySelector('#v3-archive-type')?.value??cvUnifiedType;if(cvUnifiedPins.has(value))cvUnifiedPins.delete(value);else cvUnifiedPins.add(value);cvSaveCollectionState();cvRender();if(!cvUnifiedDetail)terminalFilterCollection(document.getElementById('v3-archive-type'));document.querySelector(scope+' [data-core="archivePin"][data-value="'+CSS.escape(value)+'"]')?.focus({preventScroll:true});return}
  if(action==='archiveItem'){
    const item=cvCollectionState(cv.data).find(x=>x.id===value);if(!item)return;
    cvUnifiedQuery=terminal.querySelector('#unified-query')?.value??cvUnifiedQuery;
    cvUnifiedType=terminal.querySelector('#v3-archive-type')?.value??cvUnifiedType;
    if(item.record&&!item.record.read){await cvArchiveCommand('archiveRead',{id:item.record.id});await cvRefresh(false)}
    cvUnifiedSelection=value;cvUnifiedInspected.add(value);cvUnifiedDetail=cvUnifiedGrid;cvSaveCollectionState();document.querySelector('dialog[open]')?.close();cvRender();const reader=document.getElementById('v3-archive-reader');reader?.focus({preventScroll:!cvUnifiedGrid});return;
  }
  const a=cv.data.classifiedArchive;
  if(action==='archiveSelect'){
    cvArchiveSelection=value;cvArchivePage=1;
    if(cv.data.mode!=='control'){await cvArchiveCommand('archiveRead',{id:value});await cvRefresh(false)}
    cvRender();return;
  }
  if(action==='archivePage'){const r=a.records.find(x=>x.id===cvArchiveSelection);if(r)cvArchivePage=Math.max(1,Math.min(r.pages.length,Number(value)));cvRender();return}
  if(action==='archiveUploadOpen'){
    dialog('Upload approved archive pages',cvForm('archiveUpload','<p>Choose the exported PNG pages. Filenames identify the approved record and page number.</p><label>Archive pages<input name="pages" type="file" accept="image/png,.png" multiple required></label><p data-archive-upload-progress role="status"></p>'+cvActions(submit('Upload pages'))),{closeLabel:'Cancel'});return;
  }
  if(action==='archivePreview'){
    dialog('Operative archive access',a.recipients.map(p=>'<h3>'+e(p.codename)+'</h3><p>'+e(p.accessible.map(id=>a.records.find(r=>r.id===id)?.reference??id).join(' · ')||'No accessible records')+'</p>').join('')||cvNotice('No enrolled operatives.'));return;
  }
  if(action==='archiveTitleOpen'){
    const r=a.records.find(x=>x.id===value);if(r)dialog('Edit record metadata',cvForm('archiveTitle',field('Display title','title',r.title,'required maxlength="120"')+field('Historical date','date',r.date,'required maxlength="60"')+field('Issuing department','department',r.department,'required maxlength="100"')+select('Classification','classification',['SECRET','CONFIDENTIAL','INTERNAL','RESTRICTED','TOP SECRET'].map(x=>[x,x]),r.classification)+cvActions(submit('Save metadata')),r.id),{closeLabel:'Cancel'});return;
  }
  const labels={archivePublishAll:'Publish reviewed collection',archivePublish:'Publish reviewed record',archiveWithdraw:'Withdraw record',archiveRelease:'Release record now',archiveToggle:value==='1'?'Enable archive':'Suspend archive'};
  if(!labels[action])return;
  const msg=['archivePublish','archivePublishAll'].includes(action)?'Confirm all pages have been checked for legibility, permanent redactions and narrative consistency.':action==='archiveRelease'?'This issues the published record to current enrolled operatives ahead of its scheduled release.':action==='archiveWithdraw'?'This removes the record from operative access. Previously earned discovery history is retained.':'Confirm archive availability for this operation.';
  dialog(labels[action],'<p>'+e(msg)+'</p>'+cvForm(action==='archiveToggle'?'archiveEnable':action,(action==='archiveToggle'?cvValue('enabled',value):'')+cvActions(submit(labels[action])),action==='archiveToggle'?'':value),{closeLabel:'Cancel'});
}

// Unified operative collection. All entries originate from the recipient-scoped server projection.
let cvUnifiedScope='',cvUnifiedSelection='',cvUnifiedQuery='',cvUnifiedType='',cvUnifiedGrid=false,cvUnifiedDetail=false,cvUnifiedPins=new Set(),cvUnifiedInspected=new Set();
function cvCollectionStorageKey(){return 'dco-collection:'+cvUnifiedScope}
function cvSaveCollectionState(){try{localStorage.setItem(cvCollectionStorageKey(),JSON.stringify({pins:[...cvUnifiedPins],inspected:[...cvUnifiedInspected]}))}catch{}}
function cvCollectionScope(s){const scope=JSON.stringify([s.id,s.identity,s.practice?.actor??'']);if(scope!==cvUnifiedScope){cvUnifiedScope=scope;cvUnifiedSelection='';cvUnifiedQuery='';cvUnifiedType='';cvUnifiedGrid=false;cvUnifiedDetail=false;cvUnifiedPins.clear();cvUnifiedInspected.clear();try{const saved=JSON.parse(localStorage.getItem(cvCollectionStorageKey())||'{}');if(Array.isArray(saved.pins))saved.pins.forEach(id=>cvUnifiedPins.add(id));if(Array.isArray(saved.inspected))saved.inspected.forEach(id=>cvUnifiedInspected.add(id))}catch{}}}
function cvCollectionState(s){cvCollectionScope(s);const entries=cvCollectionEntries(s),allowed=new Set(entries.map(x=>x.id));for(const set of [cvUnifiedPins,cvUnifiedInspected])for(const id of set)if(!allowed.has(id))set.delete(id);return entries}
function cvBookmarkControl(item){const saved=cvUnifiedPins.has(item.id);return '<button type="button" class="v3-bookmark'+(saved?' is-saved':'')+'" data-core="archivePin" data-value="'+e(item.id)+'" aria-label="'+(saved?'Remove bookmark for ':'Bookmark ')+e(item.title)+'" aria-pressed="'+saved+'" title="'+(saved?'Remove bookmark':'Bookmark record')+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3.5h12v17l-6-4-6 4z"/></svg></button>'}
function cvCollectionEntries(s){
  const documents=(s.classifiedArchive?.records??[]).flatMap(r=>[
    {id:'record:'+r.id,title:r.title,reference:r.reference,type:'Document',source:r.department,read:r.read,record:r,page:1},
    ...r.pages.filter(p=>p.number>1&&p.ready).map(p=>({id:'exhibit:'+r.id+':'+p.number,title:p.title??(r.title+' · Exhibit '+(p.number-1)),reference:r.reference,type:p.type??'Exhibit',source:r.title,read:r.read,record:r,page:p.number}))
  ]);
  const intelligence=(s.intel??[]).map(n=>({id:'intel:'+n.id,title:n.type,reference:n.reference??'',type:'Intelligence',source:'Counterintelligence',body:n.blurb,at:n.at,read:true}));
  // Delivered media only. Never enumerate the private media library or future transmission manifest.
  const seen=new Set();
  const media=(s.notices??[]).flatMap(n=>(n.attachments??[]).filter(a=>a.id&&!seen.has(a.id)&&seen.add(a.id)).map(a=>({id:'media:'+a.id,title:a.filename??a.name??n.subject,reference:n.reference??'',type:a.type.startsWith('image/')?'Photograph':'Recording',source:n.subject,notice:n.id,asset:a,read:!!n.read,at:n.at})));
  return [...documents,...intelligence,...media];
}
function cvUnifiedArchive(s){
  const entries=cvCollectionState(s);
  if(cv.focus&&entries.some(x=>x.id===cv.focus)){cvUnifiedSelection=cv.focus;cvUnifiedQuery='';cvUnifiedType='';terminalDrafts.delete(terminal.dataset.location)}
  const selected=entries.find(x=>x.id===cvUnifiedSelection)??entries[0];
  if(selected)cvUnifiedSelection=selected.id;
  const search='<form class="core-form v3-archive-search" data-core-form="archiveQuery"><div class="core-error error-box" role="alert"></div><label class="sr-only" for="unified-query">Search records or query reference</label><input id="unified-query" name="query" type="search" maxlength="100" placeholder="Search title or enter reference" value="'+e(cvUnifiedQuery)+'" data-collection-search="v3-archive-list"><button type="submit">Query</button></form>';
  const types=['','Pinned','Document','Exhibit','Photograph','Recovered object','Recording','Intelligence'];
  const filters='<div class="v3-archive-filters"><label class="sr-only" for="v3-archive-type">Filter collection</label><select id="v3-archive-type" name="archiveType" data-collection-select="v3-archive-list">'+types.map(t=>'<option value="'+e(t)+'"'+(cvUnifiedType===t?' selected':'')+'>'+e(t==='Pinned'?'Bookmarked ('+entries.filter(x=>cvUnifiedPins.has(x.id)).length+')':t||'All types')+'</option>').join('')+'</select><div role="group" aria-label="Collection layout">'+cvButton('List','archiveLayout','list',!cvUnifiedGrid)+cvButton('Grid','archiveLayout','grid',cvUnifiedGrid)+'</div></div>';
  const row=x=>'<div class="v3-collection-item" data-collection-item data-filter="'+e(x.type)+'" data-pinned="'+cvUnifiedPins.has(x.id)+'" data-search="'+e([x.title,x.reference,x.source,x.type].join(' '))+'"><button type="button" data-core="archiveItem" data-value="'+e(x.id)+'" aria-pressed="'+(selected?.id===x.id)+'">'+
    '<span class="v3-collection-art">'+(x.record&&x.record.pages.find(p=>p.number===x.page)?.ready?'<img loading="lazy" src="'+e(cvArchiveURL(x.record.id,x.page))+'" alt="">':x.asset&&x.asset.type.startsWith('image/')?'<img loading="lazy" src="'+e(cvMediaURL(x.asset.id))+'" alt="">':icon(x.type==='Intelligence'?'folder':x.type==='Recording'?'radio':'folder'))+'</span><span class="v3-collection-copy"><strong>'+e(x.title)+'</strong><small>'+e([x.reference,x.type].filter(Boolean).join(' · '))+'</small><small>'+e(x.source??'')+'</small></span>'+(!cvUnifiedInspected.has(x.id)?'<span class="v3-uninspected" aria-label="Uninspected" title="Uninspected"></span>':'')+'</button>'+cvBookmarkControl(x)+'</div>';
  const reader=selected?'<article class="v3-archive-reader" id="v3-archive-reader" tabindex="-1"><header><div><p class="muted">'+e([selected.reference,selected.type].filter(Boolean).join(' · '))+'</p><h2>'+e(selected.title)+'</h2></div>'+cvBookmarkControl(selected)+'</header>'+cvCollectionBody(s,selected)+'</article>':'<section class="v3-archive-reader empty-state" id="v3-archive-reader"><p>Select an accessible record to inspect it.</p></section>';
  const gridDetail=cvUnifiedGrid&&cvUnifiedDetail&&selected;
  const index='<div id="v3-archive-list" tabindex="-1" class="'+(cvUnifiedGrid?'v3-collection-grid':'v3-collection-list')+'">'+entries.map(row).join('')+'<p data-filter-empty'+(entries.length?' hidden':'')+'>No accessible records match. Enter an exact reference to query the archive.</p></div>';
  return terminalPage('Archive','Directorate Archives')+(gridDetail?'<div class="v3-archive-detail-nav">'+cvButton('← All records','archiveBack')+'</div><div class="v3-archive-workspace detail-mode">'+reader+'</div>':'<div class="v3-archive-toolbar">'+search+filters+'</div><p class="muted">'+entries.length+' accessible items'+(!s.classifiedArchive?.enabled?' · Historical document retrieval is currently unavailable.':'')+'</p><div class="v3-archive-workspace '+(cvUnifiedGrid?'grid-mode':'list-mode')+'">'+index+(cvUnifiedGrid?'':reader)+'</div>');
}
function cvCollectionBody(s,item){
  if(item.record){
    const r=item.record,p=r.pages.find(p=>p.number===item.page);
    const related=cvCollectionEntries(s).filter(x=>x.record?.id===r.id&&x.id!==item.id);
    return '<p class="muted">'+e(r.reference+' · '+r.classification+' · '+r.date)+'</p>'+
      (p?.ready?photograph(cvArchiveURL(r.id,p.number),item.title,'archive-document'):'<p>Page unavailable.</p>')+
      (r.clues?.length&&item.page===1?'<h3>Cross-index</h3>'+r.clues.map(c=>'<p>'+e(c)+'</p>').join(''):'')+
      (related.length?'<h3>Associated records</h3>'+related.map(x=>cvButton(x.title,'archiveItem',x.id)).join(''):'');
  }
  if(item.asset)return '<p class="muted">'+e(item.reference+' · '+item.source)+'</p>'+cvCoreMedia([item.asset])+cvActions(cvLink('Open source transmission','Transmissions',item.notice));
  return '<p class="muted">'+e(cvDate(item.at)+' · '+item.source)+'</p><p>'+e(item.body)+'</p>';
}
function cvOpenCollectionItem(s,id){
  const item=cvCollectionState(s).find(x=>x.id===id);if(!item)return;
  cvUnifiedSelection=id;cvUnifiedInspected.add(id);
  return dialog(item.title,cvCollectionBody(s,item));
}
