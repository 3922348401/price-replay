import {mkdir,copyFile,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {openKnowledgeImageV5} from '@knolo/core';
import {temp,makeImage,mount,cli,pack,json,saveJson} from './kit.mjs';
import {withServer} from './mcp.mjs';
import {notes,lenses} from './notes.mjs';
import {quote,replay,readSlice} from './replay.mjs';
const emit=async(d)=>{
  const a=await makeImage(d);
  const bytes=await readFile(a.image),image=openKnowledgeImageV5(bytes);
  const config=await mount(d,a.image,a.policy,a.pin);
  const pending=[];
  const imageCheck=JSON.parse(await cli(d,'verify',a.image));
  assert.equal(imageCheck.verified,true);
  await withServer(d,config,async({call})=>{
    const [live]=(await call('knolo_verify',{imageId:'shelf'})).results;
    assert.equal(live.valid,true);assert.equal(live.byteSha256,a.pin.sha256);
    const [status]=(await call('knolo_status',{})).mounts;
    assert.equal(status.status,'ready');assert.equal(status.stateRoot,a.pin.stateRoot);
    for(const name of Object.keys(lenses)){
      const search=await call('knolo_search',{query:quote(name),imageIds:['shelf'],limit:8});
      assert.equal(search.receipts.length,1);
      const id=search.receipts[0].receiptId;
      assert.match(id,/^qr_[a-f0-9]+$/);
      assert.equal(search.hits.length,lenses[name].files.length);
      for(const hit of search.hits){
        const {imageId,objectId,stateRoot,start,end}=hit;
        assert.equal(hit.receiptId,id);
        const got=await call('knolo_get',{imageId,objectId,stateRoot,start,end});
        assert.equal(got.content,readSlice(image,hit).text);
      }
      const out=name+'.receipt.json';
      await cli(d,'receipt','export',id,'--config',config,'--out',out,'--redact');
      const bundle=await json(join(d,out));
      assert.deepEqual(bundle.receipt.returned,search.hits.map(({objectId,start,end})=>({objectId,start,end})));
      const verify=JSON.parse(await cli(d,'receipt','verify',out,'--pack',a.image));
      const cite=JSON.parse(await cli(d,'receipt','cite',out,'--pack',a.image));
      const report=replay(name,bundle,bytes,a.pin);
      assert.equal(report.decision.status,lenses[name].answer);
      pending.push({name,out,report,verify,cite});
    }
  });
  if(process.argv.includes('--check')){
    assert.deepEqual(a.pin,await json(join(pack,'pin.json')));
    for(const {name,report} of pending){
      const prior=await json(join(pack,'receipts',name+'.report.json'));
      // IDs and timestamps belong to a run. The returned facts must be identical.
      assert.deepEqual({...report,receiptId:prior.receiptId},prior);
      console.log(name,'fresh search, read, export, verify and cite passed',report.decision.status);
    }
    return;
  }
  const receiptDir=join(pack,'receipts');
  await mkdir(receiptDir,{recursive:true});
  await mkdir(join(pack,'shelf'),{recursive:true});
  for(const [file,body] of Object.entries(notes()))await writeFile(join(pack,'shelf',file),body);
  await copyFile(a.image,join(pack,'shelf.v5'));
  await copyFile(a.policy,join(pack,'policy.json'));
  await saveJson(join(pack,'pin.json'),a.pin);
  for(const item of pending){
    const {name,out,verify,cite,report}=item;
    await copyFile(join(d,out),join(receiptDir,out));
    for(const [kind,result] of Object.entries({verify,cite,report})){
      await saveJson(join(receiptDir,name+'.'+kind+'.json'),result);
    }
    console.log(name,verify.ok,report.sources.length,report.decision.status,cite.bundleSha256);
  }
  console.log('Pin',a.pin);
};
await temp(emit);
