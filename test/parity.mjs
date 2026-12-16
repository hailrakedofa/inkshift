// A second implementation, not shipped in the one-file app.
import assert from 'node:assert/strict';
import {TypedDataEncoder} from 'ethers';
import {inspect} from '../src/typed.mjs';
import {examples} from '../src/examples.mjs';
let seed=0x1a2b3c4d, count=0;
function rnd() { seed=(Math.imul(seed,1664525)+1013904223)>>>0; return seed; }
function hex(n) { return '0x'+Array.from({length:n},()=> (rnd()>>>24).toString(16).padStart(2,'0')).join(''); }
function check(d) {
  const {EIP712Domain, ...types}=d.types;
  const enc=TypedDataEncoder.from(types);
  const {hashes}=inspect(JSON.stringify(d));
  assert.equal(hashes.digest, TypedDataEncoder.hash(d.domain,types,d.message));
  assert.equal(hashes.domainSeparator,TypedDataEncoder.hashDomain(d.domain));
  assert.equal(hashes.messageHash,enc.hash(d.message));
  count++;
}
for (const {a,b} of examples) { check(a); check(b); }
for (let i=0;i<512;i++) {
  const width=(rnd()%32+1)*8, size=rnd()%32+1;
  const domain={};
  if(i&1)domain.name='Sample '+i;
  if(i&2)domain.version=String(i%3);
  if(i&4)domain.chainId=rnd();
  if(i&8)domain.salt=hex(32);
  if(i&16)domain.verifyingContract=hex(20);
  const types={
    Record:[{name:'proof',type:'bytes'},{name:'actors',type:'User[]'},{name:'leaf',type:'Data'},{name:'flags',type:'bool[][2]'}],
    Data:[{name:'label',type:'string'},{name:'delta',type:'int'+width},{name:'tag',type:'bytes'+size}],
    User:[{name:'who',type:'address'},{name:'ids',type:'uint256[2]'},{name:'note',type:'Data'}]
  };
  const data=()=>({label:['🪶','a\u0300','','North\u200b'][rnd()%4],delta:BigInt.asIntN(width,BigInt(hex(32))).toString(),tag:hex(size)});
  const message={proof:hex(i%35),actors:Array.from({length:i%4},()=>({who:hex(20),ids:[hex(32),hex(32)],note:data()})),leaf:data(),flags:[[true,!!(i%2)],[]]};
  check({domain,types,primaryType:'Record',message});
}
console.log(count+' deterministic comparisons with ethers: digest, domain separator and message hash all matched.');
