// Runs the actual calculation/storage helpers without a browser.
// This is not a replacement for layout and end-to-end browser checks.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
const source=fs.readFileSync('public/catalog.js','utf8');
const tree=ts.createSourceFile('catalog.js',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
function helper(name){const node=tree.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text===name);assert.ok(node,'Missing helper '+name);return node.getText(tree);}
const fields={'loan-dp':{value:'30'},'loan-rate':{value:'5'},'loan-months':{value:'36'},'loan-result':{innerHTML:'',textContent:''}};
const context=vm.createContext({selectedCar:{price:200000000},$:id=>fields[id],rupiah:value=>new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(value),localStorage:{getItem(){return '["same","same","another"]';}}});
vm.runInContext(helper('updateLoan')+'\n'+helper('stored'),context);
vm.runInContext('updateLoan()',context);
assert.match(fields['loan-result'].innerHTML,/4\.472\.222/); // (140m + 21m) / 36
assert.match(fields['loan-result'].innerHTML,/221\.000\.000/); // DP + financed total
fields['loan-rate'].value='0';vm.runInContext('updateLoan()',context);assert.match(fields['loan-result'].innerHTML,/3\.888\.889/);
fields['loan-dp'].value='100';vm.runInContext('updateLoan()',context);assert.match(fields['loan-result'].innerHTML,/<strong>Rp\s*0/);
fields['loan-dp'].value='101';vm.runInContext('updateLoan()',context);assert.match(fields['loan-result'].textContent,/0–100%/);
fields['loan-dp'].value='30';fields['loan-rate'].value='';vm.runInContext('updateLoan()',context);assert.match(fields['loan-result'].textContent,/0–100%/);
assert.equal(vm.runInContext('stored("test",100).join(",")',context),'same,another');
context.localStorage.getItem=()=>'{broken';assert.equal(vm.runInContext('stored("test",100).length',context),0);
context.localStorage.getItem=()=>'{"not":"an array"}';assert.equal(vm.runInContext('stored("test",100).length',context),0);
context.localStorage.getItem=()=>{throw new Error('storage denied');};assert.equal(vm.runInContext('stored("test",100).length',context),0);
context.localStorage.getItem=()=>JSON.stringify(['one','two','three','four']);assert.equal(vm.runInContext('stored("test",3).length',context),3);
console.log('11 catalog checks passed: loan arithmetic, zero interest, full DP, invalid input, corrupted storage, storage denial, deduplication and selection limit.');
