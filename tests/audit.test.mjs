import test from 'node:test';
import assert from 'node:assert/strict';
import {audit,minor,decimal,instant,offersOf,parseMarkup} from '../src/audit.mjs';
import {example,scenarios} from '../src/cases.mjs';
const inspect=f=>{const d=example();f(d,d.markup.hasVariant[2]);return audit(d)};
const flags=r=>r.findings.map(f=>f.code);
const failWith=(fn,code)=>assert.throws(fn,e=>e.code===code);
const loadOffer=(sku,p,ccy='CNY')=>({'@type':'Offer',sku,price:p,priceCurrency:ccy});
const useMark=m=>audit({...example(),markup:m});
test('even when a sibling has the expected number, the selected offer can disagree',()=>{
  const x=audit(example());
  assert.equal(x.status,'mismatch');
  assert.deepEqual([x.expected,x.shown,x.linked],['89.40','89.40','108.00']);
  assert.deepEqual(x.related,['$.hasVariant[2].offers']);
  assert.deepEqual(x.siblingSkus,['SEA-06']);
  assert.deepEqual(flags(x),['offerMismatch','sibling','baseStillShown']);
});
test('stable decisions in all six offer orders',()=>{
  const a=example().markup.hasVariant;
  for(const i of [0,1,2]) for(const j of [0,1,2]){
    if(i===j) continue;
    const z=inspect(d=>{d.markup.hasVariant=[a[i],a[j],a[3-i-j]]});
    assert.deepEqual([z.linked,z.status,z.siblingSkus],['108.00','mismatch',['SEA-06']]);
  }
});
test('casebook contains aligned, conflict and indeterminate outcomes',()=>{
  assert.deepEqual(scenarios.map(s=>audit(example(s)).status),['mismatch','aligned','gap','gap','gap','aligned','mismatch']);
  assert.equal(audit(example('repair')).linked,'89.40');
  assert.deepEqual(flags(audit(example('unit'))),['unitOnly']);
  assert.deepEqual(flags(audit(example('switch'))),['pageSku']);
  assert.ok(flags(audit(example('ambiguous'))).includes('ambiguous'));
});
test('the price window is half open with explicit offsets',()=>{
  const expected=(at)=>inspect(d=>{d.at=at}).expected;
  assert.equal(expected('2026-11-11T11:59:59.999Z'),'108.00');
  assert.equal(expected('2026-11-11T12:00Z'),'89.40');
  assert.equal(expected('2026-11-11T23:59:59.999+08:00'),'89.40');
  assert.equal(expected('2026-11-12T01:00+0900'),'108.00');
  assert.equal(instant('2026-11-11T07:30-04:30'),instant('2026-11-11T20:00+08:00'));
  for(const s of ['2026-02-29T12:00Z','2024-02-31T11:00+03:30','2026-11-11T24:00+08:00','2026-11-11T17:00+14:15','2026-11-11T15:30','2026-11-11T15:30:60Z','2026-11-11T15:30-00:00']){
    failWith(()=>instant(s),'clock');
  }
  assert.equal(new Date(instant('2024-02-29T04:00:01Z')).toISOString(),'2024-02-29T04:00:01.000Z');
});
test('sale is optional, dates come as a pair, invalid windows stop',()=>{
  assert.equal(inspect(d=>{d.start=d.end=d.sale=''}).expected,'108.00');
  assert.equal(inspect(d=>{d.start=d.end=''}).expected,'89.40');
  failWith(()=>inspect(d=>{d.start=''}),'clock');
  failWith(()=>inspect(d=>{d.start=d.end}),'interval');
  failWith(()=>inspect(d=>{d.sale=''}),'sale');
  failWith(()=>inspect(d=>{d.sale='109'}),'sale');
});
test('integer money never silently rounds a price or exchanges currencies',()=>{
  assert.equal(minor('0.1000','CNY')*3n,30n);
  assert.equal(minor('100.00','JPY'),100n);
  assert.equal(decimal(minor('288.10','USD'),'USD'),'288.10');
  for(const v of ['1,234.00','USD 9','1e3','-3',0,true,[],{},'100.001','.2'])failWith(()=>minor(v,'USD'),'money');
  failWith(()=>minor('99.1','JPY'),'money');
  failWith(()=>minor('100','XXX'),'currency');
  failWith(()=>minor('100','constructor'),'currency');
  assert.deepEqual(flags(useMark(loadOffer('PINE-06','89.40','HKD'))),['offerCurrency']);
});
test('identifiers are case sensitive and retain leading zeroes',()=>{
  for(const bad of ['pine-06','06','PINE-6',6,''])assert.equal(useMark(loadOffer(bad,'89.4')).status,'gap');
  const exact=loadOffer('0008',89.4);
  assert.equal(audit({...example(),sku:'0008',visible:{...example().visible,sku:'0008'},markup:exact}).status,'aligned');
});
test('an unqualified Offer cannot steal another SKU',()=>{
  const noSku={'@type':'Offer',price:'89.4',priceCurrency:'CNY'};
  assert.equal(useMark(noSku).status,'gap');
  const g={'@type':'ProductGroup',sku:'PINE-06',offers:noSku};
  assert.equal(useMark(g).status,'gap');
  assert.ok(flags(inspect((d,o)=>o.offers.sku='SEA-06')).includes('identityConflict'));
});
test('recognizes linked Offer, @graph, @id and itemOffered without network requests',()=>{
  const product={'@id':'#sku','@type':'Product',sku:'PINE-06',offers:{'@id':'#price'}};
  const offer={'@id':'#price','@type':'https://schema.org/Offer',price:89.4,priceCurrency:'CNY'};
  assert.equal(useMark({'@graph':[product,offer]}).status,'aligned');
  assert.equal(useMark({...offer,itemOffered:{'@type':'Product',sku:'PINE-06'}}).status,'aligned');
  failWith(()=>offersOf([offer,{...offer,price:100}]),'reference');
  assert.equal(useMark({...product,offers:{'@id':'#absent'}}).status,'gap');
});
test('aggregate, conditional and conflicting prices do not create alignment',()=>{
  const p=loadOffer('PINE-06','89.40');
  assert.equal(useMark([p,{...p}]).status,'aligned');
  for(const v of [[p,{...p,price:'108'}],{...p,eligibleQuantity:2},{...p,'@type':'AggregateOffer'},{...p,eligibleRegion:'AU'},{...p,priceValidUntil:'2026-11-11'},[]]){
    assert.equal(useMark(v).status,'gap');
  }
});
test('amount, units and currency are separate pieces of evidence',()=>{
  assert.ok(flags(inspect(d=>d.visible.units=1)).includes('pageQuantity'));
  assert.ok(flags(inspect(d=>d.visible.currency='USD')).includes('pageCurrency'));
  const z=inspect(d=>{d.visible.basis='unit';d.visible.amount='14.90'});
  assert.equal(z.shown,'89.40');
  assert.ok(flags(z).includes('unitOnly'));
  for(const n of ['-1',0,'1.2','1.0','NaN',1000000,''])failWith(()=>inspect(d=>d.quantity=n),'quantity');
  assert.equal(audit({...example('repair'),visible:{}}).status,'gap');
});
test('structured snippets are parsed as data and unsupported forms stop',()=>{
  const p=loadOffer('PINE-06',89.4);
  const html='<script>throw "do not run"<\/script><script type="application/ld+json">'+JSON.stringify(p)+'<\/script>';
  assert.equal(useMark(html).status,'aligned');
  assert.equal(useMark(JSON.stringify([p])).status,'aligned');
  assert.equal(parseMarkup(' \n ').length,0);
  for(const s of ['<script>1<\/script>','<p>Price</p>','[not json]','0','false'])failWith(()=>parseMarkup(s),'markup');
  failWith(()=>parseMarkup('a'.repeat(1000001)),'size');
  failWith(()=>offersOf(Array(3001).fill(p)),'size');
});
test('same capture stays byte-for-byte unchanged on audit',()=>{
  const x=example(),before=JSON.stringify(x);
  assert.deepEqual(audit(x),audit(x));
  assert.equal(JSON.stringify(x),before);
});
