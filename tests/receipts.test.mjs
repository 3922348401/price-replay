import test from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {readFile} from 'node:fs/promises';
import {openKnowledgeImageV5,verifyKnoloReceiptBundleV1} from '@knolo/core';
import {json,pack,sha} from '../src/kit.mjs';
import {lenses} from '../src/notes.mjs';
import {replay} from '../src/replay.mjs';
import {audit} from '../src/audit.mjs';
import {example} from '../src/cases.mjs';
const bytes=await readFile(join(pack,'shelf.v5'));
const image=openKnowledgeImageV5(bytes);
const pin=await json(join(pack,'pin.json'));
const load=name=>json(join(pack,'receipts',name+'.receipt.json'));
test('official verification succeeds for all three searches but their answers differ',async()=>{
  for(const [id,lens] of Object.entries(lenses)){
    const bundle=await load(id);
    const verdict=verifyKnoloReceiptBundleV1(bundle,bytes);
    assert.equal(verdict.ok,true);
    const r=replay(id,bundle,bytes,pin);
    assert.equal(r.decision.status,lens.answer);
    assert.equal(r.sources.length,lens.files.length);
    assert.equal(bundle.receipt.caller,undefined);
    for(const s of r.sources){
      const chunk=Buffer.from(image.getObject(s.objectId).bytes);
      const fact=chunk.subarray(...s.factBytes);
      assert.equal(sha(fact),s.factSha256);
      const data=JSON.parse(fact.toString('utf8'));
      assert.deepEqual([data.role,data.data.sku],[s.role,s.sku]);
    }
  }
});
test('a valid nearby price cannot stand in for the selected offer',async()=>{
  const limited=await load('shortcut');
  assert.equal(verifyKnoloReceiptBundleV1(limited,bytes).ok,true);
  const r=replay('shortcut',limited,bytes,pin);
  assert.equal(r.decision.linked,null);
  assert.deepEqual(r.decision.siblingSkus,['SEA-06']);
  assert.throws(()=>replay('observed',limited,bytes,pin),/different question/);
});
test('the suggested change is not allowed to masquerade as the observation',async()=>{
  const proposed=await load('proposed');
  assert.throws(()=>replay('observed',proposed,bytes,pin),/different question/);
  const real=replay('observed',await load('observed'),bytes,pin);
  assert.deepEqual(real.decision,audit(example('collision')));
  assert.deepEqual(replay('proposed',proposed,bytes,pin).decision,audit(example('repair')));
  const copy=example();copy.markup.hasVariant[2].offers.price='89.40';
  assert.deepEqual(copy,example('repair'));
});
test('edited image or incorrect external pin cannot be used',async()=>{
  const b=await load('observed'),copy=Buffer.from(bytes);
  copy[copy.length-1]^=1;
  assert.throws(()=>replay('observed',b,copy,pin),/unexpected image bytes/);
  assert.throws(()=>replay('observed',b,bytes,{...pin,stateRoot:'other'}),/unexpected state/);
});
test('dropping a result is detected before a price claim is made',async()=>{
  const bad=await load('observed');
  bad.receipt.returned.pop();
  assert.throws(()=>replay('observed',bad,bytes,pin));
});
