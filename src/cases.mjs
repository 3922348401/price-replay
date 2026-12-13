/** Original synthetic captures. Prices are total amounts for the specified lot. */
const group={
  '@context':'https://schema.org',
  '@type':'ProductGroup',
  name:'Studio pigment sets',
  productGroupID:'STUDIO',
  hasVariant:[
    {'@type':'Product',sku:'SEA-06',name:'Sea • six jars',
      offers:{'@type':'Offer',price:'89.40',priceCurrency:'CNY'}},
    {'@type':'Product',sku:'PINE-01',name:'Pine • one jar',
      offers:{'@type':'Offer',price:'18.00',priceCurrency:'CNY'}},
    {'@type':'Product',sku:'PINE-06',name:'Pine • six jars',
      offers:{'@type':'Offer',price:'108.00',priceCurrency:'CNY'}},
  ]
};
export const baseCase={
  sku:'PINE-06',quantity:6,currency:'CNY',price:'108.00',sale:'89.40',
  start:'2026-11-11T20:00:00+08:00',end:'2026-11-12T00:00:00+08:00',at:'2026-11-11T12:05:00Z',
  visible:{sku:'PINE-06',units:6,currency:'CNY',amount:'89.40',basis:'total'},
  markup:group,
};
export const scenarios=['collision','repair','orphan','ambiguous','unit','preSale','switch'];
export function example(name='collision') {
  const d=structuredClone(baseCase);
  const target=d.markup.hasVariant[2];
  switch(name){
    case 'collision': break;
    case 'repair':target.offers.price='89.40';break;
    case 'orphan':delete target.sku;break;
    case 'ambiguous':target.offers=[target.offers,{...target.offers,price:'89.40'}];break;
    case 'unit':target.offers.price='89.40';d.visible.amount='14.90';d.visible.basis='unit';break;
    case 'preSale':d.at='2026-11-11T11:59:00Z';d.visible.amount='108.00';break;
    case 'switch':target.offers.price='89.40';d.visible.sku='SEA-06';break;
    default: throw new RangeError('Unknown capture');
  }
  return d;
}
