# Inkshift

Compare **EIP-712 typed data** offline. Inkshift lines up every hex digit of two Ethereum addresses, decodes standard ERC-2612 permit fields and computes the signing digest. Developers can compare an app’s intended payload with a wallet request without connecting a wallet or sending either payload to a server.

**[Open the Inkshift.html file on GitHub](./Inkshift.html)** → click **Download raw file** (↓) → open the saved HTML file in a modern browser. No installation or local server. GitHub's text preview does not run the app.

![Inkshift comparing a synthetic token permit: only digits 19 and 20 of the spender address differ, the amount becomes the maximum uint256, and the deadline moves five years.](./docs/compare.png)

## Quick start: a permit that looks familiar

Open the file. In the **Token permit** example the two spender addresses have identical first **18** and last **20** hex digits. A shortened wallet display would hide the entire change.

1. The highlighted **19–20** pair changes from `9a` to `e6`. Positions start at 1, after `0x`.
2. Select **value** and **deadline**. The raw allowance changes from `2,500,000,000` to the largest 256-bit unsigned integer. The submission deadline moves from January 1, 2030 to January 1, 2035 UTC. A submission deadline is **not** an allowance expiry.
3. Select **Hashes**. Paste the test digest below into **Check a signing digest**. It should say **Matches B only**. The domain separator matches across A and B; the message hash does not.
4. Choose **Save report → Download JSON**. The example produces `inkshift-22b28718.json` with three changed paths, exact normalized inputs and all four hashes per side. Use a report to reproduce an integration bug, not as proof that signing is safe.

```text
0x22b28718c4121cd34ab1da223e64f632facc8754f53c96306a9eef114d6aecc2
```

[See the digest check](./docs/hashes.png) · [Expected JSON](./examples/expected.json) · [Request JSON](./examples/request.json)

## Review your own inputs

- Select **New comparison**. Paste, drop or open a UTF-8 JSON file for **A · Expected** and **B · Request**. Use an independent reference for A. Supply just one side to inspect it without a comparison.
- Use the object containing `types`, `primaryType`, `domain` and `message`, **not** an RPC envelope. Never paste a private key, seed phrase or signature. Only the typed-data payload is needed.
- **Changes** shows differences by path. **All fields** also lists unchanged values, array lengths, the primary type and struct declarations. Filter by path, type or status. Select a row for full values; use the arrow buttons to move through the filtered results.
- **Hashes** shows the signing digest, domain separator, message hash and primary type hash. The optional digest check only compares the **signing digest**; it does not check a signature or transaction hash.
- **Edit inputs** lets you swap or replace the data. Use Ctrl/Command + Enter in the editor to apply. Escape cancels edits. **Clear workspace** returns to the synthetic example.

The other built-in examples demonstrate a chain change, an array edit with a zero-width character, and a field-order change that alters a digest despite identical message values.

## What the result means

Inkshift uses the [EIP-712](https://eips.ethereum.org/EIPS/eip-712) encoding and Keccak-256, **not** NIST SHA3-256. It hashes the prefix `0x1901`, the domain separator and the message struct hash together. Field declaration order matters; JSON object key order does not. Arrays are positional, not matched by ID. Each changed schema or array length is its own row, so the count is a count of compared rows, not transactions or risks.

Only the exact [ERC-2612](https://eips.ethereum.org/EIPS/eip-2612) `Permit(address owner,address spender,uint256 value,uint256 nonce,uint256 deadline)` shape receives permit explanations. A matching shape does not authenticate the token or establish that the contract implements that standard. Values are **raw units**; token decimals are unknown. No on-chain data is fetched.

A matching digest **does not** identify a signer, validate a contract, rule out replay or prove that either request is legitimate. There is no signing, simulation, approval, wallet connection or transaction submission. This is a comparison tool, not a security audit.

### Accepted input

| Area | Behavior |
| --- | --- |
| Domain | Standard fields only, in declaration order: `name`, `version`, `chainId`, `verifyingContract`, `salt`. Any subset, including empty. If `types.EIP712Domain` is absent, its declaration is inferred and noted. Explicit noncanonical domains are rejected rather than silently reinterpreted. |
| Data | Structs, finite recursive values, nested fixed/dynamic arrays, `address`, `bool`, `string`, `bytes`, `bytes1`–`bytes32` and signed/unsigned integer widths 8–256 in steps of 8. No `int`/`uint` shorthand, ENS resolution, extra properties or unused declarations. |
| Numbers | Exact JSON integer literals, decimal integer strings without leading zeros or unsigned `0x` hex strings. No fractional or exponential notation. Large numeric values already rounded by another tool cannot be recovered. |
| Addresses | Exactly 20 bytes prefixed by `0x`. Mixed case must pass [EIP-55](https://eips.ethereum.org/EIPS/eip-55). Display and output use lowercase. Hex bytes need an even number of digits. |
| Strings | UTF-8, with no Unicode normalization. Quotes and escapes make whitespace and many invisible characters visible. Look-alike Unicode letters are not exhaustively detected. |
| Bounds | Per side: 128 KiB file or 131,072 pasted UTF-16 code units, 8,192 JSON values, JSON depth 32, 64 types, 256 declared fields, 512 comparison rows, 2,048 encoding steps and value depth 24. ASCII identifiers up to 64 characters. At most 8 array dimensions with fixed lengths 1–999. Duplicate keys, including escaped equivalents, are rejected. |

### Privacy and output

The downloaded file includes its styles and scripts. Its Content Security Policy denies network connections. Inputs live in the page, not application storage. Browser history, form restoration, extensions, clipboard and downloaded files are outside Inkshift’s control.

**Start with the support report if you don't want to share your inputs.** In **Save report → Preview support report**, review the exact JSON before copying or downloading it. If the editor rejects a paste or file, open **Support report** from the editor without discarding your edits. The `inkshift-support/v1` report contains only the app version and stage, plus an input mode and broad change-count range or a fixed list of input error codes. It excludes names, values, addresses, hashes, filenames, and error text. Opening the preview copies or downloads nothing. You decide whether and where to share it.

The editor distinguishes JSON parsing (`INVALID_JSON`) from EIP-712 validation (`INVALID_TYPED_DATA`). `FILE_LIMIT`, `FILE_READ`, and `FILE_EMPTY` point to an import problem; `FILE_PENDING` means the read hasn't finished. Choose **Compare** or **Inspect** to replace `NOT_VALIDATED` with a result or a diagnostic code. `NO_INPUT` means neither field was populated when you tried.

**Full reports are not redacted.** The `inkshift/v1` JSON contains the normalized `expected` and `request` objects (null for an absent side), `digestsEqual` (null in single mode) and `changes`. Inside each side, `payload` can be pasted back into the editor to recompute `hashes`. Integers are decimal strings, explicit domain declarations are included, and comparison values are text with a type. A missing side of an added/removed row is omitted. The optional reference digest is not saved. **Copy digests only** still includes the signing digests; choose the support report to omit them.

## Build and verify

The checked-in [Inkshift.html](./Inkshift.html) is self-contained. To build from source, use Node.js 22.14+ and npm from the repository root:

```sh
npm ci --ignore-scripts
npm run build
npm test
npm run test:parity
npx playwright install chromium
npm run test:browser
```

For an existing Chromium binary, skip the browser installation and set `CHROMIUM_PATH` to its executable. `npm run art` regenerates the screenshots and original [social preview](./docs/social.png). Browser tooling is only for development. The build prints the HTML's SHA-256; a rebuild with the pinned dependencies should match the checked-in file.

- Unit tests cover the Ether Mail reference digest, strict input handling, exact integer boundaries, nested structures, display escaping and comparison semantics.
- The deterministic parity suite checks 520 payloads against [ethers TypedDataEncoder](https://docs.ethers.org/v6/api/hashing/), comparing the digest, domain separator and message hash.
- The browser suite opens a standalone copy from an empty folder with networking offline. It exercises file import, visible differences, digest matching, JSON downloads, keyboard interactions, denied clipboard fallback, responsive layouts and automated axe checks. Those checks are not a substitute for assistive technology or physical-device testing.

The distributed HTML includes [@noble/hashes](https://github.com/paulmillr/noble-hashes) under its [MIT notice](./THIRD_PARTY_NOTICES.txt). Ethers, esbuild, Playwright and axe are development dependencies, not remote services or runtime dependencies.

**Share:** Inkshift puts two Ethereum requests side by side. Spot the two changed digits a shortened address would hide, then save a reproducible EIP-712 report, all offline.
