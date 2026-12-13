import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {tool,envFor} from './kit.mjs';

/** A minimal local stdio client for the installed, pinned MCP server. */
export async function withServer(d,config,run){
  const p=spawn(process.execPath,[tool('mcp'),'--config',config],{
    cwd:d,stdio:['pipe','pipe','pipe'],env:envFor(d),windowsHide:true,
  });
  const lines=createInterface({input:p.stdout,crlfDelay:Infinity});
  let id=0,stderr='',ended=false;
  const pending=new Map();
  const stop=err=>{for(const r of pending.values())r.reject(err);pending.clear()};
  p.stderr.on('data',b=>{stderr=(stderr+b.toString()).slice(-1300)});
  p.on('error',stop); p.stdin.on('error',stop);
  const closed=new Promise(resolve=>p.once('close',code=>{
    ended=true;stop(new Error('MCP closed ('+code+'): '+stderr));resolve();
  }));
  lines.on('line',line=>{
    let response;
    try{response=JSON.parse(line);}catch{stop(new Error('Expected a JSON-RPC message'));return;}
    const req=pending.get(response.id);
    if(!req)return;
    pending.delete(response.id);
    if(response.error)req.reject(new Error(response.error.message));
    else req.resolve(response.result);
  });
  const send=msg=>p.stdin.write(JSON.stringify({jsonrpc:'2.0',...msg})+'\n');
  function request(method,params={}){
    const seq=++id;
    return new Promise((resolve,reject)=>{
      if(ended){reject(new Error('No local server'));return;}
      const timer=setTimeout(()=>{pending.delete(seq);reject(new Error('MCP timeout on '+method));},15000);
      pending.set(seq,{resolve:r=>{clearTimeout(timer);resolve(r)},reject:e=>{clearTimeout(timer);reject(e)}});
      send({method,params,id:seq});
    });
  }
  async function call(name,args){
    const r=await request('tools/call',{name,arguments:args});
    if(r.isError)throw new Error(name+' failed: '+(r.content?.[0]?.text||'unknown').slice(0,450));
    return r.structuredContent??JSON.parse(r.content[0].text);
  }
  try{
    const hello=await request('initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'price-replay',version:'1.0.0'}});
    assert.ok(hello.capabilities.tools);
    send({method:'notifications/initialized',params:{}});
    const tools=(await request('tools/list')).tools;
    for(const name of ['knolo_search','knolo_get','knolo_verify','knolo_status'])assert.ok(tools.some(t=>t.name===name));
    return await run({hello,tools,call});
  } finally {
    lines.close();p.stdin.end();
    const timer=setTimeout(()=>{if(!ended)p.kill()},1500);
    await closed;clearTimeout(timer);
  }
}
