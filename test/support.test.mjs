import {test} from 'node:test';
import assert from 'node:assert/strict';
import metadata from '../package.json' with {type:'json'};
import {comparisonSupport,editorSupport} from '../src/support.mjs';
import {inspect} from '../src/typed.mjs';
import {JSONReadError} from '../src/json.mjs';

const envelope={format:'inkshift-support/v1',app:'Inkshift',version:metadata.version};

test('comparison diagnostics permit only coarse buckets',()=>{
  for(const [count,bucket] of [[0,'none'],[1,'1-5'],[5,'1-5'],[6,'6+'],[512,'6+']]) {
    assert.deepEqual(comparisonSupport(2,count),{...envelope,stage:'result',inputMode:'comparison',changedRows:bucket});
  }
  assert.deepEqual(comparisonSupport(1,0),{...envelope,stage:'result',inputMode:'single'});
});
test('editor emits only fixed distinct codes in stable order, never objects or text',()=>{
  const trap={toJSON(){throw Error('Reject this object without serialization');}};
  assert.deepEqual(editorSupport(trap,'FILE_READ secret/path'),{...envelope,stage:'input',codes:['NOT_VALIDATED']});
  assert.deepEqual(editorSupport('INVALID_TYPED_DATA','INVALID_JSON'),{...envelope,stage:'input',codes:['INVALID_JSON','INVALID_TYPED_DATA']});
  assert.deepEqual(editorSupport('FILE_LIMIT','FILE_LIMIT'),{...envelope,stage:'input',codes:['FILE_LIMIT']});
});
test('JSON errors have a distinct class, preserving useful local messages',()=>{
  assert.throws(()=>inspect('{"secret":0,"secret":1}'),err=>err instanceof JSONReadError && /Duplicate JSON property "secret"/.test(err.message));
  assert.throws(()=>inspect(' '.repeat(131073)),JSONReadError);
  assert.throws(()=>inspect('{}'),err=>!(err instanceof JSONReadError)&&/missing types/.test(err.message));
});
