import test from 'node:test';import assert from 'node:assert/strict';
import {PROGRAM,SPECIAL_ORDER} from '../data/seed.js';
test('special sessions only reuse normal exercises and keep their machine ids',()=>{const base=new Map();for(const t of ['push','pull','legs','focus'])for(const e of [...PROGRAM[t].exercises,...(PROGRAM[t].bonus||[])])base.set(e.id,e);
 assert.ok(SPECIAL_ORDER.length>=4);for(const t of SPECIAL_ORDER){const p=PROGRAM[t];assert.ok(p.special&&p.label&&p.exercises.length);for(const e of p.exercises){const b=base.get(e.id);assert.ok(b,e.id);assert.equal(e.machineId,b.machineId);assert.ok(e.sets.length>=1&&e.sets.length<=b.sets.length)}}});
test('no special session uses the incline curl or back extension unless it is the normal legs day',()=>{for(const t of SPECIAL_ORDER){const ids=PROGRAM[t].exercises.map(e=>e.id);assert.ok(!ids.includes('incline-curl'));assert.ok(!ids.includes('back-extension'))}});
