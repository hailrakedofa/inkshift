import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readJSON} from '../src/json.mjs';
import {inspect, compare, report, MAX_UINT256} from '../src/typed.mjs';
import {examples, domainFields} from '../src/examples.mjs';

const parse = obj => inspect(JSON.stringify(obj));
const base = () => structuredClone(examples[0].a);
const check = (change, error) => {
  const raw = base();
  change(raw);
  assert.throws(() => parse(raw), error);
};
const sample = (type, value) => ({
  types: {T:[{name:'v', type}]}, primaryType:'T', domain:{}, message:{v:value}
});

test('canonical Ether Mail matches the EIP-712 reference digest', () => {
  const out = parse({
    types: {
      EIP712Domain: domainFields,
      Person:[{name:'name',type:'string'},{name:'wallet',type:'address'}],
      Mail:[{name:'from',type:'Person'},{name:'to',type:'Person'},{name:'contents',type:'string'}]
    },
    primaryType:'Mail',
    domain:{ name:'Ether Mail', version:'1', chainId:1, verifyingContract:'0xCcCCccccCCCCcCCCCCCcCcCccCcCCCcCcccccccC' },
    message: {
      from:{ name:'Cow',wallet:'0xCD2a3d9F938E13CD947Ec05AbC7FE734Df8DD826' },
      to:{name:'Bob',wallet:'0xbBbBBBBbbBBBbbbBbbBbbbbBBbBbbbbBbBbbBBbB'},contents:'Hello, Bob!'
    }
  });
  assert.equal(out.hashes.digest,'0xbe609aee343fb3c4b28e1df9e632fca64fcfaede20f02e86244efddf30957bd2');
  assert.equal(out.hashes.domainSeparator,'0xf2cee375fa42b42143804025fc449deafd50cc031ca257e0b194a650a912090f');
});
test('permit semantics require the exact field order and types', () => {
  assert.equal(parse(base()).permit,true);
  const x=base(); x.types.Permit.reverse();
  assert.equal(parse(x).permit,false);
  assert.equal(parse(examples[0].b).notes.length,1);
  const result=compare(parse(base()),parse(examples[0].b));
  assert.deepEqual(result.changes.map(r=>r.path),['message.spender','message.value','message.deadline']);
  assert.equal(result.request.payload.message.value,MAX_UINT256);
  assert.equal(result.equal,false);
});
test('each included demonstration differs and round-trips', () => {
  for (const demo of examples) {
    const result=compare(parse(demo.a),parse(demo.b));
    assert.ok(result.changes.length);
    const json=JSON.parse(JSON.stringify(report(result)));
    assert.deepEqual(parse(json.expected.payload).hashes,result.expected.hashes);
    assert.deepEqual(parse(json.request.payload).hashes,result.request.hashes);
  }
});
test('types and domain changes make independent differences', () => {
  let r=compare(parse(examples[1].a),parse(examples[1].b));
  assert.equal(r.changes[0].path,'domain.chainId');
  assert.equal(r.expected.hashes.messageHash,r.request.hashes.messageHash);
  r=compare(parse(examples[3].a),parse(examples[3].b));
  assert.deepEqual(r.changes.map(x=>x.path),['types.Item']);
  assert.notEqual(r.expected.hashes.typeHash,r.request.hashes.typeHash);
});
test('nested order distinguishes length, additions and invisible text', () => {
  const r=compare(parse(examples[2].a),parse(examples[2].b));
  assert.equal(r.changes.length,5);
  assert.deepEqual(r.changes.map(x=>x.status),['changed','changed','changed','added','added']);
  assert.equal(r.changes.at(-1).path,'message.items[2].quantity');
  assert.equal(r.changes[2].b.value,'North\u200b');
});
test('integer spelling, address casing and key order are not signed differences', () => {
  const x=base(); x.message.value='0x9502f900';
  x.message.owner='0x'+x.message.owner.slice(2).toUpperCase();
  x.message=Object.fromEntries(Object.entries(x.message).reverse());
  delete x.types.EIP712Domain;
  const r=compare(parse(base()),parse(x));
  assert.equal(r.equal,true);
  assert.deepEqual(r.changes,[]);
  assert.equal(r.request.inferred,true);
});
test('large JSON numeric literals survive without rounding', () => {
  const str=JSON.stringify(examples[0].b);
  const result=inspect(str.replace('"'+MAX_UINT256+'"',MAX_UINT256));
  assert.equal(result.hashes.digest,inspect(str).hashes.digest);
  assert.notEqual(result.hashes.digest,inspect(str.replace(MAX_UINT256,(BigInt(MAX_UINT256)-1n).toString())).hashes.digest);
});
test('no request means no pair or equality claim',()=>{
  assert.equal(compare(parse(base()),null).equal,null);
  assert.equal(compare(null,parse(base())).changes.length,0);
  assert.throws(()=>compare(null,null),/at least one/);
});
test('integers are bounded by width, decimals and exponents cannot sneak in',()=>{
  for (const type of ['uint8','uint16','uint32','uint128','uint256','int8','int256']) {
    const signed=type.startsWith('i'), max=1n<<BigInt(+type.replace(/\D/g,'')-Number(signed));
    const min=signed?-max:0n;
    for(const value of [min,max-1n]) parse(sample(type,value.toString()));
    for(const value of [min-1n,max]) assert.throws(()=>parse(sample(type,value.toString())),/range/);
  }
  for(const value of ['0.1','-0x10','1e3','0009','0x',' ',true,false,null,[]]) assert.throws(()=>parse(sample('uint256',value)));
  assert.throws(()=>readJSON('1.0'),/whole/);
  assert.throws(()=>readJSON('123e2'),/whole/);
});
test('byte arrays, bool and strings are not implicitly coerced',()=>{
  for (const [type,wrong] of [['bool','false'],['string',3],['bytes','0x123'],['bytes8','0xcafe'],['bytes4',3]]) assert.throws(()=>parse(sample(type,wrong)));
  assert.equal(parse(sample('bytes2','0xCAF0')).payload.message.v,'0xcaf0');
  parse(sample('bytes','0x'));
});
test('rejects bad checksum, truncated address, and ENS names',()=>{
  for(const value of ['0x1234','example.eth','0xcD2a3d9F938E13CD947Ec05AbC7FE734Df8DD826'])
    check(x=>x.message.owner=value,/address/);
});
test('fails closed on extra data and missing, shadowed or unknown types',()=>{
  check(x=>x.junk=0,/undeclared/);
  check(x=>x.message.extra='0',/undeclared/);
  check(x=>delete x.message.owner,/missing/);
  check(x=>x.primaryType='Lost',/primaryType/);
  check(x=>x.types.Permit.push(x.types.Permit[0]),/repeated/);
  check(x=>x.types.Permit[1].type='uint',/unsupported/);
  check(x=>x.types.Permit[1].type='Missing',/unsupported/);
  check(x=>x.types.address=[],/reserved/);
  check(x=>x.types.Unused=[],/unused/);
  check(x=>x.types.EIP712Domain.reverse(),/order/);
  check(x=>x.domain.secret='bad',/undeclared/);
});
test('prevents escaped-key duplicates and prototype confusion',()=>{
  for (const doc of ['{"a":1,"a":2}','{"v":{"a":1,"\\u0061":3}}']) assert.throws(()=>readJSON(doc),/Duplicate/);
  const value=readJSON('{"__proto__":{"polluted":true}}');
  assert.equal(Object.getPrototypeOf(value),null);
  assert.equal({}.polluted,undefined);
  const parsed=inspect('{"domain":{},"primaryType":"constructor","message":{"__proto__":0},"types":{"constructor":[{"name":"__proto__","type":"uint8"}]}}');
  assert.equal(parsed.payload.message.__proto__,'0');
});
test('validates arrays of arrays and tracks empty array types',()=>{
  parse(sample('int8[2][]',[[1,-2],[3,-4]]));
  assert.throws(()=>parse(sample('uint8[2][]',[[1]])),/expected/);
  const a=parse(sample('uint8[]',[])), b=parse(sample('uint32[]',[]));
  assert.equal(compare(a,b).changes[0].status,'retyped');
});
test('finite recursive structures are supported',()=>{
  const n=sample('T[]',[{v:[]}]);
  assert.notEqual(parse(n).hashes.digest,parse(sample('T[]',[])).hashes.digest);
});
test('rejects malformed JSON, excessive data, depth and invalid UTF-16',()=>{
  for (const doc of ['{','{}1','[1,]','{"v":00}','false,','"{','"\\uDEAD"','{"x":"\n"}','// a']) assert.throws(()=>readJSON(doc));
  assert.throws(()=>readJSON('['.repeat(40)+']'.repeat(40)),/deep/);
  assert.throws(()=>readJSON(' '.repeat(131073)),/128/);
  assert.throws(()=>parse(sample('uint8[]',Array(513).fill(1))),/512/);
  assert.equal(readJSON('\uFEFF"🐦"'),'🐦');
});
