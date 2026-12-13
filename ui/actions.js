function reportText(){
  const r=last,d=data(),n=conclusion(r),t=texts(r);
  const show=x=>x?x+' '+r.currency:L('无法确认','Unknown');
  return [
    L('价签回放 · 单个规格核价单','Price Replay · Variant check'),
    sourceName(),n.status+' · '+n.title,n.desc,'',
    'SKU  '+r.sku+'  × '+r.units,
    L('原价','List')+'   '+show(r.base),
    L('促销价','Sale')+'   '+(d.sale?d.sale+' '+r.currency:'—'),
    L('促销区间','Window')+'   '+(d.start?'['+d.start+', '+d.end+')':'—'),
    L('商品源应报价','Catalog')+'   '+show(r.expected),
    L('买家所选','Buyer selection')+'   '+(d.visible.sku||'—')+'  × '+(d.visible.units||'—')+'   '+(d.visible.amount||'—')+' '+d.visible.currency+'  '+(d.visible.basis==='unit'?L('单件','unit'):L('整套','lot')),
    L('展示总价','Display total')+'   '+show(r.shown),
    L('目标结构化报价','Linked offer')+'   '+show(r.linked),'',
    ...r.findings.map(f=>'• '+t[f.code]),'',
    L('报价位置','Offer paths'),
    ...r.offers.map(o=>[o.path,o.ids.join(' / ')||'—',o.amount||'—',o.currency,o.issue?t[o.issue]:''].join('   ')),
    '',L('这份记录只反映提供的输入。未访问外部平台、核验结账或确认收录。','This record covers the supplied inputs. No external review, indexing or checkout was verified.')
  ].join('\n');
}
function download(text,filename){
  const url=URL.createObjectURL(new Blob(['\ufeff',text],{type:'text/plain;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}
function renderLab(){
  const names={
    shortcut:[L('只查相邻规格','The nearby price'),L('证据不足','Insufficient'),L('金额命中 89.40 元，记录却只给出了 SEA-06 的报价。缺少目标规格时，不能确认 PINE-06 的报价。','A price of 89.40 appears on SEA-06. The returned evidence contains no offer for PINE-06.')],
    observed:[L('查目标规格','The selected offer'),L('价差 18.60 元','CNY 18.60 apart'),L('选中的 PINE-06 应为促销价 89.40 元。它对应的结构化报价仍为 108 元。','PINE-06 is on sale for 89.40 at the observation time. Its structured offer says 108.00.')],
    proposed:[L('只改一处报价','A single edit'),L('副本金额一致','Aligned simulation'),L('在模拟副本中只修正目标报价，三个金额才一致。无法据此声称商家已完成修复。','Changing the target price in a copy brings all three amounts into agreement. The observed offer remains unchanged.')]
  };
  id('proofCards').innerHTML=Object.entries(names).map(([key,[label,tag,body]],i)=>{
    const x=proofData.examples[key];
    return '<article><span class="step">0'+(i+1)+'　/　'+x.sources.length+' '+L('份记录','sources')+'</span><h2>'+label+'</h2><div class="badge">'+tag+'</div><p>'+body+'</p>'+
      '<details><summary>'+L('查看证据来源','Source records')+'</summary><code>'+esc(x.query)+'</code><code>'+esc(x.sources.join('\n')).replace(/\n/g,'<br>')+'</code>'+
      '<span class="hint">receiptId</span><code>'+x.receiptId+'</code><span class="hint">bundleSha256</span><code>'+x.digest+'</code></details>'+
      '<button class="btn" data-view="'+fixed[key]+'">'+L('载入这组数据','Open this capture')+' ↗</button></article>';
  }).join('');
  id('pins').innerHTML='<b>sha256</b><code>'+proofData.pin.sha256+'</code><b>stateRoot</b><code>'+proofData.pin.stateRoot+'</code>';
  for(const b of all('[data-view]'))b.onclick=()=>loadExample(b.dataset.view);
}
function renderInstructions(){
  const rows=[
    [L('填入商品源','Copy a catalog row'),
     L('从商品表复制目标规格的 SKU、整套价格和核对时刻。若买家至少要买六支，填写六支起售的总价和件数 6。','Copy the target SKU, lot price and time from the same market. If six items are sold together, use the total for six.'),
     L('促销时段需写全日期、时间和偏移量。示例中的两个时刻相差 5 分钟。','Specify the full date, time and offset. The two example instants are five minutes apart.'),
     '2026-11-11T20:00+08:00\n2026-11-11T12:05Z'],
    [L('看买家实际选中哪一款','Check the selection'),
     L('在商品详情页切到目标颜色、尺寸或包装，再记录选中的 SKU、数量、币种与显示金额。切换前后金额相同也要核对编号。','Select the color, size or pack on the product page. Record the actual SKU, units, currency and amount, even if the amount stays the same.'),
     L('若看到的是单件价，选“单件价”。工具会显示换算总价，同时提醒确认整套价格是否可见。','If only a unit price is shown, choose Each. Review the computed total and confirm the buyer can see a full lot price.'),
     'PINE-06\n14.90 × 6 = 89.40 CNY'],
    [L('找网页报价','Find the markup'),
     L('在已获授权或公开的商品页查看网页源代码，搜索 application/ld+json。将含有 Product 和 Offer 的 JSON 片段粘贴到核价台。','On a public or authorized product page, view the source and find application/ld+json. Copy the JSON containing the Product and Offer.'),
     L('可粘贴数组或多个 JSON-LD 脚本片段。只有截图时可手动填入确认过的 Offer 编号、金额和币种。','Paste an array or several JSON-LD blocks. You can also transcribe a known Offer with its SKU, amount and currency.'),
     '{"@type":"Offer",\n "sku":"PINE-06",\n "price":"108.00",\n "priceCurrency":"CNY"}']
  ];
  id('instructions').innerHTML=rows.map(([h,p,q,c],i)=>'<article><span class="step">0'+(i+1)+'</span><h2>'+h+'</h2><p>'+p+'</p><p>'+q+'</p><code>'+esc(c)+'</code></article>').join('');
}
function language(toEnglish){
  clearTimeout(timer);id('toast').textContent='';
  english=toEnglish;document.documentElement.lang=english?'en':'zh-CN';
  document.title=L('价签回放 · Price Replay','Price Replay · Variant check');
  for(const [e,cn,en] of labels)e.textContent=L(cn,en);
  id('lang').textContent=L('EN','中文');id('lang').lang=english?'zh-CN':'en';
  presetList();remember();renderLab();renderInstructions();render();
}
for(const x of all('.currency'))for(const c of Object.keys(currencies))x.add(new Option(c,c));
for(const b of all('[data-page]'))b.onclick=()=>page(b.dataset.page,true);
id('back').onclick=()=>page('desk',true);
id('lang').onclick=()=>language(!english);
id('pasteGuide').onclick=()=>page('guide',true);
id('example').onchange=e=>loadExample(e.target.value);
id('same').onclick=()=>{
  put('pageSku',val('sku'));put('pageUnits',val('quantity'));put('pageCurrency',val('currency'));edit();
  toast(L('已复制规格、件数与币种，金额需单独核实。','SKU, lot and currency copied. Check the amount separately.'));
};
id('new').onclick=()=>{
  if(!confirmOverwrite())return;
  fill({quantity:1,currency:'CNY',at:new Date().toISOString().replace(/\.\d{3}Z$/,'Z'),visible:{units:1,currency:'CNY',basis:'total'}},'own');
  id('sku').focus();
};
id('oneMode').onclick=()=>{if(inputMode!=='one'){mode('one');edit()}};
id('rawMode').onclick=()=>{if(inputMode!=='raw'){mode('raw');edit()}};
id('download').onclick=()=>{if(last)download(reportText(),'PriceReplay-'+last.at.slice(0,10)+'.txt')};
id('copy').onclick=async()=>{
  if(!last)return;
  try{await navigator.clipboard.writeText(reportText());toast(L('已复制核价单。','Summary copied.'))}
  catch{toast(L('浏览器未允许复制，请下载核价单。','Clipboard unavailable. Please save the report.'))}
};
id('print').onclick=()=>{if(last)window.print()};
id('openFile').onclick=()=>id('file').click();
id('file').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';
  if(!file)return;
  if(file.size>4e6){toast(errors().size);return}
  try{
    const raw=await file.text();parseMarkup(raw);
    if(current==='own' && val('raw') && !window.confirm(L('替换当前报价片段？','Replace the markup?')))return;
    put('raw',raw);edit();
  }catch(e){toast(errors()[e.code]||errors().markup)}
};
id('format').onclick=()=>{
  try{const pretty=JSON.stringify(parseMarkup(val('raw')),null,2);if(pretty.length>1000000)throw {code:'size'};put('raw',pretty);render()}
  catch(e){toast(errors()[e.code]||errors().markup)}
};
for(const x of all('#inputs input:not([type=file]),#inputs select,#inputs textarea')){
  x.addEventListener(x.tagName==='SELECT'?'change':'input',edit);
}
presetList();renderLab();renderInstructions();fill(example(),'collision');
