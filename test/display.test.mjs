import {test} from 'node:test';
import assert from 'node:assert/strict';
import {inspect, compare} from '../src/typed.mjs';
import {examples} from '../src/examples.mjs';
import {positions,describePositions,spans,markup,visible,rawText,dateText,shortText,explanation,escape} from '../src/display.mjs';

test('hex position ruler ignores 0x and counts from one',()=>{
  const a=examples[0].a.message.spender,b=examples[0].b.message.spender;
  assert.deepEqual(positions(a,b),[19,20]);
  assert.equal(describePositions(positions(a,b)),'Digits 19–20 differ');
  assert.equal(describePositions(positions(a,a)),'Same address');
  assert.equal(describePositions(positions(a,a.slice(0,-1)+'f')),'Digit 40 differs');
  assert.equal(describePositions([1,10]),'Digits 1, 10 differ');
});
test('spans do not split surrogate pairs or drop inserted or removed content',()=>{
  for(const [a,b] of [['🍕🍔','🍕🍦'],['🪶a🪶','🪶🪶'],['','abc'],['abc',''],['same','same'],['','']]){
    const pair=spans(a,b);
    assert.deepEqual(pair.map(span=>span.join('')),[a,b]);
    for(const span of pair.flat()) assert.ok(!/[\uD800-\uDFFF]/u.test(span));
  }
});
test('rendering escapes markup on both sides of the diff',()=>{
  assert.equal(escape('<b a="1">&</b>'),'&lt;b a=&quot;1&quot;&gt;&amp;&lt;/b&gt;');
  assert.equal(markup(['<','&','>']),'&lt;<mark>&amp;</mark>&gt;');
  const t=markup(spans('a'.repeat(200)+'<'+'b'.repeat(200),'a'.repeat(200)+'!'+'b'.repeat(200))[0],true);
  assert.ok(t.includes('…')&&t.includes('<mark>&lt;</mark>'));
});
test('invisible characters are distinguishable from literal escape sequences',()=>{
  const str=value=>rawText({value,type:'string'});
  assert.notEqual(str('\u200B'),str('\\u200b'));
  for(const c of ['\u202e','\u2069','\u200b','\u00a0','\ufeff','\u2029']) assert.ok(visible(c).startsWith('\\u'));
});
test('permit-specific labels require an exact schema',()=>{
  const r=compare(inspect(JSON.stringify(examples[0].a)),inspect(JSON.stringify(examples[0].b)));
  assert.equal(shortText(r.request,'message.value',r.changes[1].b),'Max uint256');
  assert.equal(shortText(r.expected,'message.value',r.changes[1].a),'2,500,000,000');
  assert.equal(dateText(r.changes[2].b.value),'2035-01-01 00:00:00 UTC');
  assert.equal(dateText('0'),'1970-01-01 00:00:00 UTC');
  assert.equal(dateText('253402300800'),'Beyond year 9999');
  assert.match(explanation(r.changes[2],r),/submission cutoff/);
  assert.doesNotMatch(explanation(r.changes[2],{...r,request:{permit:false}}),/cutoff/);
});
