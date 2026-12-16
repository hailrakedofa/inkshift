import { MAX_UINT256 } from './typed.mjs';

// Only render interpolated input through escape(). JSON spelling also distinguishes
// an actual control character from a literal backslash in a string value.
export const escape = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
export const visible = s => s.replace(/[\p{Cf}\p{Zl}\p{Zp}\x7f-\x9f\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000\ufe00-\ufe0f]/gu,
  c => c.length === 1 ? '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0') : '\\u{' + c.codePointAt(0).toString(16) + '}');
export const rawText = cell => cell.type === 'string' ? visible(JSON.stringify(cell.value)) : cell.value;
export const grouped = text => text.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
export function dateText(value) {
  const n = BigInt(value);
  if (n > 253402300799n) return 'Beyond year 9999';
  return new Date(Number(n) * 1000).toISOString().slice(0,19).replace('T',' ') + ' UTC';
}
export function spans(left, right) {
  if (left === right) return [[left,'',''], [right,'','']];
  const a=Array.from(left), b=Array.from(right), min=Math.min(a.length,b.length);
  let head=0, tail=0;
  while(head<min && a[head]===b[head]) head++;
  while(tail<min-head && a[a.length-1-tail]===b[b.length-1-tail]) tail++;
  return [a,b].map(arr=>[arr.slice(0,head).join(''),arr.slice(head,arr.length-tail).join(''),arr.slice(arr.length-tail).join('')]);
}
export function markup([start, middle, end], short=false) {
  if (short && start.length+middle.length+end.length > 48) {
    if (!middle) return escape((start+end).slice(0,22)+'…'+(start+end).slice(-14));
    if (start.length>14) start='…'+start.slice(-13);
    if (end.length>12) end=end.slice(0,11)+'…';
    if (middle.length>22) middle=middle.slice(0,11)+'…'+middle.slice(-10);
  }
  return escape(start)+(middle?'<mark>'+escape(middle)+'</mark>':'')+escape(end);
}
export function positions(a,b) {
  return Array.from(a.slice(2)).flatMap((digit,i)=>digit===b[i+2]?[]:[i+1]);
}
export function describePositions(diff) {
  if(!diff.length) return 'Same address';
  if(diff.length===1) return 'Digit '+diff[0]+' differs';
  if(diff.length<=6) {
    const last = diff[diff.length-1];
    const range = last-diff[0]===diff.length-1;
    return 'Digits '+(range?diff[0]+'–'+last:diff.join(', '))+' differ';
  }
  return diff.length+' of 40 digits differ';
}
export function shortText(side, path, cell) {
  if(!cell) return 'Not present';
  if(side?.permit && path==='message.deadline') return dateText(cell.value);
  if(side?.permit && path==='message.value' && cell.value===MAX_UINT256) return 'Max uint256';
  if(/^u?int\d+$/.test(cell.type) && path!=='domain.chainId') return grouped(cell.value);
  return rawText(cell);
}
export function insight(cell, side, path) {
  if(!cell || !side) return '';
  if(side.permit && path==='message.deadline') return dateText(cell.value);
  if(side.permit && path==='message.value') return cell.value===MAX_UINT256?'Max uint256':grouped(cell.value)+' raw units';
  if(side.permit && path==='message.nonce') return 'Permit nonce';
  if(path==='domain.chainId') return 'Chain ID';
  if(cell.type==='string') return new TextEncoder().encode(cell.value).length+' UTF-8 bytes';
  return '';
}
export function explanation(row, result) {
  const path=row.path;
  const permit=[result.expected,result.request].filter(Boolean).every(s=>s.permit);
  if(permit && path==='message.spender') return 'The spender would receive the allowance. Check all 40 digits, not just the ends.';
  if(permit && path==='message.value') return 'Allowance in raw token units. No token decimals are assumed.';
  if(permit && path==='message.owner') return 'The owner is the account that would grant the allowance.';
  if(permit && path==='message.deadline') return 'This is the submission cutoff, not when the allowance would expire.';
  if(permit && path==='message.nonce') return 'A permit submitted on-chain would need the owner’s current nonce. No chain lookup was made.';
  if(path==='domain.chainId') return 'The chain ID is part of the domain. The same message on a different chain can produce a different digest.';
  if(path==='domain.verifyingContract') return 'This address identifies the stated verifier. Its code and identity are not checked here.';
  if(path==='domain.name') return 'A domain name is supplied by the request. It does not authenticate a website.';
  if(path==='primaryType'||path.startsWith('types.')) return 'Field order and declared types affect the digest even when values stay the same.';
  if(path.endsWith('.length')&&[row.a,row.b].some(c=>c?.type.endsWith(']'))) return 'Arrays are compared in order. Adding or removing an element can also shift other entries.';
  if(path.startsWith('hashes.')) return ({
    'hashes.digest':'Keccak-256 of 0x1901, the domain separator and the message hash. No signature is checked.',
    'hashes.domainSeparator':'The hash of the EIP-712 domain struct, including its declared type.',
    'hashes.messageHash':'The struct hash of the typed message, excluding the domain.',
    'hashes.typeHash':'Keccak-256 of the primary type declaration and its sorted referenced declarations.'
  })[path];
  if([row.a,row.b].some(c=>c?.type==='string')) return 'Text is hashed as UTF-8. Quotes and escapes reveal whitespace and invisible formatting.';
  if([row.a,row.b].some(c=>c?.type==='address')) return 'Address digits are shown in lowercase. Check every digit, including the middle.';
  return 'Values are compared after EIP-712 normalization. The contract determines how they are used.';
}
