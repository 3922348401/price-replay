import {join,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const text=p=>readFile(join(root,p),'utf8');
const json=async p=>JSON.parse(await text(p));
const proofData={pin:await json('pack/pin.json'),examples:{}};
for(const name of ['shortcut','observed','proposed']){
  const p='pack/receipts/'+name+'.';
  const r=await json(p+'report.json'),citation=await json(p+'cite.json'),v=await json(p+'verify.json');
  assert.ok(v.ok && v.receiptId===r.receiptId && v.byteSha256===proofData.pin.sha256);
  proofData.examples[name]={query:r.query,receiptId:r.receiptId,sources:r.sources.map(x=>x.path),digest:citation.bundleSha256};
}
let code='(() => {\n"use strict";\nconst proofData='+JSON.stringify(proofData)+';\n';
for(const name of ['src/audit.mjs','src/cases.mjs','ui/app.js','ui/actions.js']){
  code+=(await text(name)).replace(/^export /gm,'')+'\n';
}
code+='})();';
assert.ok(!/<\/script/i.test(code));
const css=await text('ui/style.css');
const html=(await text('ui/shell.html')).replace('/* CSS_SOURCE */',()=>css).replace('/* JS_SOURCE */',()=>code);
assert.ok(!html.includes('/* JS_SOURCE */'));
await writeFile(join(root,'PriceReplay.html'),html);
console.log('Built',Buffer.byteLength(html),'bytes');
