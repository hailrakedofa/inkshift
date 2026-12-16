import { keccak_256 as hash } from '@noble/hashes/sha3.js';
import { bytesToHex, hexToBytes, utf8ToBytes, concatBytes } from '@noble/hashes/utils.js';
import { readJSON } from './json.mjs';

const DOMAIN = 'EIP712Domain';
const DOMAIN_FIELDS = [
  ['name', 'string'], ['version', 'string'], ['chainId', 'uint256'],
  ['verifyingContract', 'address'], ['salt', 'bytes32']
];
const PERMIT = 'Permit(address owner,address spender,uint256 value,uint256 nonce,uint256 deadline)';
export const MAX_UINT256 = ((1n << 256n) - 1n).toString();
const MAX_LEAVES = 512;
const id = /^[A-Za-z_$][A-Za-z0-9_$]{0,63}$/;
const baseOf = name => name.split('[', 1)[0];
const hex = bytes => '0x' + bytesToHex(bytes);
const hashString = str => hash(utf8ToBytes(str));
const packedHash = bytes => hash(concatBytes(...bytes));
const word = n => hexToBytes(BigInt.asUintN(256, n).toString(16).padStart(64, '0'));
const assert = (ok, reason) => { if (!ok) throw Error(reason); };
const record = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const own = (obj, key) => Object.hasOwn(obj, key);

function exactKeys(obj, keys, path) {
  assert(record(obj), path + ': expected an object.');
  for (const key of keys) assert(own(obj, key), path + ': missing ' + key + '.');
  for (const key of Object.keys(obj)) {
    assert(keys.includes(key), path + ': undeclared property ' + JSON.stringify(key.slice(0, 64)) + '.');
  }
}

function atomic(type) {
  if (['bool', 'address', 'string', 'bytes'].includes(type)) return true;
  if (/^bytes([1-9]|[12]\d|3[0-2])$/.test(type)) return true;
  const n = type.match(/^u?int([1-9][0-9]{0,2})$/);
  return !!n && +n[1] <= 256 && +n[1] % 8 === 0;
}

function schema(input) {
  const { types, primaryType, domain } = input;
  assert(record(types), 'types: expected an object.');
  assert(record(domain), 'domain: expected an object.');
  const fields = DOMAIN_FIELDS.filter(([name]) => own(domain, name)).map(([name, type]) => ({ name, type }));
  exactKeys(domain, fields.map(f => f.name), 'domain');
  const inferred = !own(types, DOMAIN);
  if (inferred) types[DOMAIN] = fields;
  const names = Object.keys(types);
  assert(names.length <= 64, 'Use at most 64 types including the domain.');
  assert(typeof primaryType === 'string' && primaryType !== DOMAIN && own(types, primaryType), 'primaryType: expected a declared message type.');
  let count = 0;
  for (const name of names) {
    assert(id.test(name) && !atomic(name) && !/^(?:u?int|bytes)\d*$/.test(name), 'Invalid or reserved struct name.');
    const list = types[name];
    assert(Array.isArray(list) && (count += list.length) <= 256, 'Use arrays with at most 256 declared fields in total.');
    const seen = new Set();
    for (const f of list) {
      exactKeys(f, ['name', 'type'], 'types.' + name);
      const path = 'types.' + name;
      assert(typeof f.name === 'string' && id.test(f.name) && !seen.has(f.name), path + ': invalid or repeated field name.');
      seen.add(f.name);
      assert(typeof f.type === 'string' && f.type.length <= 120 &&
        /^[A-Za-z_$][\w$]{0,63}(?:\[(?:[1-9]\d{0,2})?\]){0,8}$/.test(f.type), path + ': invalid type or array dimensions.');
      const base = baseOf(f.type);
      assert(atomic(base) || (base !== DOMAIN && own(types, base)), `${path}.${f.name}: unsupported type ${base}.`);
    }
  }
  assert(types[DOMAIN].length === fields.length &&
    fields.every((f, i) => types[DOMAIN][i].name === f.name && types[DOMAIN][i].type === f.type),
    'EIP712Domain must match the supplied fields in this order: name, version, chainId, verifyingContract, salt.');
  const dependencies = name => {
    const set = new Set();
    function visit(n) {
      if (!own(types, n) || set.has(n)) return;
      set.add(n);
      for (const f of types[n]) visit(baseOf(f.type));
    }
    visit(name);
    set.delete(name);
    return [...set].sort();
  };
  const ordered = [DOMAIN, primaryType, ...dependencies(primaryType)];
  assert(ordered.length === names.length, 'Remove any unused struct declarations.');
  const declarations = new Map(ordered.map(n => [n, n + '(' + types[n].map(f => f.type + ' ' + f.name).join(',') + ')']));
  const typeHashes = new Map();
  function typeHash(name) {
    if (!typeHashes.has(name)) {
      const encoding = [name, ...dependencies(name)].map(n => declarations.get(n)).join('');
      typeHashes.set(name, hashString(encoding));
    }
    return typeHashes.get(name);
  }
  return { inferred, declarations, typeHash };
}

function address(value, path) {
  assert(typeof value === 'string' && /^0x[\da-fA-F]{40}$/.test(value), path + ': expected a 20-byte address starting with 0x.');
  const raw = value.slice(2), lower = raw.toLowerCase();
  if (raw !== lower && raw !== raw.toUpperCase()) {
    const bits = bytesToHex(hashString(lower));
    const checked = [...lower].map((c, i) => parseInt(bits[i], 16) > 7 ? c.toUpperCase() : c).join('');
    assert(checked === raw, path + ': mixed-case address fails its EIP-55 checksum.');
  }
  return '0x' + lower;
}

function integer(value, type, path) {
  assert(typeof value === 'bigint' || (typeof value === 'string' && value.length <= 79 &&
    /^(?:-?(?:0|[1-9]\d*)|0x[\da-fA-F]{1,64})$/.test(value)), path + ': use a decimal integer or unsigned 0x integer.');
  const n = BigInt(value);
  const bits = BigInt(type.replace(/^u?int/, '')), signed = type.startsWith('int');
  const limit = 1n << (signed ? bits - 1n : bits);
  assert(n >= (signed ? -limit : 0n) && n < limit, path + ': out of range for ' + type + '.');
  return n;
}

function atom(type, value, path) {
  if (type === 'address') {
    const normalized = address(value, path);
    return [normalized, word(BigInt(normalized))];
  }
  if (type === 'bool') {
    assert(typeof value === 'boolean', path + ': expected true or false.');
    return [value, word(value ? 1n : 0n)];
  }
  if (type === 'string') {
    assert(typeof value === 'string', path + ': expected a string.');
    return [value, hashString(value)];
  }
  if (type.startsWith('bytes')) {
    assert(typeof value === 'string' && /^0x(?:[\da-fA-F]{2})*$/.test(value), path + ': expected even-length hex bytes starting with 0x.');
    const bytes = hexToBytes(value.slice(2));
    if (type === 'bytes') return [hex(bytes), hash(bytes)];
    assert(bytes.length === +type.slice(5), path + ': expected exactly ' + type.slice(5) + ' bytes.');
    const out = new Uint8Array(32);
    out.set(bytes);
    return [hex(bytes), out];
  }
  const n = integer(value, type, path);
  return [n.toString(), word(n)];
}

// Return canonical data as well as the same 32-byte words that feed the digest.
// Never compare formatted UI strings or object key order.
export function inspect(text) {
  const input = readJSON(text);
  exactKeys(input, ['types', 'primaryType', 'domain', 'message'], 'Typed data');
  const { types, primaryType } = input;
  const { inferred, declarations, typeHash } = schema(input);
  const rows = new Map();
  function add(path, type, value) {
    assert(rows.size < MAX_LEAVES, 'Use at most 512 values including array lengths and schemas.');
    rows.set(path, { type, value: String(value) });
  }
  let steps = 0;
  function encode(type, source, path, depth) {
    assert(depth <= 24 && ++steps <= 2048, 'Value nesting or complexity limit reached.');
    const dimension = type.match(/\[(\d*)\]$/);
    if (dimension) {
      assert(Array.isArray(source) && (!dimension[1] || source.length === +dimension[1]), path + ': expected ' + type + '.');
      add(path + '.length', type, source.length);
      const words = [], normalized = [];
      source.forEach((child, i) => {
        const [value, bytes] = encode(type.slice(0, dimension.index), child, path + '[' + i + ']', depth + 1);
        normalized.push(value); words.push(bytes);
      });
      return [normalized, packedHash(words)];
    }
    if (own(types, type)) {
      const fields = types[type];
      exactKeys(source, fields.map(f => f.name), path);
      const words = [typeHash(type)], normalized = Object.create(null);
      for (const f of fields) {
        const [value, bytes] = encode(f.type, source[f.name], path + '.' + f.name, depth + 1);
        normalized[f.name] = value; words.push(bytes);
      }
      return [normalized, packedHash(words)];
    }
    const [value, bytes] = atom(type, source, path);
    add(path, type, value);
    return [value, bytes];
  }
  const [domain, separator] = encode(DOMAIN, input.domain, 'domain', 0);
  const [message, structure] = encode(primaryType, input.message, 'message', 0);
  add('primaryType', 'type', primaryType);
  for (const [name, spec] of declarations) add('types.' + name, 'schema', spec);
  const hashes = {
    digest: hex(packedHash([Uint8Array.of(0x19, 0x01), separator, structure])),
    domainSeparator: hex(separator),
    messageHash: hex(structure),
    typeHash: hex(typeHash(primaryType))
  };
  const payload = { types, primaryType, domain, message };
  const permit = declarations.get(primaryType) === PERMIT;
  const notes = [];
  if (!own(domain, 'chainId')) notes.push('No chain ID in this domain.');
  if (!own(domain, 'verifyingContract')) notes.push('No verifying contract in this domain.');
  if (inferred) notes.push('Domain type inferred from standard fields.');
  if (permit && message.value === MAX_UINT256) notes.push('Allowance is the maximum uint256.');
  if (permit && BigInt(message.owner) === 0n) notes.push('ERC-2612 excludes a zero owner.');
  return { payload, inferred, permit, rows, hashes, notes };
}

export function compare(expected, request) {
  if (!expected && !request) throw Error('Enter at least one typed-data object.');
  const pair = !!expected && !!request;
  const paths = new Set([...(expected?.rows.keys() ?? []), ...(request?.rows.keys() ?? [])]);
  const rows = Array.from(paths, path => {
    const a = expected?.rows.get(path), b = request?.rows.get(path);
    const status = !pair ? 'present' : !a ? 'added' : !b ? 'removed' :
      a.type !== b.type ? 'retyped' : a.value !== b.value ? 'changed' : 'same';
    return { path, a, b, status };
  });
  const changes = rows.filter(r => !['same', 'present'].includes(r.status));
  return { expected, request, rows, changes, pair, equal: pair ? expected.hashes.digest === request.hashes.digest : null };
}

export function report(result) {
  const side = input => input ? {
    hashes: input.hashes, domainTypeInferred: input.inferred,
    erc2612Shape: input.permit, notes: input.notes, payload: input.payload
  } : null;
  return {
    format: 'inkshift/v1', scope: 'Normalized EIP-712 inputs, not signature or contract verification.',
    expected: side(result.expected), request: side(result.request),
    digestsEqual: result.equal, changes: result.changes
  };
}
