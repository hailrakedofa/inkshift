// The ordinary JSON.parse would accept duplicate keys and round large integers.
// Parse a bounded subset: integers stay exact all the way to the typed encoder.
export const MAX_TEXT = 131072;
export class JSONReadError extends Error {}

export function readJSON(text) {
  if (typeof text !== 'string' || text.length > MAX_TEXT) throw new JSONReadError('Use a JSON object up to 128 Ki characters.');
  let i = text.startsWith('\ufeff') ? 1 : 0, tokens = 0;
  function fail(message) {
    const prefix = text.slice(0, i);
    throw new JSONReadError(`${message} (line ${prefix.split('\n').length}, column ${i - prefix.lastIndexOf('\n')}).`);
  }
  function skip() {
    while (' \r\n\t'.includes(text[i]) && i < text.length) i++;
  }
  const stringToken = /"(?:[^"\\\x00-\x1f]|\\(?:["\\/bfnrt]|u[\da-fA-F]{4}))*"/y;
  function readString() {
    stringToken.lastIndex = i;
    const match = stringToken.exec(text);
    if (!match) fail('Expected a quoted JSON string');
    i = stringToken.lastIndex;
    const value = JSON.parse(match[0]);
    if (/[\uD800-\uDFFF]/u.test(value)) fail('Unpaired Unicode surrogate');
    return value;
  }
  const literal = /true|false|null|-?(?:0|[1-9][0-9]*)/y;
  function parse(depth) {
    if (depth > 32 || ++tokens > 8192) fail('This document is too deep or complex');
    skip();
    if (text[i] === '"') return readString();
    if (text[i] === '{' || text[i] === '[') {
      const array = text[i++] === '[', end = array ? ']' : '}';
      const out = array ? [] : Object.create(null);
      skip();
      if (text[i] !== end) {
        for (;;) {
          if (array) out.push(parse(depth + 1));
          else {
            skip();
            const k = readString();
            if (Object.hasOwn(out, k)) fail('Duplicate JSON property ' + JSON.stringify(k.slice(0, 64)));
            skip();
            if (text[i++] !== ':') fail('Expected a colon');
            out[k] = parse(depth + 1);
          }
          skip();
          if (text[i] !== ',') break;
          i++;
        }
      }
      if (text[i] !== end) fail(`Expected a comma or ${end}`);
      i++;
      return out;
    }
    literal.lastIndex = i;
    const match = literal.exec(text);
    if (!match) fail('Expected a JSON value');
    i = literal.lastIndex;
    if (/[.eE]/.test(text[i] ?? '')) fail('Use whole numbers, without exponents');
    if (match[0].length > 79) fail('Number exceeds the 256-bit input limit');
    return /^[-0-9]/.test(match[0]) ? BigInt(match[0]) : JSON.parse(match[0]);
  }
  const value = parse(0);
  skip();
  if (i !== text.length) fail('Unexpected text after the JSON value');
  return value;
}
