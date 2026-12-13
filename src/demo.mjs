import {audit} from './audit.mjs';
import {example,scenarios} from './cases.mjs';
console.table(scenarios.map(id=>{
  const r=audit(example(id));
  return {case:id,sku:r.sku,expected:r.expected,visible:r.shown,structured:r.linked,decision:r.status,why:r.findings.map(f=>f.code).join(', ')};
}));
