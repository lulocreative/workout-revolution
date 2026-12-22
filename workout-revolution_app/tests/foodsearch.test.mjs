import test from 'node:test';import assert from 'node:assert/strict';
import {FOODS,foodMatches,getFood,mealFromItems} from '../lib/nutrition.js';
test('typing a food finds it by name or everyday synonym',()=>{const hit=q=>FOODS.filter(f=>foodMatches(f,q)).map(f=>f.id);
 assert.ok(hit('bread').includes('bread'));assert.ok(hit('sandwich').includes('bread'));assert.ok(hit('burger').includes('burger'));assert.ok(hit('alcohol').includes('beer'));
 assert.equal(hit('').length,FOODS.length);assert.deepEqual(hit('zzzz'),[])});
test('new everyday foods have sane numbers',()=>{for(const id of ['bread','burger','pizza','fries','beer','wine'])assert.ok(getFood(id).kcal>0)});
test('small spoon portions of skyr and cottage cheese exist for dessert logging',()=>{const m=mealFromItems([{foodId:'skyr-spoon',qty:2},{foodId:'cottage-spoon',qty:2}]);assert.ok(m.nutrition.proteinG>=11&&m.nutrition.proteinG<=14);assert.ok(m.nutrition.kcal<120)});
