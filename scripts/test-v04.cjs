const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),ts=require('typescript'),{DatabaseSync}=require('node:sqlite');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'auto-v04-'));
for(const name of ['db/store.ts','lib/local-auth.ts','lib/v03-api.ts','lib/v04-api.ts','lib/autocars-api.ts']){const dest=path.join(tmp,name.replace('.ts','.js'));fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,ts.transpileModule(fs.readFileSync(name,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText);}
const {handleApi}=require(path.join(tmp,'lib/autocars-api.js'));
const sqlite=new DatabaseSync(':memory:');sqlite.exec('PRAGMA foreign_keys=ON');for(const name of fs.readdirSync('drizzle').filter(n=>n.endsWith('.sql')).sort())sqlite.exec(fs.readFileSync('drizzle/'+name,'utf8'));
const db={prepare(q){const statement=sqlite.prepare(q);let args=[];return{bind(...v){args=v;return this;},async first(){return statement.get(...args)||null;},async all(){return{results:statement.all(...args)};},async run(){return{meta:{changes:Number(statement.run(...args).changes)}};}};},async batch(items){sqlite.exec('BEGIN');try{const result=[];for(const item of items)result.push(await item.run());sqlite.exec('COMMIT');return result;}catch(e){sqlite.exec('ROLLBACK');throw e;}}};
const files=new Map();const env={DB:db,AUTO_ADMIN_EMAIL:'owner@autocars.local',AUTO_ADMIN_BOOTSTRAP_TOKEN:'this-is-a-secure-local-demo-secret',BUCKET:{async put(k,b,m){files.set(k,{b,m});},async get(k){const x=files.get(k);return x?{body:x.b,httpMetadata:x.m.httpMetadata}:null;},async head(k){return files.has(k)?{}:null;}}};
const origin='http://localhost:3000';let passed=0;
async function call(p,method='GET',body,cookie='',opts={}){const headers={Origin:origin,...opts};if(cookie)headers.Cookie=cookie;if(body!==undefined)headers['Content-Type']='application/json';const response=await handleApi(new Request(origin+p,{method,headers,...(body!==undefined?{body:JSON.stringify(body)}:{})}),env);const value=response.headers.get('content-type')?.includes('json')?await response.json():await response.text();return{status:response.status,value,cookie:response.headers.get('set-cookie')};}
async function check(p,method,body,cookie,status){const r=await call(p,method,body,cookie);assert.equal(r.status,status,`${p}: ${JSON.stringify(r.value)}`);passed++;return r.value;}
(async()=>{
 const owner={name:'Owner',email:'owner@autocars.local',password:'Password123456',bootstrapToken:env.AUTO_ADMIN_BOOTSTRAP_TOKEN},buyer={name:'Pembeli',email:'buyer@autocars.local',password:'Password123456'};
 await check('/api/auth/register','POST',owner,'',201);await check('/api/auth/register','POST',buyer,'',201);
 const admin=(await call('/api/auth/login','POST',{email:owner.email,password:owner.password})).cookie.split(';')[0],customer=(await call('/api/auth/login','POST',{email:buyer.email,password:buyer.password})).cookie.split(';')[0];
 assert.equal((await check('/api/v04/me','GET',undefined,admin,200)).role,'admin');assert.equal((await check('/api/v04/me','GET',undefined,customer,200)).staff,false);
 await check('/api/v04/analytics','GET',undefined,customer,403);await check('/api/v04/analytics','GET',undefined,admin,200);
 await check('/api/v04/crm_leads','POST',{customer_name:'Test CRM',stage:'new',phone:'0812345678'},customer,403);
 const crm=await check('/api/v04/crm_leads','POST',{customer_name:'Test CRM',stage:'new',phone:'0812345678'},admin,201);
 await check('/api/v04/crm_leads','PATCH',{id:crm.id,stage:'won'},admin,200);assert.equal((await check('/api/v04/crm_leads','GET',undefined,admin,200)).items[0].stage,'won');
 await check('/api/v04/promotions','POST',{title:'Diskon Akhir Pekan',starts_at:'2026-12-01',ends_at:'2027-01-01',discount_amount:1500000},admin,201);
 await check('/api/v04/promotions','GET',undefined,customer,200);
 const trade=await check('/api/v04/trade_ins','POST',{make:'Toyota',model:'Avanza',production_year:2020,odometer:100000,asking_price:150000000},customer,201);
 assert.equal((await check('/api/v04/trade_ins','GET',undefined,customer,200)).items.length,1);
 await check('/api/v04/trade_ins','PATCH',{id:trade.id,status:'offered',offer_price:120000000},admin,200);
 await check('/api/v04/trade_ins','GET',undefined,admin,200);
 const car=id();const now=new Date().toISOString();sqlite.prepare("INSERT INTO cars(id,brand,name,variant,year,km,transmission,fuel,engine,seats,type,color,price,image,images,tag,description,status,condition_report,created_at,updated_at) VALUES(?, 'Honda','Civic','RS',2022,10000,'Otomatis','Bensin','1500cc',5,'Sedan','Hitam',300000000,'/api/images/test.jpg','[]','','Baik','published','Baik',?,?)").run(car,now,now);
 await check('/api/v04/credit_applications','POST',{car_id:car,down_payment:50000000,tenor_months:36,monthly_income:15000000},customer,201);
 await check('/api/v04/car_reviews','POST',{car_id:car,stars:5,comment:'Mobil bagus'},customer,201);
 assert.equal((await check('/api/v04/car_reviews','GET',undefined,admin,200)).items[0].status,'pending');
 const review=(await check('/api/v04/car_reviews','GET',undefined,admin,200)).items[0];await check('/api/v04/car_reviews','PATCH',{id:review.id,status:'approved'},admin,200);
 await check('/api/v04/testdrive_slots','POST',{slot_at:'2027-02-01T09:00:00.000Z',capacity:1},admin,201);
 await check('/api/v04/logs','GET',undefined,customer,403);await check('/api/v04/logs','GET',undefined,admin,200);
 await check('/api/v04/customers','GET',undefined,admin,200);await check('/api/v04/staff','GET',undefined,admin,200);
 await check('/api/v04/staff/role','POST',{userId:sqlite.prepare('SELECT id FROM users WHERE email=?').get(buyer.email).id,role:'sales'},customer,403);
 await check('/api/v04/report?kind=cars','GET',undefined,customer,403);
 const csv=await call('/api/v04/report?kind=cars','GET',undefined,admin);assert.equal(csv.status,200);assert.match(csv.value,/Honda/);passed++;
 const backup=await call('/api/v04/backup','GET',undefined,admin);assert.equal(backup.status,200);assert.equal(backup.value.format,'AutoCars-local-v04');passed++;
 await check('/api/v04/payments','GET',undefined,customer,200);
 // Payment-proof lifecycle: upload bytes with verified signature, owner-only access, staff review.
 const buyerId=sqlite.prepare('SELECT id FROM users WHERE email=?').get(buyer.email).id;
 const rsv=crypto.randomUUID(),enq=crypto.randomUUID(),tx=crypto.randomUUID(),at=new Date().toISOString();
 sqlite.prepare("INSERT INTO enquiries(id,user_id,car_id,car_name,car_year,price,customer_name,phone,note,status,admin_note,request_key,created_at,updated_at,intent) VALUES(?,?,?,?,?,?,?,?,?,'new','',?,?,?,'purchase')").run(enq,buyerId,car,'Honda Civic',2022,300000000,'Pembeli','08123456789','',crypto.randomUUID(),at,at);
 sqlite.prepare("INSERT INTO reservations(id,car_id,enquiry_id,customer_id,status,expires_at,created_at,updated_at) VALUES(?,?,?,?,'active',?,?,?)").run(rsv,car,enq,buyerId,new Date(Date.now()+86400000).toISOString(),at,at);
 sqlite.prepare("INSERT INTO transactions(id,reservation_id,car_id,customer_id,agreed_price,payment_method,payment_status,created_at) VALUES(?,?,?,?,?,'transfer','pending',?)").run(tx,rsv,car,buyerId,300000000,at);
 const bytes=Buffer.concat([Buffer.from('%PDF-1.7\n'),Buffer.alloc(64,32)]);
 const proofResponse=await handleApi(new Request(origin+'/api/v04/payments/upload?transactionId='+tx,{method:'POST',headers:{Origin:origin,Cookie:customer,'Content-Type':'application/pdf'},body:bytes}),env);
 assert.equal(proofResponse.status,201,await proofResponse.text());passed++;
 const proof=(await check('/api/v04/payments','GET',undefined,customer,200)).payments[0];
 await check('/api/v04/payments/review','POST',{id:proof.id,status:'approved',note:'Sah'},customer,403);
 await check('/api/v04/payments/review','POST',{id:proof.id,status:'approved',note:'Sah'},admin,200);
 assert.equal((await call('/api/v04/payments/'+proof.id+'/file','GET',undefined,customer)).status,200);passed++;
 
 await check('/api/v04/payments/upload?transactionId=not-a-uuid','POST',undefined,customer,400);
 await check('/api/v04/credit_applications','POST',{car_id:'bad',down_payment:1,tenor_months:24,monthly_income:10},customer,400);
 console.log(`${passed} v0.4 integration checks passed (auth, CRM, promotions, trade-ins, credits, reviews, slots, reporting, audit, isolation, backups).`);
})().catch(err=>{console.error(err);process.exitCode=1;});function id(){return crypto.randomUUID();}
