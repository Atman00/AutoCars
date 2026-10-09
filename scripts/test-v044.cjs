const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const metricsFile = path.join(root, 'lib/v044-dashboard-data.ts');
const transpiled = ts.transpileModule(fs.readFileSync(metricsFile, 'utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
const moduleShim = {exports:{}};
new Function('module', 'exports', 'require', transpiled)(moduleShim, moduleShim.exports, require);
const {summary, moneyIDR, monthSeries, normalizeAnalytics} = moduleShim.exports;
let checks = 0;
const check = (name, fn) => {fn();checks++; console.log('ok', checks, '-', name);};
const sample = {
 cars:[{status:'published',count:2},{status:'draft',count:1},{status:'sold',count:1}],
 leads:[{stage:'new',count:3},{stage:'won',count:2}],
 transactions:[{payment_status:'pending',count:4,amount:1000000000},{payment_status:'verified',count:2,amount:450000000}],
 monthly:[{month:'2026-09',count:1,revenue:200000000},{month:'2026-10',count:1,revenue:250000000}]
};
check('sum counts and published stock',()=>assert.equal(summary(sample).totalCars,4));
check('published status only',()=>assert.equal(summary(sample).publishedCars,2));
check('pending transactions',()=>assert.equal(summary(sample).pendingTransactions,4));
check('verified revenue excludes pending amounts',()=>assert.equal(summary(sample).verifiedRevenue,450000000));
check('conversion leads use won stage',()=>assert.equal(summary(sample).wonLeads,2));
check('sort monthly data chronologically',()=>assert.equal(monthSeries({...sample,monthly:sample.monthly.slice().reverse()})[0].month,'2026-09'));
check('invalid month filtered',()=>assert.equal(monthSeries({...sample,monthly:[{month:'2026-23',count:1,revenue:10}]}).length,0));
check('empty analytics safe',()=>assert.equal(summary(normalizeAnalytics(null)).verifiedRevenue,0));
check('negative amounts rejected',()=>assert.equal(summary({...sample,transactions:[{payment_status:'verified',count:1,amount:-100}]}).verifiedRevenue,0));
check('currency formatted Rupiah',()=>assert.match(moneyIDR(50000),/50\.000/));
const ui = fs.readFileSync(path.join(root,'app/v04/dashboard.tsx'),'utf8');
check('analytics not rendered as raw JSON',()=>assert.doesNotMatch(ui,/JSON\.stringify\(val,null,2\)/));
check('report CSV endpoints preserved',()=>assert.match(ui,/\/api\/v04\/report\?kind=/));
check('proof upload endpoint preserved',()=>assert.match(ui,/\/api\/v04\/payments\/upload\?transactionId=/));
check('staff role endpoint preserved',()=>assert.match(ui,/staff\/role/));
check('no destructive database migrations',()=>assert.doesNotMatch(ui,/DROP TABLE|DELETE FROM users/));
console.log(`AutoCars v0.4.4: ${checks} checks passed.`);
