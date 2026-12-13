/** Local, narrow price comparison. This module has no browser, clock, I/O or Knolo dependency. */
export const currencies = Object.freeze({
  CNY: 2, USD: 2, EUR: 2, GBP: 2, HKD: 2, AUD: 2, SGD: 2, CAD: 2, NZD: 2,
  CHF: 2, MYR: 2, THB: 2, INR: 2, MXN: 2, BRL: 2, JPY: 0, KRW: 0,
});
const string = x => typeof x === 'string' ? x.trim() : '';
const items = x => x == null ? [] : Array.isArray(x) ? x : [x];
const isRecord = x => !!x && typeof x === 'object' && !Array.isArray(x);
const isType = (o,t) => items(o?.['@type']).some(x =>
  typeof x === 'string' && x.replace(/^https?:\/\/schema\.org\//, '') === t);
const ccy = x => string(x).toUpperCase();
function fail(code, field) {
  throw Object.assign(new Error(code + ': ' + field), {code,field});
}
function exponent(currency) {
  if (!Object.hasOwn(currencies, currency)) fail('currency', 'currency');
  return currencies[currency];
}
function skuOf(v) {
  const sku=string(v);
  if (!sku || sku.length>160 || /[\x00-\x1F\x7F\u202a-\u202e\u2066-\u2069]/u.test(sku)) return '';
  return sku;
}
function count(value, field) {
  const x=String(value??'').trim();
  if (!/^[1-9]\d{0,5}$/.test(x)) fail('quantity',field);
  return Number(x);
}
/** Convert typed decimal text to minor units. No rounding, symbol stripping or FX. */
export function minor(value,currency,field='price') {
  const digits=exponent(currency);
  if (typeof value!=='string' && typeof value!=='number') fail('money',field);
  const match=/^(\d{1,12})(?:\.(\d{1,8}))?$/.exec(String(value).trim());
  if (!match || /[1-9]/.test((match[2] || '').slice(digits))) fail('money',field);
  const n=BigInt(match[1]+(match[2]||'').slice(0,digits).padEnd(digits,'0'));
  if (n<=0n) fail('money',field);
  return n;
}
export function decimal(n,currency) {
  const d=exponent(currency), raw=BigInt(n).toString().padStart(d+1,'0');
  return !d ? raw : raw.slice(0,-d)+'.'+raw.slice(-d);
}
/** Explicit offsets only. Reject normalized dates such as February 31. */
export function instant(value,field='at') {
  const m=/^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)(?::(\d\d)(?:\.(\d{1,3}))?)?(Z|([+-])(\d\d):?(\d\d))$/.exec(string(value));
  if(!m) fail('clock',field);
  const [y,mo,d,h,mi,sec,ms]=[+m[1],+m[2],+m[3],+m[4],+m[5],+(m[6]||0),Number((m[7]||'').padEnd(3,'0'))];
  const offset=m[8]==='Z'?0:(m[9]==='-'?-1:1)*(Number(m[10])*60+Number(m[11]));
  if(y<1000 || mo<1 || mo>12 || d<1 || d>new Date(Date.UTC(y,mo,0)).getUTCDate() ||
     h>23 || mi>59 || sec>59 || Math.abs(offset)>840 || +m[11]>59 || /^-00:?00$/.test(m[8])) fail('clock',field);
  return Date.UTC(y,mo-1,d,h,mi,sec,ms)-offset*60000;
}
const MAXTEXT=1_000_000;
export function parseMarkup(value) {
  if (typeof value!=='string') {
    if (!isRecord(value) && !Array.isArray(value)) fail('markup','markup');
    return value;
  }
  const t=value.trim();
  if(t.length>MAXTEXT) fail('size','markup');
  if(!t) return [];
  // Accept raw JSON or one or more JSON-LD blocks. Never insert or execute pasted HTML.
  let parts=[t];
  if(t.startsWith('<')){
    parts=[];
    for(const m of t.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)){
      if (/\btype\s*=\s*(?:"application\/ld\+json"|'application\/ld\+json'|application\/ld\+json(?=\s|$))/i.test(m[1])) parts.push(m[2]);
      if(parts.length>100) fail('size','markup');
    }
    if(!parts.length) fail('markup','markup');
  }
  try {
    // Preserve JSON decimal lexemes, including identifiers explicitly encoded as numbers.
    const decoded=parts.map(text=>JSON.parse(text, (k,v,ctx)=>
      typeof v==='number' && ['price','minValue','maxValue','value'].includes(k) && ctx?.source ? ctx.source : v));
    if (decoded.some(d=>!isRecord(d)&&!Array.isArray(d))) fail('markup','markup');
    return decoded.length===1?decoded[0]:decoded;
  } catch {fail('markup','markup');}
}
const childProps=['@graph','hasVariant','offers','itemOffered','mainEntity','isVariantOf','itemListElement','item'];
/**
 * Index only nodes and in-document @id references. Never infer identity from
 * order, a shared product group, a number that happens to match or a URL.
 */
export function offersOf(markup) {
  const records=[], refs=new Map(), seen=new Set();
  const walk=(obj,pos,depth=0)=>{
    if(depth>32 || records.length>3000) fail('size','markup');
    if (Array.isArray(obj)) {
      if(obj.length>3000) fail('size','markup');
      obj.forEach((o,i)=>walk(o,pos+'['+i+']',depth+1)); return;
    }
    if(!isRecord(obj)||seen.has(obj))return;
    seen.add(obj); records.push({obj,pos});
    const id=string(obj['@id']);
    if(id && Object.keys(obj).some(k=>k!=='@id' && k!=='@type')){
      if(refs.has(id) && refs.get(id)!==obj) fail('reference','markup');
      refs.set(id,obj);
    }
    for(const key of childProps)if(Object.hasOwn(obj,key))walk(obj[key],pos+'.'+key,depth+1);
  };
  walk(parseMarkup(markup),'$');
  const resolve=o=>refs.get(string(o?.['@id'])) || o;
  const locations=new Map(records.map(r=>[r.obj,r.pos]));
  const parentOf=new Map();
  for(const {obj} of records){
    if(!isType(obj,'Product'))continue;
    for(const node of items(obj.offers)){
      const target=resolve(node);
      if(!isRecord(target))continue;
      if(!parentOf.has(target))parentOf.set(target,new Set());
      if(skuOf(obj.sku))parentOf.get(target).add(skuOf(obj.sku));
    }
  }
  for(const {obj} of records){
    if(isType(obj,'Offer') && resolve(obj)===obj && !parentOf.has(obj)) parentOf.set(obj,new Set());
  }
  const offers=[];
  for(const [o,parents] of parentOf){
    const ids=new Set(parents);
    for(const node of [o,...items(o.itemOffered).map(resolve)]) if(skuOf(node?.sku)) ids.add(skuOf(node.sku));
    const sku=ids.size===1?[...ids][0]:'';
    const currency=ccy(o.priceCurrency);
    let amount=null, issue='';
    if(ids.size>1) issue='identityConflict';
    else if(!sku) issue='unknownSku';
    else if(!isType(o,'Offer')) issue='offerType';
    else if(o.eligibleQuantity!=null || o.priceSpecification!=null && o.price==null) issue='complexOffer';
    else if(o.priceValidUntil!=null || o.validFrom!=null || o.validThrough!=null || o.eligibleRegion!=null || o.ineligibleRegion!=null) issue='conditionalOffer';
    try {amount=decimal(minor(o.price,currency,'offer'),currency);}
    catch {if(!issue)issue='offerPrice';}
    offers.push({path:locations.get(o),sku,ids:[...ids].sort(),currency,amount,issue});
  }
  return offers;
}
export function audit(doc) {
  if(!isRecord(doc))fail('input','document');
  const target=skuOf(doc.sku), units=count(doc.quantity,'quantity'), currency=ccy(doc.currency);
  if(!target)fail('sku','sku');
  const base=minor(doc.price,currency,'price'), at=instant(doc.at);
  const hasSale=doc.sale!=null && String(doc.sale).trim()!=='';
  const windowed=!!(string(doc.start)||string(doc.end));
  const sale=hasSale ? minor(doc.sale,currency,'sale') : null;
  if(hasSale && sale>=base)fail('sale','sale');
  if(windowed && !hasSale)fail('sale','sale');
  let active=hasSale;
  if(windowed){
    const start=instant(doc.start,'start'),end=instant(doc.end,'end');
    if (start>=end)fail('interval','end');
    active=start<=at && at<end;
  }
  const expected=active?sale:base;
  const norm=n=>decimal(n,currency);
  const findings=[];
  const add=(code,severity,source)=>findings.push({code,severity,source});
  const visible=doc.visible||{};
  let shown=null;
  if(!skuOf(visible.sku)) add('pageMissing','gap','page');
  else if(skuOf(visible.sku)!==target) add('pageSku','mismatch','page');
  else if(ccy(visible.currency)!==currency) add(visible.currency?'pageCurrency':'pageMissing',visible.currency?'mismatch':'gap','page');
  else if(!['unit','total'].includes(visible.basis)) add('pageBasis','gap','page');
  else if(count(visible.units,'visible.units')!==units) add('pageQuantity','mismatch','page');
  else if(visible.amount==null || String(visible.amount).trim()==='') add('pageMissing','gap','page');
  else {
    const multiplier=visible.basis==='unit'?BigInt(units):1n;
    const value=minor(visible.amount,currency,'visible.amount')*multiplier;
    shown=norm(value);
    if(value!==expected)add('pagePrice','mismatch','page');
    if(multiplier>1n)add('unitOnly','gap','page');
  }
  const offers=offersOf(doc.markup??[]);
  const relevant=offers.filter(o=>o.ids.includes(target));
  const good=relevant.filter(o=>!o.issue);
  const siblings=offers.filter(o=>!o.issue && o.sku!==target && o.currency===currency && o.amount===norm(expected));
  let linked=null;
  if(!relevant.length)add(offers.length?'noExact':'noOffers','gap','schema');
  else if(relevant.some(o=>o.issue)) {
    for(const reason of [...new Set(relevant.map(o=>o.issue).filter(Boolean))].sort()) add(reason,'gap','schema');
  } else if(new Set(good.map(o=>o.currency+' '+o.amount)).size!==1)add('ambiguous','gap','schema');
  else if(good[0].currency!==currency) add('offerCurrency','mismatch','schema');
  else {
    linked=good[0].amount;
    if(linked!==norm(expected))add('offerMismatch','mismatch','schema');
  }
  if(siblings.length && linked!==norm(expected))add('sibling','note','schema');
  if(offers.some(o=>o.issue==='unknownSku'))add('unlinked','note','schema');
  if(active && base!==expected && linked===norm(base))add('baseStillShown','note','schema');
  const status=findings.some(f=>f.severity==='mismatch')?'mismatch':findings.some(f=>f.severity==='gap')?'gap':'aligned';
  return {status,sku:target,units,currency,at:new Date(at).toISOString(),active,base:norm(base),
    expected:norm(expected),shown,linked,offers,findings,related:relevant.map(o=>o.path),
    siblingSkus:[...new Set(siblings.map(o=>o.sku))].sort()};
}
