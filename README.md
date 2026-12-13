# Price Replay · 价签回放

**A search finds the right price. Does it belong to the right SKU?**

PINE-06 is on sale for CNY 89.40. A buyer sees that amount. A search of the structured offers also finds 89.40, but it belongs to SEA-06. The offer for PINE-06 still says 108.00.

Open [PriceReplay.html](PriceReplay.html) locally in a current desktop browser. Click **EN** for English. Try **Evidence lab** to replay the three views, or **New check** to compare one of your own products. No server, account, upload or build step is needed for the browser tool.

下载并打开 [PriceReplay.html](PriceReplay.html)，即可在本机核对单个规格的商品源、展示价和网页报价。可手填、粘贴 JSON-LD、导出文本核价单。示例完全虚构。本地一致不能保证外部平台审核通过。

![Local price review of a six-jar offer](preview.png)

## Three receipts over one image

Each search passes official verification. What an agent can conclude depends on the returned records. The decision code reads the recorded UTF-8 ranges, takes a digest of each fact and requires the expected source set. It never fills the missing target price from a different search.

| Search | Returned notes | Selected offer | Decision | Inspect |
| --- | --- | --- | --- | --- |
| `"sample price only"` | 01–03 | Missing | Insufficient | [Facts](pack/receipts/shortcut.report.json) · [Proof](pack/receipts/shortcut.verify.json) · [Citation](pack/receipts/shortcut.cite.json) |
| `"captured shelf labels"` | 01–05 | CNY 108.00 | Higher by CNY 18.60 | [Facts](pack/receipts/observed.report.json) · [Proof](pack/receipts/observed.verify.json) · [Citation](pack/receipts/observed.cite.json) |
| `"proposed shelf labels"` | 01–04 and 06 | CNY 89.40 | Aligned in a hypothetical copy | [Facts](pack/receipts/proposed.report.json) · [Proof](pack/receipts/proposed.verify.json) · [Citation](pack/receipts/proposed.cite.json) |

The first receipt is a useful negative control. It has the selected catalog row, the visible price and an offer at exactly the right amount. An agent should still decline to clear the listing. The third is a proposed edit. Its receipt cannot substitute for an observation.

## Verify locally

Use Node 22.12 or newer. Only the first command needs npm registry access on a fresh machine. All data is synthetic. No credentials or model calls are required.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run verify
npm run live
```

- `npm test` checks SKU joins, all six offer permutations, exact prices, explicit time offsets and receipt coverage. It also tries substituting an authentic receipt from the wrong question.
- `npm run verify` rebuilds the V5 bytes from seven isolated notes, checks both pins and runs the installed CLI's verify and cite commands on every saved bundle.
- `npm run live` starts the local MCP server over stdio. It runs all three searches, gets the exact returned objects, exports redacted receipts, verifies and cites each one, and compares the new results with the saved evidence. The checked-in files remain untouched.

For a single receipt after installation, run the following commands from the repository root.

```sh
node node_modules/@knolo/cli/bin/knolo.mjs receipt verify pack/receipts/observed.receipt.json --pack pack/shelf.v5
node node_modules/@knolo/cli/bin/knolo.mjs receipt cite pack/receipts/observed.receipt.json --pack pack/shelf.v5
```

[Image](pack/shelf.v5) · [Pin](pack/pin.json) · [Policy](pack/policy.json) · [Seven notes](pack/shelf) · [Build and replay](src/build.mjs)

```text
sha256     848e9587db7c22123f537b40e91a52bc88e6c61733c2bb7c3ae8e6c128096bd7
stateRoot  sha256-9abc784ce63011e98308c4d2c6d229f8ffb4f98aee9ec1da3e8c3414d992d328
```

## Reuse the checker

`src/audit.mjs` is a standalone ES module with no dependencies. It uses integer minor units and a half-open sale interval. A case-sensitive SKU selects the offer. It treats missing identifiers, conflicting same-SKU quotes and unsupported pricing rules as gaps. Treat all prices as totals for the same lot and market. A per-unit display can suggest a total but cannot establish that the buyer saw the lot price.

```js
import { audit } from './src/audit.mjs'
import { example } from './src/cases.mjs'

const sample = example('collision')
const check = audit(sample)
console.log(check.status, check.expected, check.linked, check.siblingSkus)
```

The parser reads common Product, ProductGroup and Offer shapes, arrays and local @id references. It does not fetch URLs, perform currency conversion, render storefront scripts or model taxes, shipping and checkout eligibility. The UI shows saved evidence for its built-in examples. User input never inherits those receipts.

To regenerate the demonstration in a working copy, run `npm run rebuild` and then `npm run ui`. A rebuild replaces the sample receipts. Their run IDs and bundle hashes can change while the image and decision remain stable. Box indexes only the generated file scope. Host skills, memory and transcripts have empty root lists.

## License and provenance

The original application, example records, scripts and pack are provided under [Apache-2.0](LICENSE). The source and tests were produced with OpenAI Codex. All product names, prices and observations in the exercise are fictional. The project contains no shop exports, real buyers or hosted services.

The exercise draws on public explanations of [price differences](https://support.google.com/merchants/answer/12159029) and [product variant markup](https://developers.google.com/search/docs/appearance/structured-data/product-variants). The workflow follows Knolo's [pack guide](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/pack-share-mount.md) and [portable receipt guide](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/receipt-bundle.md).
