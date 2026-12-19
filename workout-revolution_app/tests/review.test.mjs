import test from 'node:test';import assert from 'node:assert/strict';
import {buildReview,reviewWindow,strengthChanges,recoveryFlags,daysBetween} from '../lib/review.js';
const set=(weight,reps,extra={})=>({weight,reps,rir:2,...extra});
const sess=(date,type,exs,extra={})=>({id:'s'+date,date,type,source:'recorded',exercises:exs,...extra});
const ex=(id,machineId,sets)=>({exerciseId:id,machineId,sets});
const today='2026-12-19';
const H=[
 sess('2026-11-23','pull',[ex('lat-pd','m1',[set(60,10),set(66,8)]),ex('smith','s',[set(20,12),set(20,12)])]),
 sess('2026-12-01','push',[ex('lat-pd','m1',[set(66,8),set(70,8)]),ex('smith','s',[set(20,12)])]),
 sess('2026-12-07','pull',[ex('lat-pd','m1',[set(73,8)]),ex('smith','s',[set(20,12),set(0,1)]),ex('hammer','h',[set(14,8,{dizziness:true})])],{notes:'Session ended early.'}),
 sess('2026-12-15','pull',[ex('lat-pd','OTHER',[set(40,10)]),ex('smith','s',[set(20,12)]),ex('row','r',[set(66,8,{notes:'felt lower back'})])]),
 sess('2026-10-01','pull',[ex('lat-pd','m1',[set(50,10)])])
];
test('window is 28 days ending today',()=>{const w=reviewWindow(today);assert.equal(w.from,'2026-11-22');assert.equal(w.prevTo,'2026-11-21');assert.equal(daysBetween(w.from,w.to),27)});
test('strength compares same machine only and ignores 0 kg sets',()=>{
  const r=strengthChanges(H,'2026-11-22',today);
  const lat=r.find(x=>x.machineId==='m1'&&x.exerciseId==='lat-pd');assert.equal(lat.n,3);assert.equal(lat.first.weight,66);assert.equal(lat.last.weight,73);assert.equal(lat.status,'up');
  assert.ok(r.find(x=>x.machineId==='OTHER'&&x.status==='one'),'other machine is its own entry');
  const sm=r.find(x=>x.exerciseId==='smith');assert.equal(sm.n,4);assert.equal(sm.status,'stalled');assert.equal(sm.last.weight,20);
});
test('review counts sessions and flags dizziness, early end and back notes',()=>{
  const groupOf={'lat-pd':'back',smith:'traps',hammer:'biceps',row:'back'};
  const rv=buildReview(H,{today,perWeek:4,groupOf,nameOf:x=>x});
  assert.equal(rv.sessions,4);assert.equal(rv.planned,16);
  assert.equal(rv.flags.dizzy.length,1);assert.deepEqual(rv.flags.early,['2026-12-07']);assert.equal(rv.flags.pain.length,1);
  assert.ok(rv.tips.some(t=>/attendance|Consistency/i.test(t.title)));
  assert.equal(rv.volume.find(a=>a.key==='back').sets,12);assert.equal(rv.volume.find(a=>a.key==='arms').sets,1);
});
test('historical partial sessions are not counted as recorded sessions',()=>{
  const rv=buildReview([{...H[0],source:'historical-partial'}],{today});assert.equal(rv.sessions,0);assert.ok(rv.tips.some(t=>/No recorded sessions/.test(t.title)))});
test('two dizziness days escalate to a doctor tip',()=>{
  const h=[sess('2026-12-01','pull',[ex('a','m',[set(10,10,{dizziness:true})])]),sess('2026-12-07','pull',[ex('a','m',[set(10,10,{notes:'bit dizzy'})])])];
  const rv=buildReview(h,{today});assert.ok(rv.tips.some(t=>t.level==='act'&&/doctor/i.test(t.why)))});
test('due when never reviewed or 28 days passed',()=>{
  assert.equal(buildReview(H,{today}).due,true);
  assert.equal(buildReview(H,{today,lastReview:{date:'2026-12-10'}}).due,false);
  assert.equal(buildReview(H,{today,lastReview:{date:'2026-11-20'}}).due,true);
});

test('lighter weight for more reps is not a decline',()=>{
  const h=[sess('2026-12-01','pull',[ex('curl','c',[set(30,8)])]),sess('2026-12-08','pull',[ex('curl','c',[set(25,18)])])];
  const r=strengthChanges(h,'2026-11-22',today)[0];assert.equal(r.status,'up');
  const h2=[sess('2026-12-01','pull',[ex('curl','c',[set(30,8)])]),sess('2026-12-08','pull',[ex('curl','c',[set(25,10)])])];
  assert.equal(strengthChanges(h2,'2026-11-22',today)[0].status,'down')});
