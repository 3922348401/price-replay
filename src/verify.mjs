import {join} from 'node:path';
import {readFile,readdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {temp,makeImage,cli,json,sha,pack} from './kit.mjs';
import {lenses,notes} from './notes.mjs';
import {replay} from './replay.mjs';
import {openKnowledgeImageV5} from '@knolo/core';

const pin=await json(join(pack,'pin.json'));
const image=join(pack,'shelf.v5');
const bytes=await readFile(image);
assert.equal(sha(bytes),pin.sha256);
assert.equal(openKnowledgeImageV5(bytes).stateRoot,pin.stateRoot);
const shelf=join(pack,'shelf');
assert.deepEqual((await readdir(shelf)).sort(),Object.keys(notes()).sort());
for(const [name,body] of Object.entries(notes()))assert.equal(await readFile(join(shelf,name),'utf8'),body);
await temp(async d=>{
  const fresh=await makeImage(d);
  assert.deepEqual(fresh.pin,pin,'the seven supplied notes must reproduce both pins');
  assert.ok((await readFile(fresh.image)).equals(bytes),'the V5 image drifted');
  assert.deepEqual(await json(fresh.policy),await json(join(pack,'policy.json')));
  console.log('Rebuilt a byte-identical seven-note V5 image');
  console.log('sha256',pin.sha256);
  console.log('stateRoot',pin.stateRoot);
  for(const [name,lens] of Object.entries(lenses)){
    const p=kind=>join(pack,'receipts',name+'.'+kind+'.json');
    const proof=JSON.parse(await cli(d,'receipt','verify',p('receipt'),'--pack',image));
    const cite=JSON.parse(await cli(d,'receipt','cite',p('receipt'),'--pack',image));
    assert.equal(proof.ok,true);
    assert.equal(proof.redactedCaller,true);
    assert.equal(proof.integrity,'record-and-replay');
    assert.equal(proof.decision,'allow');
    assert.equal(proof.byteSha256,pin.sha256);
    assert.equal(proof.stateRoot,pin.stateRoot);
    assert.deepEqual(proof,await json(p('verify')));
    assert.deepEqual(cite,await json(p('cite')));
    assert.equal(cite.bundleSha256,'sha256-'+sha(await readFile(p('receipt'))));
    const bundle=await json(p('receipt')),report=replay(name,bundle,bytes,pin);
    assert.deepEqual(report,await json(p('report')));
    assert.equal(report.decision.status,lens.answer);
    console.log(name,'receipt verified',proof.receiptId,'sources',report.sources.length,'result',lens.answer);
    console.log('citation',cite.bundleSha256);
  }
});
