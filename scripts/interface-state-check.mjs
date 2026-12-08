import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

// Model only the form surface used by draft retention; verify user-visible risks.
const input=(name,value,type='text',rank=false)=>({name,value,type,checked:false,files:[],hasAttribute:key=>rank&&key==='data-core-rank'});
const form=(fields,action='claim')=>({dataset:{coreForm:action},elements:fields,contains:()=>false,
  querySelectorAll(selector){
    if(selector.includes('input[type=hidden]'))return fields.filter(x=>x.type==='hidden'&&!x.hasAttribute('data-core-rank'));
    if(selector.includes('input[type=file]'))return fields.filter(x=>x.type==='file');
    return [];
  }
});
let forms=[];
const terminal={dataset:{location:'operation:actor:Missions'},querySelectorAll:selector=>selector==='main form'?forms:[],querySelector:()=>null};
const document={activeElement:null,addEventListener(){}};
const source=await readFile(new URL('../worker/terminal-interface.js',import.meta.url),'utf8');
const {remember,restore}=new Function('terminal','document','CSS',source+';return {remember:terminalRememberForms,restore:terminalRestoreForms};')(terminal,document,{escape:x=>x});

forms=[form([input('id','confirmation-a','hidden'),input('context','original draft')])];remember();
forms=[form([input('id','confirmation-a','hidden'),input('context','')])];restore(terminal.dataset.location);
assert.equal(forms[0].elements[1].value,'original draft','same record retains entered text');
forms=[form([input('id','confirmation-b','hidden'),input('context','')])];restore(terminal.dataset.location);
assert.equal(forms[0].elements[0].value,'confirmation-b');assert.equal(forms[0].elements[1].value,'','another record must not receive a stale draft');

const choiceA=input('witness','alder','radio'),choiceB=input('witness','birch','radio');choiceB.checked=true;
forms=[form([input('slot','mission-a','hidden'),choiceA,choiceB])];remember();
const reorderedB=input('witness','birch','radio'),reorderedA=input('witness','alder','radio');
forms=[form([input('slot','mission-a','hidden'),reorderedB,reorderedA])];restore(terminal.dataset.location);
assert.equal(reorderedB.checked,true);assert.equal(reorderedA.checked,false,'reordered targets retain identity, not array position');

forms=[form([input('checkpoint','close','hidden')],'advanceTestClock')];remember();
forms=[form([input('checkpoint','verification','hidden')],'advanceTestClock')];restore(terminal.dataset.location);
assert.equal(forms[0].elements[0].value,'verification','a different clock action retains its authoritative binding');

forms=[form([input('id','','hidden'),input('rank0','RECON','hidden',true),input('rank1','TRACE','hidden',true)],'preference')];remember();
forms=[form([input('id','','hidden'),input('rank0','','hidden',true),input('rank1','','hidden',true)],'preference')];restore(terminal.dataset.location);
assert.deepEqual(forms[0].elements.slice(1).map(x=>x.value),['RECON','TRACE'],'editable ranking survives refresh');

forms=[form([input('id','confirmation-a','hidden'),input('context','')])];restore('another-operation:another-actor:Missions');
assert.equal(forms[0].elements[1].value,'','drafts do not cross operation or identity boundaries');
console.log('Passed: same-record drafts, record/clock binding isolation, reordered witness identity, protocol ranking persistence and operation/actor scope.');
