import test from 'node:test';import assert from 'node:assert/strict';
import {FOODS,foodMatches,getFood} from '../lib/nutrition.js';
test('typing a food finds it by name or everyday synonym',()=>{const hit=q=>FOODS.filter(f=>foodMatches(f,q)).map(f=>f.id);
 assert.ok(hit('bread').includes('bread'));assert.ok(hit('sandwich').includes('bread'));assert.ok(hit('burger').includes('burger'));assert.ok(hit('alcohol').includes('beer'));
 assert.equal(hit('').length,FOODS.length);assert.deepEqual(hit('zzzz'),[])});
test('new everyday foods have sane numbers',()=>{for(const id of ['bread','burger','pizza','fries','beer','wine'])assert.ok(getFood(id).kcal>0)});
