import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dailyQueue } from './study.js';
test('daily limits count new cards, preserve due reviews and reset at local midnight', () => {
  const cards = ['a', 'b', 'c', 'd'].map((id) => ({ id }));
  const now = new Date(2026, 1, 1, 20);
  const history = { a: { introduced: +now, dueAt: +now + 86400000 }, b: { dueAt: +now - 1 } };
  assert.deepEqual(dailyQueue(cards, history, 1, now), [cards[1]]);
  assert.deepEqual(dailyQueue(cards, history, 1, new Date(2026, 1, 2, 0)), cards.slice(1, 3));
});

import { offlineSnapshot } from './offline.js'
test('offline storage keeps owned sets by default, explicit downloads and outstanding edits',()=>{
 const mine={id:'mine',kind:'set',mine:true}
 const shared={id:'shared',kind:'set',mine:false}
 const s={items:[mine,shared],pending:[],failed:[]}
 assert.deepEqual(offlineSnapshot(s,{}).items,[mine])
 assert.deepEqual(offlineSnapshot(s,{mine:false,shared:true}).items,[shared])
 s.pending.push({item:mine})
 assert.deepEqual(offlineSnapshot(s,{mine:false}).items,[mine])
})
