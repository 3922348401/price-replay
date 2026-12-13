import {openKnowledgeImageV5,verifyKnoloReceiptBundleV1} from '@knolo/core';
import assert from 'node:assert/strict';
import {lenses,notes} from './notes.mjs';
import {audit} from './audit.mjs';
import {sha} from './kit.mjs';
const decode=bytes=>new TextDecoder('utf-8',{fatal:true}).decode(bytes);
export const quote=name=>'"'+lenses[name].phrase+'"';
export function readSlice(image,row){
  const obj=image.getObject(row.objectId);
  assert.equal(obj.kind,'chunk');
  assert.equal(obj.meta.scope,'files');
  assert.ok(Number.isSafeInteger(row.start)&&Number.isSafeInteger(row.end));
  assert.ok(0<=row.start&&row.start<row.end&&row.end<=obj.bytes.length);
  const bytes=Buffer.from(obj.bytes).subarray(row.start,row.end);
  return {path:obj.meta.path,bytes,text:decode(bytes)};
}
/**
 * Application-level check for three specific questions. The official receipt
 * verifies a retrieval. It is our job to validate coverage and compare prices.
 * Never use an unreturned chunk to fill a missing selected offer.
 */
export function replay(name,bundle,bytes,pin){
  const lens=lenses[name];assert.ok(lens);
  assert.equal(sha(bytes),pin.sha256,'unexpected image bytes');
  const image=openKnowledgeImageV5(bytes);
  assert.equal(image.stateRoot,pin.stateRoot,'unexpected state');
  const proof=verifyKnoloReceiptBundleV1(bundle,bytes);
  assert.equal(proof.ok,true);
  assert.equal(proof.decision,'allow');
  assert.equal(proof.principal,'box:reader');
  const r=bundle.receipt;
  assert.equal(r.imageId,'shelf');
  assert.equal(r.query,quote(name),'the receipt answers a different question');
  assert.equal(r.returned.length,lens.files.length,'incomplete or unexpected answer');
  assert.equal(r.match,'all');
  const src=notes();
  const required=lens.files.map(id=>'shelf/'+Object.keys(src).find(n=>n.startsWith(id+'-'))).sort();
  const rows=r.returned.map(range=>{
    const {path,bytes:part,text}=readSlice(image,range);
    const name=path.split('/').pop();
    assert.ok(Object.hasOwn(src,name),'unrecognized note');
    assert.ok(text.endsWith(src[name].trimEnd()),'incomplete source bytes');
    const marker=Buffer.from('\nPRICE_RECORD '),start=part.indexOf(marker);
    assert.ok(start>=0 && start===part.lastIndexOf(marker),'expected exactly one fact');
    const offset=start+marker.length, fact=part.subarray(offset);
    const data=JSON.parse(decode(fact));
    return {path,objectId:range.objectId,returnedBytes:[range.start,range.end],
      factBytes:[range.start+offset,range.end],factSha256:sha(fact),data};
  }).sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
  assert.deepEqual(rows.map(o=>o.path),required,'source coverage');
  const records=rows.map(o=>o.data);
  const one=role=>{
    const matches=records.filter(v=>v.role===role);
    assert.equal(matches.length,1);
    return matches[0].data;
  };
  const variants=records.filter(v=>v.role==='offer').sort((a,b)=>a.index-b.index);
  assert.equal(new Set(variants.map(v=>v.index)).size,variants.length);
  const input={...one('feed'),visible:one('visible'),markup:{
    '@context':'https://schema.org','@type':'ProductGroup',
    hasVariant:variants.map(v=>v.data)
  }};
  const decision=audit(input);
  const sources=rows.map(({data,...w})=>({...w,role:data.role,sku:data.data.sku}));
  return {lens:name,query:r.query,receiptId:r.receiptId,pin,sources,decision};
}
