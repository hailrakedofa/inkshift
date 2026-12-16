// Synthetic fixtures only. No symbols, addresses or chain state are resolved.
const fields = pairs => pairs.map(([name, type]) => ({ name, type }));
export const domainFields = fields([
  ['name', 'string'], ['version', 'string'], ['chainId', 'uint256'], ['verifyingContract', 'address']
]);
const domain = {
  name: 'Juniper Sample', version: '1', chainId: 1,
  verifyingContract: '0x99a45be712726024d3f184790056cdc106732af4'
};
const permit = {
  types: {
    EIP712Domain: domainFields,
    Permit: fields([['owner', 'address'], ['spender', 'address'], ['value', 'uint256'], ['nonce', 'uint256'], ['deadline', 'uint256']])
  },
  primaryType: 'Permit',
  domain,
  message: {
    owner: '0x11be6c2da7a67b29cd4f2b7358dcddd01be28cab',
    spender: '0x7ce31139ea354bad5c9a09abab40939a01a4d210',
    value: '2500000000', nonce: 7, deadline: 1893456000
  }
};
const altered = {
  ...permit,
  message: {
    ...permit.message, spender: '0x7ce31139ea354bad5ce609abab40939a01a4d210',
    value: '115792089237316195423570985008687907853269984665640564039457584007913129639935',
    deadline: 2051222400
  }
};
const batch = {
  types: {
    EIP712Domain: domainFields,
    Order: fields([['items', 'Item[]'], ['memo', 'string']]),
    Item: fields([['id', 'uint32'], ['quantity', 'uint64']])
  },
  primaryType: 'Order',
  domain: { ...domain, name: 'Sample Market' },
  message: { items: [{ id: 14, quantity: '3' }, { id: 19, quantity: '5' }], memo: 'North' }
};
const edit = {
  ...batch, message: { items: [{ id: 14, quantity: '3' }, { id: 19, quantity: '50' }, { id: 35, quantity: '1' }], memo: 'North\u200b' }
};
export const examples = [
  { label: 'Token permit', summary: 'Same ends, different spender', a: permit, b: altered },
  { label: 'Chain switch', summary: 'Same message, different domain', a: permit, b: { ...permit, domain: { ...domain, chainId: 8453 } } },
  { label: 'Nested order', summary: 'Array edits and a hidden character', a: batch, b: edit },
  { label: 'Field order', summary: 'Same values, different schema', a: batch,
    b: { ...batch, types: { ...batch.types, Item: [...batch.types.Item].reverse() } } }
];
