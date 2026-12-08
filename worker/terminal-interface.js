// Shared presentation and transient form state. No gameplay or permissions live here.
const terminalDrafts=new Map();
function terminalPage(title,description='',pageActions=''){
  return '<header class="page-header"><div><h1 tabindex="-1">'+e(title)+'</h1>'+(description?'<p class="muted">'+e(description)+'</p>':'')+'</div>'+(pageActions?'<div class="page-actions">'+pageActions+'</div>':'')+'</header>';
}
function terminalTabs(items,selected,action,attribute='data-core'){
  return '<div class="local-tabs" role="group" aria-label="View">'+items.map(item=>{
    const [value,label]=Array.isArray(item)?item:[item,item];
    return '<button type="button" '+attribute+'="'+e(action)+'" data-value="'+e(value)+'" aria-pressed="'+(value===selected)+'">'+e(label)+'</button>';
  }).join('')+'</div>';
}
const terminalFormKey=(f,i)=>(f.dataset.coreForm??f.dataset.form??'form')+':'+[...f.querySelectorAll('input[type=hidden]:not([data-core-rank])')].map(x=>x.name+'='+x.value).join('&')+':'+i;
function terminalRememberForms(){
  const key=terminal.dataset.location;if(!key)return;
  const forms=[...terminal.querySelectorAll('main form')];
  const records=[];
  for(const [i,f] of forms.entries()){
    if(f.dataset.saved)continue;
    records.push({key:terminalFormKey(f,i),fileForm:[...f.querySelectorAll('input[type=file]')].some(x=>x.files.length)?f:null,
      values:[...f.elements].filter(x=>x.name&&!['file','password','submit','button'].includes(x.type)&&(x.type!=='hidden'||x.hasAttribute('data-core-rank'))).map(x=>({name:x.name,type:x.type,value:x.value,checked:x.checked})),
      active:f.contains(document.activeElement)?{name:document.activeElement.name,start:document.activeElement.selectionStart,end:document.activeElement.selectionEnd}:null});
  }
  records.filters=[...terminal.querySelectorAll('[data-collection-search],[data-collection-select]')].map(x=>({name:x.name,value:x.value}));
  terminalDrafts.set(key,records);
}
function terminalRestoreForms(key,restoreFocus=false){
  const records=terminalDrafts.get(key);if(!records)return;
  for(const item of records.filters??[]){const input=terminal.querySelector('[name="'+CSS.escape(item.name)+'"]');if(input){input.value=item.value;terminalFilterCollection(input)}}
  for(const [i,f] of [...terminal.querySelectorAll('main form')].entries()){
    const record=records.find(r=>r.key===terminalFormKey(f,i));if(!record)continue;
    if(record.fileForm){f.replaceWith(record.fileForm);continue}
    const counts={};
    for(const value of record.values){
      const index=counts[value.name]??0;counts[value.name]=index+1;
      const candidates=[...f.elements].filter(x=>x.name===value.name);
      const field=['checkbox','radio'].includes(value.type)?candidates.find(x=>x.value===value.value):candidates[index];if(!field)continue;
      if(['checkbox','radio'].includes(value.type))field.checked=value.checked;
      else if(field.type===value.type)field.value=value.value;
    }
    if(restoreFocus&&record.active?.name){
      const field=f.elements.namedItem(record.active.name);if(field?.focus){field.focus({preventScroll:true});if(typeof record.active.start==='number')try{field.setSelectionRange(record.active.start,record.active.end)}catch{}}
    }
    if(f.elements.method&&f.dataset.form==='txPlan')txUpdateFields(f.querySelector('[name=method]'));
    if(f.elements.deliveryMethod)terminalDeliveryFields(f);
    for(const group of f.querySelectorAll('.core-rank'))cvRankRefresh(group);
  }
}
function terminalClearForm(form){if(form)form.dataset.saved='true'}
function terminalDetailsBody(html){return html.replace(/^<details[^>]*><summary>[\s\S]*?<\/summary><div class="core-detail">/,'').replace(/<\/div><\/details>$/,'')}
function terminalDeliveryFields(form){
  const method=form.elements.deliveryMethod?.value;
  for(const group of form.querySelectorAll('[data-delivery-group]')){
    group.hidden=group.dataset.deliveryGroup!==method;
    for(const field of group.querySelectorAll('input,select'))field.disabled=group.hidden;
  }
}
document.addEventListener('change',event=>{if(event.target.name==='deliveryMethod')terminalDeliveryFields(event.target.form)});

document.addEventListener('change',event=>{if(event.target.matches('[data-suspicion-type]')){const group=event.target.form.querySelector('[data-suspicion-time]');group.hidden=event.target.value!=='1';for(const field of group.querySelectorAll('input'))field.disabled=group.hidden}});
function terminalFilterCollection(control){
  const id=control.dataset.collectionSearch??control.dataset.collectionSelect;
  const target=document.getElementById(id);if(!target)return;
  const search=document.querySelector('[data-collection-search="'+CSS.escape(id)+'"]');
  const selector=document.querySelector('[data-collection-select="'+CSS.escape(id)+'"]');
  const query=(search?.value??'').trim().toLocaleLowerCase(),filter=selector?.value??'';
  const rows=target.querySelectorAll(target.querySelector('[data-collection-item]')?'[data-collection-item]':'[data-search]');let count=0;
  for(const row of rows){row.hidden=!row.dataset.search.toLocaleLowerCase().includes(query)||(filter&&(filter==='Pinned'?row.dataset.pinned!=='true':row.dataset.filter!==filter));if(!row.hidden)count++}
  const empty=target.querySelector('[data-filter-empty]');if(empty)empty.hidden=count>0;
}
document.addEventListener('change',event=>{if(event.target.matches('[data-collection-select]'))terminalFilterCollection(event.target)});
document.addEventListener('input',event=>{if(event.target.matches('[data-collection-search]'))terminalFilterCollection(event.target)});
