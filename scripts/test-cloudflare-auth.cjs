// AutoCars Cloudflare registration/login regression test; no live Cloudflare needed.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const ts=require('typescript');
const {DatabaseSync}=require('node:sqlite');
const directory=fs.mkdtempSync(path.join(os.tmpdir(),'autocars-cloud-auth-'));
for(const file of ['db/store.ts','lib/local-auth.ts','lib/v03-api.ts','lib/v04-api.ts','lib/autocars-api.ts']){
  const target=path.join(directory,file.replace(/\.ts$/,'.js'));
  fs.mkdirSync(path.dirname(target),{recursive:true});
  const code=fs.readFileSync(file,'utf8');
  fs.writeFileSync(target,ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText);
}
const {handleApi}=require(path.join(directory,'lib/autocars-api.js'));
const sqlite=new DatabaseSync(':memory:');
sqlite.exec('PRAGMA foreign_keys=ON');
for(const file of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())sqlite.exec(fs.readFileSync(path.join('drizzle',file),'utf8'));
const DB={prepare(query){const stmt=sqlite.prepare(query);let values=[];return{
 bind(...args){values=args;return this;},async first(){return stmt.get(...values)||null;},async all(){return{results:stmt.all(...values)};},async run(){return{meta:{changes:Number(stmt.run(...values).changes)}};}
};},async batch(statements){sqlite.exec('BEGIN');try{const results=[];for(const statement of statements)results.push(await statement.run());sqlite.exec('COMMIT');return results;}catch(error){sqlite.exec('ROLLBACK');throw error;}}};
const pepper='unit-test-only-key-64-characters-0123456789abcdef0123456789abcdef';
const env={DB,AUTO_PASSWORD_PEPPER:pepper,AUTO_ADMIN_EMAIL:'owner@test.example',AUTO_ADMIN_BOOTSTRAP_TOKEN:'unit-test-bootstrap-secret',BUCKET:{async get(){return null;}}};
const origin='https://autocars-web.unit-test.workers.dev';
let checks=0;
async function call(route,method='GET',payload,cookie=''){
 const headers={Origin:origin};if(payload)headers['Content-Type']='application/json';if(cookie)headers.Cookie=cookie;
 const result=await handleApi(new Request(origin+route,{method,headers,...(payload?{body:JSON.stringify(payload)}:{})}),env);
 return{status:result.status,data:await result.json(),cookie:result.headers.get('set-cookie')};
}
function expect(result,status){assert.equal(result.status,status,JSON.stringify(result.data));checks++;return result;}
(async()=>{
 const {passwordHash,newSalt}=require(path.join(directory,'lib/local-auth.js'));
 const salt=newSalt();const one=await passwordHash('Password123456',salt,pepper);
 assert.match(one,/^pbkdf2-peppered-v1\$[0-9a-f]{64}$/);checks++;
 assert.equal(one,await passwordHash('Password123456',salt,pepper,one));checks++;
 assert.notEqual(one,await passwordHash('WrongPassword123',salt,pepper,one));checks++;
 assert.notEqual(one,await passwordHash('Password123456',newSalt(),pepper));checks++;
 await assert.rejects(passwordHash('Password123456',salt,'short'),/AUTO_PASSWORD_PEPPER_MISSING/);checks++;
 const old=await passwordHash('Password123456',salt);
 assert.match(old,/^[0-9a-f]{64}$/);checks++;
 assert.equal(old,await passwordHash('Password123456',salt,pepper,old));checks++;
 // Missing pepper returns a controlled message rather than a legacy PBKDF2 attempt in production.
 const savedPepper=env.AUTO_PASSWORD_PEPPER;env.AUTO_PASSWORD_PEPPER='';
 expect(await call('/api/auth/me'),503);
 env.AUTO_PASSWORD_PEPPER=savedPepper;
 expect(await call('/api/auth/me'),200);
 const owner={name:'Owner AutoCars',email:'owner@test.example',password:'Password123456',bootstrapToken:'unit-test-bootstrap-secret'};
 expect(await call('/api/auth/register','POST',owner),201);
 const stored=sqlite.prepare('SELECT password_hash FROM users WHERE email=?').get(owner.email).password_hash;
 assert.match(stored,/^pbkdf2-peppered-v1\$/);checks++;
 expect(await call('/api/auth/register','POST',owner),403);
 expect(await call('/api/auth/login','POST',{email:owner.email,password:'WrongPassword123'}),401);
 const login=expect(await call('/api/auth/login','POST',{email:owner.email,password:owner.password}),200);
 assert.match(login.cookie,/HttpOnly/);checks++;
 assert.equal(expect(await call('/api/auth/me','GET',undefined,login.cookie.split(';')[0]),200).data.user.isAdmin,true);checks++;
 expect(await call('/api/auth/register','POST',{name:'Buyer',email:'buyer@test.example',password:'Password123456'}),201);
 expect(await call('/api/auth/login','POST',{email:'buyer@test.example',password:'Password123456'}),200);
 console.log(`PASS: ${checks} Cloudflare-auth integration checks (password format, existing local hash, owner/customer register, login, cookie session, missing secret).`);
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>{sqlite.close();fs.rmSync(directory,{recursive:true,force:true});});
