const cvProtocolLabel={RECON:'Get an intelligence clue',REASSIGN:'Request a mission replacement',REDEPLOY:'Replace one of your missions',DECOY:'Arm a false clue',TRACE:'Identify your investigator',COUNTER:'Block an incoming replacement',DIVERT:'Redirect an incoming replacement'};
const cvProtocolPaths={
  REASSIGN:'<path d="M3 6h4l10 12h4m-5-4 5 4-5 4M3 18h4l4-5m3-4 3-3h4m-5-4 5 4-5 4"/>',
  RECON:'<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>',
  COUNTER:'<path d="M12 3 4 6v6c0 5 8 9 8 9s8-4 8-9V6l-8-3Z"/><path d="m8 12 3 3 5-6"/>',
  DIVERT:'<path d="M3 6h4l10 12h4m-5-4 5 4-5 4M3 18h4l4-5m3-4 3-3h4m-5-4 5 4-5 4"/>',
  REDEPLOY:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 1v4m0 14v4M1 12h4m14 0h4"/>',
  DECOY:'<path d="M12 3 4 6v6c0 5 8 9 8 9s8-4 8-9V6l-8-3Z"/><path d="m8 12 3 3 5-6"/>',
  TRACE:'<circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18"/>'
};
const cvProtocolSymbol=type=>'<svg class="terminal-icon protocol-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+cvProtocolPaths[type]+'</svg>';
function cvChoiceList(legend,name,choices,value=''){
  return '<fieldset class="choice-list"><legend>'+e(legend)+'</legend>'+choices.map(p=>'<label class="choice-option"><input type="radio" name="'+e(name)+'" value="'+e(p.id)+'"'+(value===p.id?' checked':'')+' required><span>'+e(p.codename??p.label)+'</span></label>').join('')+'</fieldset>';
}
function cvProtocolUnavailable(s,type,state){
  if(state==='armed')return 'Armed. Waiting for an eligible investigation.';
  if(!s.canPlay)return s.phase==='paused'?'Available when play resumes.':'Competitive actions are closed or outside working hours.';
  if(['RECON','REASSIGN'].includes(type)&&!s.targets[type]?.some(t=>!t.reason))return 'No eligible targets are available.';
  if(type==='REDEPLOY'&&!s.slots.some(m=>m.redeploy))return 'No active mission has an eligible replacement.';
  if(type==='TRACE'&&!s.trace.length)return 'Available after someone investigates you.';
  if(['COUNTER','DIVERT'].includes(type)&&!s.interventions.some(x=>x.canRespond&&(type==='COUNTER'?x.counter:x.divert.some(t=>!t.reason))))return 'Available when an eligible replacement request arrives.';
  return '';
}
function cvProtocolQuickActions(s){
  if(!s.holdings.length||!['active','paused'].includes(s.phase))return '';
  return '<div class="protocol-quick-actions" aria-label="Protocol quick actions">'+s.holdings.map(([type,state])=>{
    const reason=cvProtocolUnavailable(s,type,state);
    return '<div class="protocol-quick-action"><button type="button" data-core="quickProtocol" data-value="'+e(type)+'"'+(reason?' disabled':'')+'><strong>'+e(type)+'</strong><span>'+e(cvProtocolLabel[type])+'</span></button>'+(reason?'<small>'+e(reason)+'</small>':'')+'</div>';
  }).join('')+'</div>';
}
function cvProtocolDialog(s,type,slotId=null,targetId=null){
  const held=s.holdings.find(([t])=>t===type);if(!held)return;
  const reason=cvProtocolUnavailable(s,type,held[1]);if(reason)return;
  let content='',action='asset',id='';
  if(['RECON','REASSIGN'].includes(type)){
    const choices=s.targets[type].filter(t=>!t.reason).map(t=>({...t,codename:t.codename+(t.exposure?' · receives a clue about you':'')}));
    const chosen=choices.find(x=>x.id===targetId);content=chosen?'<p><strong>'+e(chosen.codename)+'</strong></p>'+cvValue('target',chosen.id):cvChoiceList('Choose an operative','target',choices);
  }else if(type==='REDEPLOY'){const selected=s.slots.find(m=>m.id===slotId&&m.redeploy);content=selected?'<p><strong>'+e(selected.objective)+'</strong></p>'+cvValue('slot',selected.id):cvChoiceList('Choose the mission to replace','slot',s.slots.filter(m=>m.redeploy).map(m=>({id:m.id,label:m.objective})));}
  else if(type==='TRACE')content=cvValue('event',s.trace[0].id);
  else if(['COUNTER','DIVERT'].includes(type)){
    const request=s.interventions.find(x=>x.canRespond&&(type==='COUNTER'?x.counter:x.divert.some(t=>!t.reason)));
    action='respond';id=request.id;
    content=cvValue('choice',type)+'<p>Request from '+e(request.person)+' · Respond by '+e(cvDate(request.deadline))+'.</p>'+
      (type==='DIVERT'?cvChoiceList('Redirect to','target',request.divert.filter(t=>!t.reason)): '');
  }
  const labels={RECON:'Deploy RECON',REASSIGN:'Deploy REASSIGN',REDEPLOY:'Replace mission',DECOY:'Arm DECOY',TRACE:'Use TRACE',COUNTER:'Block with COUNTER',DIVERT:'Confirm redirect'};
  return dialog(type+' · '+cvProtocolLabel[type],'<p>'+e(cvAsset[type])+'</p>'+cvForm(action,
    cvValue('type',type)+content+'<p class="muted">Confirming uses this authorisation.</p>'+cvActions(submit(labels[type])),id),{closeLabel:'Cancel'});
}
function cvReportDialog(data){
  const s=cv.data;
  return dialog('Report completion','<p><strong>'+e(data.objective)+'</strong></p>'+(data.condition?'<p>'+e(data.condition)+'</p>':'')+cvForm('claim',cvValue('slot',data.slot)+cvValue('revision',data.revision)+
    cvChoiceList('Who can confirm?','witness1',s.people)+
    (data.targets===2?cvChoiceList('Second operative','witness2',s.people):'')+cvWhen(data.when)+
    (data.prior?cvNotice('Use the actual time of the earlier accomplishment.'):'')+cvActions(submit('Request confirmation'))),{closeLabel:'Cancel'});
}
function cvRankRefresh(group){
  const ranking=[...group.querySelectorAll('[data-core-rank]')].map(x=>x.value).filter(Boolean);
  for(const button of group.querySelectorAll('[data-rank-name]')){
    const index=ranking.indexOf(button.dataset.rankName);button.setAttribute('aria-pressed',String(index>=0));
    const label=button.querySelector('.v3-rank-number');if(label)label.textContent=index>=0?String(index+1):'+';else button.textContent=(index>=0?(index+1)+' · ':'')+button.dataset.rankName;
  }
}
function cvRankToggle(control){
  const group=control.closest('.core-rank'),fields=[...group.querySelectorAll('[data-core-rank]')];
  const ranking=fields.map(x=>x.value).filter(Boolean),type=control.dataset.value,index=ranking.indexOf(type);
  if(index>=0)ranking.splice(index,1);else ranking.push(type);
  fields.forEach((field,i)=>field.value=ranking[i]??'');cvRankRefresh(group);
}
