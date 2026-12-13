import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve,join,dirname,basename} from 'node:path';
import {readFile,writeFile,mkdir,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {promisify} from 'node:util';
import {execFile} from 'node:child_process';
import {buildBox,exportBox} from '@knolo/box';
import {notes} from './notes.mjs';
import assert from 'node:assert/strict';

export const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
export const pack=join(root,'pack');
export const json=async p=>JSON.parse(await readFile(p,'utf8'));
export const saveJson=(p,data)=>writeFile(p,JSON.stringify(data,null,2)+'\n');
export const sha=b=>createHash('sha256').update(b).digest('hex');
export const tool=kind=>join(root,'node_modules','@knolo',kind,'bin',kind==='cli'?'knolo.mjs':'knolo-mcp.mjs');
export async function temp(fn){
  const base=resolve(tmpdir()),d=await mkdtemp(join(base,'price-replay-'));
  try{return await fn(d);}
  finally{
    assert.equal(dirname(resolve(d)),base);
    assert.match(basename(d),/^price-replay-[A-Za-z0-9]+$/);
    await rm(d,{recursive:true,force:true,maxRetries:2});
  }
}
export function envFor(d){
  const env={HOME:d,USERPROFILE:d,GROK_HOME:join(d,'empty'),TMPDIR:d,TEMP:d,TMP:d,LANG:'C.UTF-8',TZ:'UTC',NO_COLOR:'1'};
  for(const key of ['SystemRoot','WINDIR','ComSpec','PATH'])if(process.env[key])env[key]=process.env[key];
  return env;
}
export async function cli(d,...args){
  const {stdout}=await promisify(execFile)(process.execPath,[tool('cli'),...args],{cwd:d,env:envFor(d),windowsHide:true,timeout:30000,maxBuffer:3_000_000});
  return stdout.trim();
}
export async function makeImage(d){
  const source=join(d,'shelf'), output=join(d,'build'), out=join(d,'exported');
  await mkdir(source);
  for(const [file,body] of Object.entries(notes())){
    assert.equal(file,basename(file));
    await writeFile(join(source,file),body);
  }
  // Explicitly empty scopes prevent reads from any host agent, even on a shared machine.
  const config={
    output,grokHome:join(d,'empty'),agents:['reviewer'],agentId:'reviewer',sessionId:'shelf-demo',
    autoRebuild:false, scopes:{files:{roots:[source]},skills:{roots:[]},memory:{roots:[]},transcripts:{roots:[]}}
  };
  const built=await buildBox(config);
  assert.deepEqual(Object.keys(built.scopes),['files']);
  assert.equal(built.skipped.length,0);
  const report=await exportBox({config,out,license:'Apache-2.0',scopes:['files']});
  assert.equal(report.ok,true, JSON.stringify(report.findings));
  assert.deepEqual(report.overrides,[]);
  assert.deepEqual(report.findings,[]);
  const {sha256,stateRoot}=built.scopes.files;
  const image=join(out,'files.v5');
  assert.equal(sha(await readFile(image)),sha256);
  return {image,policy:join(output,'policy.json'),pin:{sha256,stateRoot},report};
}
export async function mount(d,image,policy,pin){
  const config=join(d,'review.json'),auditDir=join(d,'audit');
  await mkdir(auditDir,{recursive:true});
  await saveJson(config,{
    agentId:'reviewer',sessionId:'shelf-demo',auditDir,
    mounts:[{id:'shelf',path:image,sha256:pin.sha256,stateRoot:pin.stateRoot,policyPath:policy,agents:['reviewer'],principal:'box:reader'}]
  });
  return config;
}
