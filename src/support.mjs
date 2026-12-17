import metadata from '../package.json' with {type:'json'};

// Only this schema can leave the support dialog. Do not pass the comparison,
// inputs, file objects, or exceptions to these constructors.
const envelope = stage => ({
  format: 'inkshift-support/v1',
  app: 'Inkshift',
  version: metadata.version,
  stage
});
const inputCodes = [
  'NO_INPUT', 'FILE_PENDING', 'FILE_LIMIT', 'FILE_READ', 'FILE_EMPTY',
  'INVALID_JSON', 'INVALID_TYPED_DATA'
];

export function comparisonSupport(inputCount, changeCount) {
  const pair = inputCount === 2;
  return {
    ...envelope('result'),
    inputMode: pair ? 'comparison' : 'single',
    ...(pair ? { changedRows: changeCount === 0 ? 'none' : changeCount <= 5 ? '1-5' : '6+' } : {})
  };
}

export function editorSupport(codeA, codeB) {
  const codes = inputCodes.filter(code => code === codeA || code === codeB);
  return {...envelope('input'), codes: codes.length ? codes : ['NOT_VALIDATED']};
}
