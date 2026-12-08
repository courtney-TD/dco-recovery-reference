function cvSlackConfiguration(s){
  const q=s.slack;if(!q)return '';
  const c=q.config;
  return cvSettingRow('Slack',e((q.connected?'Connected':q.configured?'Ready to connect':'Not connected')+' · Notifications '+(q.enabled?'enabled':'disabled')),
    cvActions(...(!q.connected?[cvButton('Connect Slack','slackConnect')]:[]))+
    cvSetupTask('Edit notifications','slack-preferences',cvForm('slackSettings',check('Enable Slack delivery','enabled',q.enabled)+check('Deliver within operation working hours','workingOnly',c.workingOnly)+
      '<div class="form-grid">'+field('Reminder delay (minutes; 0 disables)','reminderMinutes',c.reminderMinutes,'type="number" min="0" max="480" required')+
      field('Quiet period begins (SAT hour; optional)','quietStart',c.quietStart??'','type="number" min="0" max="23"')+
      field('Quiet period ends (SAT hour; optional)','quietEnd',c.quietEnd??'','type="number" min="0" max="23"')+'</div>'+
      '<fieldset><legend>Notification types</legend>'+Object.entries({recruitment:'Recruitment',activation:'Activation',confirmation:'Witness confirmations',suspicion:'Suspicion responses',intervention:'REASSIGN and response deadlines',authored:'Significant authored transmissions',resupply:'Resupply participation',verification:'Final verification',result:'Verified conclusion'}).map(([k,label])=>check(label,'kind',c.kinds.includes(k)).replace('value="1"','value="'+k+'"')).join('')+'</fieldset>'+
      cvActions(submit('Save preferences')))));
}
function cvSlackPersonnel(s){
  if(!s.slack)return '';
  return cvMessage('Slack identities',s.roster.length?s.roster.map(person=>{
    const link=s.slack.links.find(l=>l.actor===person.id);
    return '<div class="collection-row"><div><strong>'+e(person.codename)+'</strong><p class="muted">'+e(link?link.display_name+' · '+link.slack_user+' · '+(link.enabled?'Enabled':'Disabled'):'Not associated')+'</p></div>'+cvActions(cvButton(link?'Edit Slack identity':'Associate Slack identity','slackIdentity',person.id),...(link?[cvButton('Send private test','slackTest',person.id)]:[]))+'</div>';
  }).join(''):cvNotice('Invite an operative before associating a Slack identity.'));
}
function cvSlackHealth(s){
  const q=s.slack;if(!q)return '';
  return cvMessage('Slack delivery health',cvNotice(q.enabled?'Delivery enabled.':'Delivery disabled.')+
    (q.counts.length?detail(q.counts.map(x=>[x.state,String(x.total)])):cvNotice('No Slack deliveries queued.'))+
    (q.recent?.length?table(['Operative','State','Delivered'],q.recent.map(x=>[e(s.roster.find(p=>p.id===x.actor)?.codename??'Unavailable'),e(x.state),e(x.delivered?cvDate(x.delivered):'—')])):'')+
    (q.failures.length?table(['Operative','State','Issue','Action'],q.failures.map(x=>[e(s.roster.find(p=>p.id===x.actor)?.codename??'Unavailable'),e(x.state),e(x.last_error),['failed','uncertain'].includes(x.state)?cvButton('Review retry','slackRetry',x.id):e('Retry scheduled')])):cvNotice('No failed deliveries.'))+
    cvNotice('An uncertain delivery may already have arrived. Retrying it can create a duplicate. Slack delivery never marks a transmission read or completes gameplay.'));
}
function cvSlackIdentity(id){
  const p=cv.data.roster.find(x=>x.id===id);if(!p)return;
  const link=cv.data.slack.links.find(l=>l.actor===id);
  dialog('Slack identity · '+p.codename,cvForm('slackVerify',hidden('actor',id)+field('Exact Slack member ID','slackUser',link?.slack_user??'','required pattern="[UW][A-Z0-9]{8,20}"')+check('Enable notifications for this operative','enabled',link?.enabled!==0)+cvActions(submit('Verify Slack identity')))+(link?cvForm('slackUnlink',hidden('actor',id)+cvActions(submit('Remove association'))):''),{closeLabel:'Cancel'});
}
async function cvSlackSubmit(form,input){
  const name=form.dataset.coreForm;
  const data={...input,action:({slackSettings:'settings',slackVerify:'verify',slackLink:'link',slackUnlink:'unlink',slackRetry:'retry'})[name]};
  if(name==='slackSettings')Object.assign(data,{enabled:input.enabled==='1',workingOnly:input.workingOnly==='1',reminderMinutes:Number(input.reminderMinutes),quietStart:input.quietStart===''?null:Number(input.quietStart),quietEnd:input.quietEnd===''?null:Number(input.quietEnd),kinds:new FormData(form).getAll('kind')});
  if(['slackVerify','slackLink'].includes(name))data.enabled=input.enabled==='1';
  if(name==='slackRetry')data.confirm=true;
  const result=await api('core/slack?op='+encodeURIComponent(cv.op),data);
  form.closest('dialog')?.close();
  if(result.verified){
    const u=result.verified;
    dialog('Confirm Slack association','<p>Associate '+e(cv.data.roster.find(x=>x.id===input.actor)?.codename)+' with <strong>'+e(u.name)+'</strong> ('+e(u.id)+')?</p>'+cvNotice('Confirm this is the intended person. Names are never matched automatically.')+cvForm('slackLink',hidden('actor',input.actor)+hidden('slackUser',u.id)+hidden('confirmedUser',u.id)+hidden('confirmedName',u.name)+(data.enabled?hidden('enabled','1'):'')+cvActions(submit('Confirm association'))),{closeLabel:'Cancel'});return;
  }
  cv.notice=result.message;await cvRefresh(false);cvRender({focus:true});
}
async function cvSlackAct(action,value){
  if(action==='slackIdentity'){cvSlackIdentity(value);return}
  if(action==='slackRetry'){dialog('Retry uncertain or failed delivery',cvNotice('This may send a duplicate if Slack accepted the earlier message.')+cvForm('slackRetry',hidden('id',value)+cvActions(submit('Retry delivery'))),{closeLabel:'Cancel'});return}
  const result=await api('core/slack?op='+encodeURIComponent(cv.op),action==='slackConnect'?{action:'connect'}:{action:'test',actor:value,commandId:crypto.randomUUID()});
  cv.notice=result.message;await cvRefresh(false);cvRender({focus:true});
}
