'use strict';
const id=x=>document.getElementById(x);
const all=x=>[...document.querySelectorAll(x)];
const labels=all('[data-en]').map(e=>[e,e.textContent,e.dataset.en]);
let english=false,current='collision',inputMode='raw',last=null,timer=null,restore=null;
const L=(cn,en)=>english?en:cn;
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const val=k=>id(k).value.trim();
const put=(k,x)=>{id(k).value=x??''};
const F=(k,cn,en)=>k+' · '+L(cn,en);
const fixed={shortcut:'shortcut',observed:'collision',proposed:'repair'};
const exampleList=()=>({
 collision:L('相同价格，不同规格','Same price, wrong SKU'),
 repair:L('模拟改过的报价','Proposed revision'),
 shortcut:L('只拿到相邻规格','Sibling alone'),
 orphan:L('缺少规格编号','Missing SKU'),
 ambiguous:L('同一规格两种价格','Conflicting offers'),
 unit:L('页面只显示单价','Per-unit display'),
 preSale:L('促销尚未开始','Before the sale'),
 switch:L('买家选错规格','Wrong selection'),
 own:L('我的输入','My inputs')
});
function toast(s){clearTimeout(timer);id('toast').textContent=s;timer=setTimeout(()=>id('toast').textContent='',3300)}
function page(which,focus=false){
  for(const x of all('.page'))x.hidden=x.id!==which;
  for(const b of all('[data-page]'))if(b.dataset.page===which)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
  window.scrollTo({top:0});
  if(focus){const h=id(which).querySelector('h1');h.tabIndex=-1;h.focus({preventScroll:true})}
}
function exampleData(name){
  if(name==='shortcut'){
    const d=example();d.markup.hasVariant=d.markup.hasVariant.slice(0,1);return d;
  }
  return example(name);
}
function presetList(){
  const choose=id('example');
  choose.replaceChildren();
  for(const [k,text] of Object.entries(exampleList())){
    const opt=new Option(text,k);opt.disabled=k==='own';choose.add(opt);
  }
  put('example',current);
}
function remember(){
  const own=current==='own';
  const msg=own?L('手动输入','Your data'):current==='repair'?L('模拟修正','Proposed'):L('模拟数据','Example');
  id('sourceLabel').className='flag'+(own?' own':'');
  id('sourceLabel').textContent=msg;
  put('example',current);
}
function mode(which){
  inputMode=which;id('rawWrap').hidden=which!=='raw';id('oneWrap').hidden=which!=='one';
  id('rawMode').setAttribute('aria-pressed',String(which==='raw'));
  id('oneMode').setAttribute('aria-pressed',String(which==='one'));
}
function fill(d,name){
  for(const k of ['sku','quantity','currency','price','sale','at','start','end'])put(k,d[k]);
  for(const [k,p] of Object.entries({pageSku:'sku',pageUnits:'units',pageCurrency:'currency',pageAmount:'amount',basis:'basis'}))put(k,d.visible[p]);
  put('raw',d.markup?JSON.stringify(d.markup,null,2):'');
  put('offerSku','');put('offerAmount','');put('offerCurrency',d.currency);
  current=name;restore=null;
  mode('raw');remember();id('schedule').open=false;
  render();
}
function confirmOverwrite(){
  return current!=='own'||window.confirm(L('载入后会替换本页输入，是否继续？','Replace your current inputs?'));
}
function loadExample(name){
  if(!confirmOverwrite()){remember();return}
  fill(exampleData(name),name);
  page('desk');
}
function edit(){
  current='own';restore=null;remember();render();
}
function data(){
  return {
    sku:val('sku'),quantity:val('quantity'),currency:val('currency'),price:val('price'),sale:val('sale'),
    at:val('at'),start:val('start'),end:val('end'),
    visible:{sku:val('pageSku'),units:val('pageUnits'),amount:val('pageAmount'),currency:val('pageCurrency'),basis:val('basis')},
    markup:inputMode==='raw'?val('raw'):{'@type':'Offer',sku:val('offerSku'),price:val('offerAmount'),priceCurrency:val('offerCurrency')},
  };
}
const fieldIds={'visible.amount':'pageAmount','visible.units':'pageUnits',markup:'raw'};
const fieldNames=()=>({
 sku:L('目标规格编号','Target SKU'),quantity:L('一套件数','Lot size'),price:L('整套原价','Lot price'),
 sale:L('整套促销价','Sale price'),at:L('核对时刻','Capture time'),start:L('促销开始','Start time'),end:L('促销结束','End time'),
 pageAmount:L('展示金额','Displayed price'),pageUnits:L('实际件数','Displayed units'),raw:'JSON-LD'
});
const errors=()=>({
 money:L('请填大于零的数字，不带货币符号。不能有超出币种精度的金额。','Use a positive decimal amount with the correct number of fractional digits and no currency sign.'),
 quantity:L('请填 1 至 999999 之间的整数。','Use a whole number between 1 and 999999.'),
 sku:L('请填写商品编号，保留前导零并区分大小写。','Enter a case-sensitive SKU, including any leading zeros.'),
 sale:L('促销价应低于原价。设置促销时段时需填写促销价。','A sale requires a price lower than the regular price.'),
 clock:L('请填写有效日期和时区，例如 2026-11-11T20:05+08:00。','Use a valid time with a UTC offset, such as 2026-11-11T20:05+08:00.'),
 interval:L('结束时刻应晚于开始时刻。','End must come after start.'),
 size:L('片段过大或嵌套过深。请只留下当前商品及其报价。','Too large or deeply nested. Keep only the product and its offers.'),
 reference:L('发现重复定义的 @id。请提供无歧义的记录。','Multiple definitions share an @id. Supply unambiguous records.'),
 markup:L('请粘贴合法的 JSON-LD 对象、数组或对应 script 标签。也可以改用手填。','Paste a JSON-LD object, array or script block, or enter an offer manually.'),
 currency:L('请选择受支持的币种。','Choose a supported currency.')
});
function texts(r){
  const currency=r.currency;
  const m=r.siblingSkus.slice(0,3).join(', ');
  return {
    pageMissing:L('补齐买家选中的规格、件数和实际看到的金额。','Fill in the SKU, quantity and price the buyer actually saw.'),
    pageSku:L('买家选中的 SKU 与商品源不同。请切到同一规格再比较。','The selected SKU differs from the catalog row. Compare the same variant.'),
    pageCurrency:L('展示金额的币种与商品源不同。先确认销售地区，不直接换汇。','The displayed currency differs. Check the market before comparing.'),
    pageQuantity:L('展示件数与商品源不同。请核实包装或起订量。','The displayed quantity differs from the catalog lot. Check pack size or minimum order.'),
    pagePrice:L('页面总价与当前商品源金额不同。对照所选规格及活动时间，保留原始页面记录。','The displayed lot total differs. Check the selected variant and promotion window, then retain the capture.'),
    pageBasis:L('确认展示金额是整套价还是单件价。','Check whether the page shows the lot or unit price.'),
    unitOnly:L('按件数换算可得 '+r.shown+' '+currency+'，仍须确认买家能否看到整套应付金额。','Multiplying the unit price gives '+r.shown+' '+currency+'. Confirm that the buyer can see a full lot price.'),
    offerMismatch:L('请在下表定位 '+r.sku+' 对应的 Offer，核实它的价格与实际选中规格。','Check the Offer tied to '+r.sku+' in the table. Confirm the selected variant and its amount.'),
    offerCurrency:L('结构化报价与商品源币种不同。请确认同一销售地区的报价。','The offer currency differs. Confirm the correct market.'),
    sibling:L('报价里确实有 '+r.expected+' '+currency+'，但属于 '+m+'。用金额搜索会选错规格。','The amount '+r.expected+' '+currency+' is present for '+m+'. Matching by amount would select the wrong SKU.'),
    noExact:L('未找到能关联到 '+r.sku+' 的报价。请补充该规格的 Product 或 Offer。','No offer is linked to '+r.sku+'. Include the Product or Offer for that variant.'),
    noOffers:L('还没有可识别的单一 Offer。请粘贴完整报价片段或手填一条。','No individual Offer was found. Add its markup or enter one manually.'),
    identityConflict:L('Product、Offer 或 itemOffered 的编号互相冲突，请先理清对应关系。','The SKU assignments conflict across Product, Offer or itemOffered. Resolve identity first.'),
    unknownSku:L('报价缺少可用的规格编号。','The offer lacks a usable SKU.'),
    unlinked:L('另有报价未能关联到商品编号，未用于金额核对。','Unidentified offers are listed but excluded from the price comparison.'),
    conditionalOffer:L('存在地区或时间限制。请人工确认报价在本地区和该时刻有效。','A region or validity rule is present. Confirm eligibility at the specified instant.'),
    ambiguous:L('同一编号出现多个不同报价，无法仅靠编号确定哪一条适用。','Multiple prices or currencies share that SKU. Identity alone does not resolve them.'),
    offerType:L('这里是汇总报价或不明确的类型。请提供含独立价格的 Offer。','An aggregate or unclear type cannot establish one price. Provide an individual Offer.'),
    complexOffer:L('这条报价带有数量条件或复杂计价方式，请确认整套固定价。','Quantity or a pricing specification needs a manual check of the lot total.'),
    offerPrice:L('报价金额或币种缺失、精度错误，或该币种暂不支持。','The price or currency is missing, unsupported or imprecise.'),
    baseStillShown:L('报价正好等于原价。可检查促销时区和模板更新时间，当前记录无法确定原因。','The offer equals the regular price. Check sale timing and template refresh. The cause remains unknown.'),
  };
}
function sourceName(){
  return (current==='own'?L('我的输入','User input'):L('模拟示例','Synthetic sample'))+' · '+
    (inputMode==='one'?L('单条手填','One typed offer'):'JSON-LD');
}
function conclusion(r){
  const status={mismatch:L('价格或规格不一致','Difference detected'),aligned:L('当前输入一致','Inputs agree'),gap:L('还缺证据','More evidence needed')}[r.status];
  let title=status,desc='';
  const set=new Set(r.findings.map(f=>f.code));
  const diff=(v)=>{
    const delta=minor(v,r.currency)-minor(r.expected,r.currency);
    const precise=decimal(delta<0n?-delta:delta,r.currency)+' '+r.currency;
    return delta>0n?L('高出 '+precise,precise+' higher'):L('低于应报价 '+precise,precise+' lower');
  };
  if(set.has('pageSku'))title=L('买家选中了另一款','A different SKU is selected');
  else if(set.has('offerMismatch'))title=L('网页报价'+diff(r.linked),'Offer is '+diff(r.linked));
  else if(set.has('pagePrice'))title=L('页面金额'+diff(r.shown),'Display is '+diff(r.shown));
  else if(set.has('ambiguous'))title=L('同一规格有多个报价','The SKU has conflicting offers');
  else if(set.has('noExact'))title=L('缺少目标规格的报价','No offer for the selected SKU');
  else if(r.status==='aligned')title=L('三处金额一致','All three amounts agree');
  else if(r.status==='gap')title=L('需要补充一项核对依据','Complete the price evidence');
  const when=r.at.replace('.000Z','Z').replace('T',' ').replace('Z',' UTC');
  desc=L('按 '+when+' 核对，'+(r.active?'采用促销价':'采用原价')+'。','Checked at '+when+' using the '+(r.active?'sale price.':'regular price.'));
  return {status,title,desc};
}
function displaySummary(r){
  const top=conclusion(r),s=id('summary');
  s.dataset.kind=r.status;
  const metric=(label,amount,cls)=>'<div><dt>'+label+'</dt><dd class="'+cls+'">'+(amount?esc(amount)+' <small>'+r.currency+'</small>':'—')+'</dd></div>';
  s.innerHTML='<div class="headline"><div class="id">'+esc(r.sku)+'　/　'+r.units+' '+L('件','units')+'</div><span class="status">'+top.status+'</span></div>'+
    '<h2>'+esc(top.title)+'</h2><p>'+esc(top.desc)+'</p><dl class="price-grid">'+
    metric(L('商品源应报价','Catalog'),r.expected,'')+
    metric(val('basis')==='unit'?L('换算总价','Calculated total'):L('页面展示价','Buyer view'),r.shown,r.shown===r.expected?'':'bad')+
    metric(L('结构化报价','Markup offer'),r.linked,r.linked===r.expected?'good':'bad')+'</dl>';
}
function displayNotes(r){
  const t=texts(r);
  const rows=r.findings.slice().sort((a,b)=>Number(b.code==='sibling')-Number(a.code==='sibling'));
  const action=current==='collision'?'<button id="fix" class="smallbtn">'+L('模拟更正一项','Try one change')+' ↗</button>':
    (restore?'<button id="undo" class="smallbtn">↶ '+L('回到原始报价','See the original')+'</button>':'');
  const part=(text,em,mark)=>'<div class="'+(em?'callout':'reason')+'"><span class="mark">'+mark+'</span><p>'+esc(text)+'</p></div>';
  let body='<div class="flex"><h2>'+L('判断依据','What to check')+'</h2>'+action+'</div>';
  if(r.status==='aligned')body+=part(current==='repair'?L('副本只改了 PINE-06 的报价，从 108.00 调至 89.40。原始记录保留在错价示例中。','The proposed copy changes only PINE-06 from 108.00 to 89.40. The original remains in the first example.'):L('在给定编号、套装件数与时刻下，三处金额和币种相符。请同时核对实际购买流程。','The three amounts and currencies agree for the supplied variant, lot and time. Confirm the actual checkout separately.'),false,'✓');
  rows.forEach((f,i)=>body+=part(t[f.code]||f.code,i===0&&r.status!=='aligned',f.code==='sibling'?'!':f.severity==='note'?'i':'→'));
  id('observations').innerHTML=body;
  if(id('fix'))id('fix').onclick=()=>{
    fill(example('repair'),'repair');restore=true;render();toast(L('只改动了模拟副本中的报价。','Only the simulated copy changed.'));
  };
  if(id('undo'))id('undo').onclick=()=>fill(example(),'collision');
}
function displayOffers(r){
  const shown=r.offers.filter(x=>x.ids.includes(r.sku)),t=texts(r);
  const rest=r.offers.filter(x=>!x.ids.includes(r.sku));
  const sorted=[...shown,...rest].slice(0,40);
  let h='<div class="flex"><h2>'+L('报价明细','Offer evidence')+'</h2><span class="aside">'+
    L('共 '+r.offers.length+' 条 · 关联 '+shown.length+' 条',r.offers.length+' offers · '+shown.length+' linked')+'</span></div>';
  if(sorted.length){
    h+='<div class="tableClip"><table><thead><tr><th>SKU</th><th>'+L('报价','Price')+'</th><th>'+L('数据位置','Source path')+'</th><th>'+L('归属','Link')+'</th></tr></thead><tbody>';
    for(const o of sorted){
      const focus=o.ids.includes(r.sku),match=focus&&r.linked===r.expected;
      const tag=o.issue?L('待核实','Check'):focus?L('目标规格','Selected'):r.siblingSkus.includes(o.sku)?L('其他规格同价','Sibling price'):L('其他规格','Other');
      h+='<tr class="'+(focus?'focus-row':'')+(match?' ok':'')+'"><td>'+esc(o.sku||o.ids.join(' / ')||'—')+'</td><td>'+esc(o.amount?o.amount+' '+o.currency:'—')+'</td><td class="path">'+esc(o.path)+'</td><td title="'+esc(o.issue?t[o.issue]:'')+'">'+tag+'</td></tr>';
    }
    h+='</tbody></table></div>';
  }
  const extra=r.offers.length>40?L('只列前 40 条，目标规格优先。','First 40 shown with linked offers first.')+' ':'';
  h+='<p class="hint">'+extra+esc(sourceName())+' · '+L('按 SKU 关联，保留前导零和大小写。','Matched by SKU, preserving case and leading zeros.')+'</p>';
  id('offersCard').innerHTML=h;
}
function render(){
  all('[aria-invalid]').forEach(e=>e.removeAttribute('aria-invalid'));
  const d=data();
  try{
    last=audit(d);displaySummary(last);displayNotes(last);displayOffers(last);
    id('activeLabel').textContent=last.active?L('使用促销价','Sale active'):L('使用原价','Regular price');
  }catch(e){
    last=null;
    const key=fieldIds[e.field]||e.field;
    if(key&&id(key))id(key).setAttribute('aria-invalid','true');
    if(key==='start'||key==='end')id('schedule').open=true;
    const reason=errors()[e.code]||L('请检查输入格式。','Please review the input.');
    id('activeLabel').textContent='';
    id('summary').dataset.kind='input';
    id('summary').innerHTML='<div class="headline"><span class="id">PRICE REPLAY</span><span class="status">'+L('等待输入','Waiting for input')+'</span></div><h2>'+L('请检查','Check ')+' '+esc(fieldNames()[key]||L('当前数据','your data'))+'</h2><p>'+esc(reason)+'</p>';
    id('observations').innerHTML='<h2>'+L('需要准备什么','What you need')+'</h2><p class="hint">'+L('商品源的一行价格、买家实际选中的规格和网页上的 Offer 金额。所有内容只在本机处理。','One catalog row, the selected SKU and the Offer amount. Nothing is uploaded.')+'</p>';
    id('offersCard').textContent='';
  }
  id('offersCard').hidden=!last;
  for(const i of ['copy','print','download'])id(i).disabled=!last;
}
