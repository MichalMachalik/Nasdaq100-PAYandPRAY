import test from 'node:test';
import assert from 'node:assert/strict';
import { newsTimestamp, newsImportance, euNewsImportance, rankNews, newsAdjustedScore, trustedNewsUrl, pragueTimestamp } from '../frontend/js/news.js';
import { newestArchive } from '../frontend/js/history.js';
import { downsideTerminalPct } from '../frontend/js/indicators.js';

const now=Date.parse('2026-12-02T21:10:00Z');
const fixture={title:'GLE: odkoupí vlastní akcie a zruší je.',eventKey:'gle',source:'Reuters',
  url:'https://www.reuters.com/fixture',publishedAtPrague:'02. 12. 2026, 18:09',publicationTimeVerified:true,
  ndxRelevant:true,euRelevant:true,importanceScore:90};
test('shared strict validation, source and expiry',()=>{
  const bad={...fixture,eventKey:'github',url:'https://raw.githubusercontent.com/a/b'};
  const future={...fixture,eventKey:'future',url:'https://reuters.com/future',publishedAtPrague:'03. 12. 2026, 18:09'};
  for(const importance of [newsImportance,euNewsImportance]){
    assert.equal(rankNews([fixture,bad,future,fixture],10,importance,now).length,1);
    assert.equal(importance({...fixture,ndxRelevant:false,euRelevant:false}),-1);
  }
  assert.equal(trustedNewsUrl('https://reuters.com.evil.example/a','Reuters'),false);
  assert.equal(trustedNewsUrl('https://kfgo.com/a','Reuters (KFGO)'),true);
  assert.equal(newsAdjustedScore(100,86400000),61);
});
test('UTC versus ambiguous Prague time',()=>{
  assert.equal(newsTimestamp({...fixture,publishedAtUtc:'2026-12-02T17:09:00Z'}),Date.parse('2026-12-02T17:09:00Z'));
  assert.ok(Number.isNaN(newsTimestamp({...fixture,publishedAtUtc:'2026-12-02T18:09:00Z'})));
  assert.ok(Number.isNaN(pragueTimestamp('25. 10. 2026 02:30')));
  assert.equal(pragueTimestamp('25. 10. 2026 02:30 CET')-pragueTimestamp('25. 10. 2026 02:30 CEST'),3600000);
});
test('newest history first regardless of storage order',()=>{
  const old={time:'23. 11. 2026 20:08 CET'},recent={time:'02. 12. 2026 22:00 CET'};
  assert.deepEqual(newestArchive([recent,old,recent]),[recent,old]);
});
test('risk formula parity with reference fixture',()=>{
  assert.ok(Math.abs(downsideTerminalPct(45.25,1)-9.2114554973)<1e-8);
  assert.ok(Math.abs(downsideTerminalPct(45.25,3)-16.3223138506)<1e-8);
});
