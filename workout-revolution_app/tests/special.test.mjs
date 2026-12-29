import test from 'node:test';import assert from 'node:assert/strict';
import {PROGRAM,SPECIAL_ORDER} from '../data/seed.js';
test('special sessions only reuse normal exercises and keep their machine ids',()=>{const base=new Map();for(const t of ['push','pull','legs','focus'])for(const e of [...PROGRAM[t].exercises,...(PROGRAM[t].bonus||[])])base.set(e.id,e);
 assert.ok(SPECIAL_ORDER.length>=4);for(const t of SPECIAL_ORDER){const p=PROGRAM[t];assert.ok(p.special&&p.label&&p.exercises.length);for(const e of p.exercises){const b=base.get(e.id);assert.ok(b,e.id);assert.equal(e.machineId,b.machineId);assert.ok(e.sets.length>=1&&e.sets.length<=b.sets.length)}}});
test('no special session uses the incline curl or back extension unless it is the normal legs day',()=>{for(const t of SPECIAL_ORDER){const ids=PROGRAM[t].exercises.map(e=>e.id);assert.ok(!ids.includes('incline-curl'));assert.ok(!ids.includes('back-extension'))}});

test('effort rule: biceps curls end 1 short / to failure, the incline curl never goes to failure, light day stays 2+ short',()=>{
 const all=[...PROGRAM.pull.exercises,...PROGRAM.pull.bonus,...PROGRAM.focus.exercises];
 for(const id of ['spider-db','preacher-db','hammer-db']){const e=all.find(x=>x.id===id);assert.equal(e.sets.at(-1).rir,0,id);assert.ok(e.sets.slice(0,-1).every(s=>s.rir===1),id)}
 assert.ok(all.find(x=>x.id==='incline-curl').sets.every(s=>s.rir===1));
 for(const e of PROGRAM.light.exercises)assert.ok(e.sets.every(s=>s.rir>=2),e.id)});
test('Pull day is spider + incline + hammer; preacher and the 3/7 curl are the optional swaps',()=>{
 const ids=PROGRAM.pull.exercises.map(e=>e.id);assert.ok(ids.indexOf('spider-db')>-1&&ids.indexOf('spider-db')<ids.indexOf('incline-curl')&&ids.indexOf('incline-curl')<ids.indexOf('hammer-db'));
 assert.ok(!ids.includes('preacher-db'));assert.deepEqual(PROGRAM.pull.bonus.map(e=>e.id),['preacher-db','curl-37'])});
test('3/7 curl: ten mini-sets 3-4-5-6-7 twice, 15 s gaps, 150 s between rounds, own machine id',()=>{
 const c=PROGRAM.pull.bonus.find(e=>e.id==='curl-37');assert.equal(c.sets.length,10);assert.deepEqual(c.sets.map(s=>s.repMin),[3,4,5,6,7,3,4,5,6,7]);assert.ok(c.sets.every(s=>s.repMin===s.repMax));
 assert.deepEqual(c.sets.map(s=>s.rest),[15,15,15,15,150,15,15,15,15,90]);assert.ok(c.fixedReps);assert.notEqual(c.machineId,'spider-bench')});
