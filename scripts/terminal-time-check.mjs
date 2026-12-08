import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../worker/terminal.js',import.meta.url),'utf8');
const declarations=['clock','serverDate','formatDate','satField','satTimestamp'].map(name=>source.match(new RegExp('^const '+name+'=.*;$','m'))?.[0]);
assert.ok(declarations.every(Boolean));
const RealDate=Date;
class FixedDate extends RealDate {constructor(...args){super(...(args.length?args:['2026-12-07T23:30:45Z']))}}
const time=new Function('Date',declarations.join('\n')+';return {clock,formatDate,satField,satTimestamp};')(FixedDate);
assert.equal(time.clock(),'01:30:45 SAT','clock crosses midnight in South Africa');
assert.equal(time.formatDate('2026-12-07 23:30:45'),'8 Dec 2026, 01:30 SAT');
assert.equal(time.satField('2026-12-07 23:30:45'),'2026-12-08T01:30');
assert.equal(time.satTimestamp('2026-12-08T01:30'),'2026-12-07T23:30:00.000Z','save local schedule with correct offset');
assert.equal(time.satField(''),'');assert.equal(time.satTimestamp(''),null);
assert.ok(!source.includes('GMT'),'no GMT labels or conversion instructions');
console.log('Passed: South African clock, date rollover, local schedule display and UTC storage round-trip.');
