// Self-hosted authentication: password hashing with WebCrypto PBKDF2 and server-side opaque sessions.
export type DB = D1Database;
export type CurrentUser = {id:string|null;email:string|null;name:string|null;role?:string;isAdmin:boolean;isStaff?:boolean};
const enc=new TextEncoder();
const hex=(bytes:Uint8Array)=>Array.from(bytes).map(n=>n.toString(16).padStart(2,'0')).join('');
function byteArray(text:string){if(!/^[a-f0-9]+$/i.test(text)||text.length%2)throw new Error('Invalid hash');return new Uint8Array(text.match(/../g)!.map(h=>parseInt(h,16)));}
export async function sha256(value:string){return hex(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(value))));}
// The existing PBKDF2 (210,000 iterations) is retained ONLY for accounts
// created without a server-side pepper (the localhost release). Cloudflare's
// production runtime rejects a single PBKDF2 operation over 100,000 rounds.
// Cloud accounts instead use a random salt, a server-secret HMAC (pepper),
// and a bounded PBKDF2 operation compatible with the Workers Free CPU limit.
// The secret is NOT stored in D1 or the repository. Keep it safe and backed up:
// if it is lost, online password verification cannot succeed.
const pepperedPrefix='pbkdf2-peppered-v1$';
const pepperedIterations=12000;
export async function passwordHash(password:string,salt:string,pepper?:string,storedHash?:string){
 const usePepperedHash=storedHash?storedHash.startsWith(pepperedPrefix):Boolean(pepper);
 if(usePepperedHash){
  if(!pepper||pepper.length<32)throw new Error('AUTO_PASSWORD_PEPPER_MISSING');
  const key=await crypto.subtle.importKey('raw',enc.encode(pepper),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const mixed=await crypto.subtle.sign('HMAC',key,enc.encode('AutoCars-password-v1\u0000'+password));
  const derivedKey=await crypto.subtle.importKey('raw',mixed,'PBKDF2',false,['deriveBits']);
  const result=await crypto.subtle.deriveBits({name:'PBKDF2',salt:byteArray(salt),iterations:pepperedIterations,hash:'SHA-256'},derivedKey,256);
  return pepperedPrefix+hex(new Uint8Array(result));
 }
 const key=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits']);
 const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:byteArray(salt),iterations:210000,hash:'SHA-256'},key,256);
 return hex(new Uint8Array(bits));
}
export function newSalt(){return hex(crypto.getRandomValues(new Uint8Array(16)));}
export function secureEqual(a:string,b:string){if(a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;}
function cookie(request:Request,name:string){return (request.headers.get('cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(name+'='))?.slice(name.length+1)||'';}
export const cookieName='autocars_session';
export function setSessionCookie(token:string,request:Request,expire=false){const secure=new URL(request.url).protocol==='https:'?'; Secure':'';return `${cookieName}=${expire?'':token}; Path=/; HttpOnly; SameSite=Lax${secure}; ${expire?'Max-Age=0':'Max-Age=604800'}`;}
export function newSessionToken(){return hex(crypto.getRandomValues(new Uint8Array(32)));}
export async function localIdentity(request:Request,db:DB):Promise<CurrentUser>{
 const token=cookie(request,cookieName);
 if(!/^[a-f0-9]{64}$/.test(token))return{id:null,email:null,name:null,role:'guest',isAdmin:false,isStaff:false};
 const row=await db.prepare('SELECT users.id,users.email,users.full_name,users.role FROM sessions JOIN users ON users.id=sessions.user_id WHERE sessions.token_hash=? AND sessions.expires_at>?').bind(await sha256(token),new Date().toISOString()).first<{id:string;email:string;full_name:string;role:string}>();
 return row?{id:row.id,email:row.email,name:row.full_name,role:row.role,isAdmin:row.role==='admin'||row.role==='owner',isStaff:['admin','owner','sales'].includes(row.role)}:{id:null,email:null,name:null,role:'guest',isAdmin:false,isStaff:false};
}
export async function createSession(db:DB,userId:string,request:Request){const token=newSessionToken(),now=new Date(),expires=new Date(now.getTime()+7*86400000).toISOString();await db.prepare('INSERT INTO sessions(token_hash,user_id,expires_at,created_at) VALUES(?,?,?,?)').bind(await sha256(token),userId,expires,now.toISOString()).run();return setSessionCookie(token,request);}
export async function deleteSession(db:DB,request:Request){const token=cookie(request,cookieName);if(/^[a-f0-9]{64}$/.test(token))await db.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await sha256(token)).run();return setSessionCookie('',request,true);}
