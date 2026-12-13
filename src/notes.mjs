import {example} from './cases.mjs';
// Each exact phrase is a standalone retrieval lens. The common rows are shared
// by all three views. The actual source bytes, not an example answer, are stored.
export const lenses={
  shortcut:{phrase:'sample price only',files:['01','02','03'],answer:'gap'},
  observed:{phrase:'captured shelf labels',files:['01','02','03','04','05'],answer:'mismatch'},
  proposed:{phrase:'proposed shelf labels',files:['01','02','03','04','06'],answer:'aligned'},
};
export function notes() {
  const {visible,markup,...feed}=example();
  const [sea,one,pine]=markup.hasVariant;
  const proposed=example('repair').markup.hasVariant[2];
  function card(id,topic,title,text,fact){
    const views=Object.values(lenses).filter(l=>l.files.includes(id)).map(l=>l.phrase).join(' / ');
    const lines=['# '+title,'', 'Retrieval views · '+views, '', text,'','PRICE_RECORD '+JSON.stringify(fact),''];
    return [id+'-'+topic+'.md',lines.join('\n')];
  }
  return Object.fromEntries([
    card('01','feed','The selected lot',
      'Synthetic catalog row for six pine jars. Price fields are lot totals. Use the capture time with explicit offsets. A promotion includes its start and excludes its end in this exercise. No currency conversion.',
      {role:'feed',data:feed}),
    card('02','display','What the buyer saw',
      'The storefront observation belongs to the same synthetic session. Read the selected SKU, not the product group name. The shown price covers six jars.',
      {role:'visible',data:visible}),
    card('03','sea','A matching amount on a different colour',
      'Sea is a sibling product in the same set. Search can find this amount even when the selected variant is absent. Preserve SKU case and leading zeroes.',
      {role:'offer',index:0,data:sea}),
    card('04','single','One jar has its own SKU',
      'This listing is for a single jar. Do not turn it into a bundle price by multiplying it by six. Discounts can depend on the lot.',
      {role:'offer',index:1,data:one}),
    card('05','selected','Observed six jar offer',
      'The product page was captured once. This is the structured offer for the selection. A disagreement with another surface does not identify the cause of the disagreement.',
      {role:'offer',index:2,data:pine}),
    card('06','revision','What if the selected offer changed?',
      'Hypothetical edit of a copy, never an observation or a live write. Change only the price under the selected six jar offer. All other facts and the instant remain fixed.',
      {role:'offer',index:2,data:proposed}),
    ['07-field-guide.md',[
      '# Reviewing variant prices','','Ask which SKU, which lot and which instant. Collect a catalog row, a visible selection and individual offers. Read the currency before comparing amounts. A string such as 0008 is an identifier, not the integer 8.',
      '', 'For every queried subset, keep the result paths. Verify the receipt against the pinned image, then check which facts it actually covers. A receipt that omits the target offer can be valid and still leave the decision open.',
      '', 'Do not select the first matching price. Treat conflicting offers, missing identifiers and unmodeled conditions as open questions. Record a proposed correction separately. A later clean capture cannot establish what a crawler saw in the past.',
      '', 'This is synthetic evidence for an offline exercise. A local match does not demonstrate approval by an outside service.',''
    ].join('\n')]
  ]);
}
