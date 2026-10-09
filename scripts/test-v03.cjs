// Integration tests for the local-account release: real routes + in-memory SQLite.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),ts=require('typescript');
const {DatabaseSync}=require('node:sqlite');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'autocars-v03-'));
for(const name of ['db/store.ts','lib/local-auth.ts','lib/v03-api.ts','lib/v04-api.ts','lib/autocars-api.ts']){const target=path.join(tmp,name.replace('.ts','.js'));fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,ts.transpileModule(fs.readFileSync(name,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText);}
const {handleApi}=require(path.join(tmp,'lib/autocars-api.js'));const sqlite=new DatabaseSync(':memory:');sqlite.exec('PRAGMA foreign_keys=ON');for(const file of fs.readdirSync('drizzle').filter(x=>x.endsWith('.sql')).sort())sqlite.exec(fs.readFileSync('drizzle/'+file,'utf8'));
const db={prepare(query){const statement=sqlite.prepare(query);let binds=[];return{bind(...values){binds=values;return this;},async first(){return statement.get(...binds)||null;},async all(){return{results:statement.all(...binds)};},async run(){return{meta:{changes:Number(statement.run(...binds).changes)}};}};},async batch(statements){sqlite.exec('BEGIN');try{const result=[];for(const statement of statements)result.push(await statement.run());sqlite.exec('COMMIT');return result;}catch(error){sqlite.exec('ROLLBACK');throw error;}}};
const env={DB:db,AUTO_ADMIN_EMAIL:'owner@test.com',AUTO_ADMIN_BOOTSTRAP_TOKEN:'test-activation-code',BUCKET:{async head(){return true;}}};
const ORIGIN='https://autocars.test';let count=0;
async function call(endpoint,method='GET',value,cookie='',extra={}){const headers={Origin:ORIGIN,...extra};if(cookie)headers.Cookie=cookie;if(value!==undefined)headers['Content-Type']='application/json';const response=await handleApi(new Request(ORIGIN+endpoint,{method,headers,...(value!==undefined?{body:JSON.stringify(value)}:{})}),env);const data=response.headers.get('content-type')?.startsWith('application/json')?await response.json():await response.text();return{status:response.status,data,cookie:response.headers.get('set-cookie')||''};}
function ok(result,status){assert.equal(result.status,status,JSON.stringify(result.data));count++;return result;}
const owner={name:'Pemilik AutoCars',email:'owner@test.com',password:'KataSandi12345',bootstrapToken:'test-activation-code'};
(async()=>{
 ok(await call('/api/auth/register','POST',{...owner,bootstrapToken:'wrong'}),403);
 ok(await call('/api/auth/register','POST',owner),201);
 ok(await call('/api/auth/register','POST',{...owner,email:'fake@test.com'}),403);
 ok(await call('/api/auth/register','POST',{name:'Pelanggan Uji',email:'buyer@test.com',password:'Password12345'}),201);
 ok(await call('/api/auth/login','POST',{email:'buyer@test.com',password:'wrong'}),401);
 let admin=ok(await call('/api/auth/login','POST',{email:owner.email,password:owner.password}),200);let buyer=ok(await call('/api/auth/login','POST',{email:'buyer@test.com',password:'Password12345'}),200);
 assert.match(admin.cookie,/HttpOnly/);assert.match(buyer.cookie,/SameSite=Lax/);
 let adminCookie=admin.cookie.split(';')[0],buyerCookie=buyer.cookie.split(';')[0];
 assert.equal(ok(await call('/api/me','GET',undefined,buyerCookie),200).data.isAdmin,false);
 assert.equal(ok(await call('/api/me','GET',undefined,'',{'oai-authenticated-user-id':'forged','oai-authenticated-user-email':'owner@test.com'}),200).data.signedIn,false);
 ok(await call('/api/admin/cars','GET',undefined,buyerCookie),403);
 ok(await call('/api/auth/login','POST',{email:owner.email,password:owner.password},'',{Origin:'https://other.test'}),403);
 ok(await call('/api/profile','PATCH',{name:'Pelanggan Revisi',phone:'081234567890'},buyerCookie),200);
 assert.equal(ok(await call('/api/profile','GET',undefined,buyerCookie),200).data.profile.full_name,'Pelanggan Revisi');
 const carId=crypto.randomUUID(),stamp=new Date().toISOString();
 sqlite.prepare("INSERT INTO cars (id,brand,name,variant,year,km,transmission,fuel,engine,seats,type,color,price,image,images,tag,description,status,condition_report,created_at,updated_at) VALUES (?, 'Honda','Civic','RS',2023,10000,'Otomatis','Bensin','1500cc',5,'Sedan','Putih',350000000,'/api/images/test.jpg','[]','','OK','published','Servis berkala',?,?)").run(carId,stamp,stamp);
 const enquiry=ok(await call('/api/enquiries','POST',{carId,name:'Pelanggan Revisi',phone:'081234567890',note:'Lihat unit',intent:'purchase',consent:true,requestKey:crypto.randomUUID()},buyerCookie),201).data.id;
 let reserv=ok(await call('/api/admin/reservations','POST',{enquiryId:enquiry,days:2},adminCookie),201).data.id;
 assert.equal(ok(await call('/api/cars','GET'),200).data.total,0);
 assert.equal(ok(await call('/api/reservations','GET',undefined,buyerCookie),200).data.reservations.length,1);
 ok(await call('/api/admin/reservations','POST',{enquiryId:enquiry,days:2},adminCookie),409);
 const tx=ok(await call('/api/admin/transactions','POST',{reservationId:reserv,agreedPrice:320000000,paymentMethod:'transfer'},adminCookie),201).data.id;
 ok(await call('/api/admin/transactions','POST',{reservationId:reserv,agreedPrice:320000000,paymentMethod:'transfer'},adminCookie),409);
 ok(await call('/api/transactions/'+tx+'/invoice','GET',undefined,buyerCookie),409);
 ok(await call('/api/admin/transactions/'+tx+'/verify','POST',{reference:'BANK-1234',confirmed:false},adminCookie),400);
 ok(await call('/api/admin/transactions/'+tx+'/verify','POST',{reference:'BANK-1234',confirmed:true},adminCookie),200);
 ok(await call('/api/admin/transactions/'+tx+'/verify','POST',{reference:'BANK-1234',confirmed:true},adminCookie),409);
 assert.match(ok(await call('/api/transactions/'+tx+'/invoice','GET',undefined,buyerCookie),200).data,/Ringkasan Transaksi/);
 ok(await call('/api/transactions/'+tx+'/invoice','GET'),401);
 assert.equal(ok(await call('/api/transactions','GET',undefined,buyerCookie),200).data.transactions[0].payment_status,'verified');
 assert.equal(ok(await call('/api/notifications','GET',undefined,buyerCookie),200).data.notifications.length,3);
 const notes=ok(await call('/api/notifications','GET',undefined,buyerCookie),200).data.notifications;
 ok(await call('/api/notifications/'+notes[0].id+'/read','POST',{},buyerCookie),200);
 assert.ok(ok(await call('/api/notifications','GET',undefined,buyerCookie),200).data.notifications[0].read_at);
 ok(await call('/api/auth/logout','POST',{},buyerCookie),200);
 assert.equal(ok(await call('/api/me','GET',undefined,buyerCookie),200).data.signedIn,false);
 // A second reservation automatically expires and unlocks stock on the next catalog request.
 const car2=crypto.randomUUID();sqlite.prepare("INSERT INTO cars (id,brand,name,variant,year,km,transmission,fuel,engine,seats,type,color,price,image,images,tag,description,status,condition_report,created_at,updated_at) VALUES (?, 'Toyota','Avanza','Veloz',2022,15000,'Otomatis','Bensin','1500cc',7,'MPV','Hitam',245000000,'/api/images/test.jpg','[]','','OK','published','Baik',?,?)").run(car2,stamp,stamp);
 const login2=ok(await call('/api/auth/login','POST',{email:'buyer@test.com',password:'Password12345'}),200);buyerCookie=login2.cookie.split(';')[0];
 const enquiry2=ok(await call('/api/enquiries','POST',{carId:car2,name:'Pelanggan Revisi',phone:'081234567890',note:'Cek',intent:'purchase',consent:true,requestKey:crypto.randomUUID()},buyerCookie),201).data.id;
 const reserv2=ok(await call('/api/admin/reservations','POST',{enquiryId:enquiry2,days:1},adminCookie),201).data.id;
 sqlite.prepare("UPDATE reservations SET expires_at='2020-01-01T00:00:00.000Z' WHERE id=?").run(reserv2);
 assert.equal(ok(await call('/api/cars','GET'),200).data.total,1);
 assert.equal(sqlite.prepare('SELECT status FROM reservations WHERE id=?').get(reserv2).status,'expired');
 console.log(`${count} AutoCars 0.3 integration checks passed: signup, admin bootstrap, session cookies, spoofed headers, CSRF, profile, reservation, stock lock, transactions, manual payment verification, invoice permissions, notifications, logout.`);
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>fs.rmSync(tmp,{recursive:true,force:true}));
