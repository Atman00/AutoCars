import {createSession,deleteSession,localIdentity,newSalt,passwordHash,secureEqual,setSessionCookie} from './local-auth';

type Env={DB?:D1Database;AUTO_ADMIN_EMAIL?:string;AUTO_ADMIN_BOOTSTRAP_TOKEN?:string;AUTO_PASSWORD_PEPPER?:string};
type Actor={id:string|null;email:string|null;name?:string|null;isAdmin:boolean};
const respond=(value:unknown,status=200,headers:Record<string,string>={})=>Response.json(value,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers}});
const err=(status:number,message:string)=>respond({error:message},status);
const now=()=>new Date().toISOString();
const uuid=(v:unknown)=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const str=(value:unknown,max:number)=>typeof value==='string'&&value.trim().length<=max?value.trim():null;
const validEmail=(v:unknown)=>typeof v==='string'&&v.length<=150&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const notify=async(db:D1Database,id:string,title:string,message:string)=>{try{await db.prepare('INSERT INTO notifications(id,user_id,title,message,created_at) VALUES(?,?,?,?,?)').bind(crypto.randomUUID(),id,title,message.slice(0,500),now()).run();}catch(error){console.warn('AutoCars notification not saved',error instanceof Error?error.message:'unknown');}};
const esc=(v:unknown)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
async function inputData(request:Request){if(!request.headers.get('content-type')?.startsWith('application/json'))return null;if(Number(request.headers.get('content-length')||0)>12000)return null;const content=await request.text();if(content.length>12000)return null;try{const data=JSON.parse(content);return data&&typeof data==='object'&&!Array.isArray(data)?data:null;}catch{return null;}}
export async function currentIdentity(request:Request,env:Env):Promise<Actor>{
 if(env.DB){return localIdentity(request,env.DB);}
 return{id:null,email:null,name:null,isAdmin:false};
}
export async function v03Api(request:Request,env:Env,user:Actor):Promise<Response|null>{
 const url=new URL(request.url),path=url.pathname.replace(/\/$/,''),method=request.method;
 if(!/^\/api\/(auth|profile|notifications|reservations|transactions|admin\/(reservations|transactions))(?=\/|$)/.test(path))return null;
 if(!env.DB)return err(503,'Database belum dikonfigurasi.');const db=env.DB;
 // Keep the public website from creating old-format hashes if its secret has
 // not yet been configured. Do not expose the secret in responses or logs.
 if(path.startsWith('/api/auth/')&&url.hostname.endsWith('.workers.dev')&&(!env.AUTO_PASSWORD_PEPPER||env.AUTO_PASSWORD_PEPPER.length<32))return err(503,'Konfigurasi keamanan akun online belum lengkap. Hubungi pengelola.');
 if(!['GET','HEAD'].includes(method)&&(request.headers.get('origin')!==url.origin||request.headers.get('sec-fetch-site')==='cross-site'))return err(403,'Asal permintaan tidak diizinkan.');
 if(path==='/api/auth/register'&&method==='POST'){
  const data=await inputData(request);if(!data)return err(400,'Data tidak valid.');
  const email=validEmail(data.email)?data.email.trim().toLowerCase():'',name=str(data.name,70),pass=data.password;
  if(!email||!name||name.length<2||typeof pass!=='string'||pass.length<10||pass.length>128||!/[a-z]/i.test(pass)||!/[0-9]/.test(pass))return err(400,'Isi nama, email, serta kata sandi minimal 10 karakter yang mengandung huruf dan angka.');
  const maybeAdmin=data.bootstrapToken;
  if(maybeAdmin!==undefined&&maybeAdmin!==''){
   const admins=await db.prepare("SELECT count(*) AS n FROM users WHERE role='admin'").first<{n:number}>();
   if(!env.AUTO_ADMIN_BOOTSTRAP_TOKEN||!env.AUTO_ADMIN_EMAIL||admins?.n||!secureEqual(String(maybeAdmin),env.AUTO_ADMIN_BOOTSTRAP_TOKEN)||email!==env.AUTO_ADMIN_EMAIL.toLowerCase())return err(403,'Kode aktivasi pengelola tidak valid atau sudah digunakan.');
  }
  const role=maybeAdmin?'admin':'customer',salt=newSalt(),hash=await passwordHash(pass,salt,env.AUTO_PASSWORD_PEPPER),id=crypto.randomUUID(),created=now();
  try{await db.prepare('INSERT INTO users(id,email,full_name,password_hash,salt,role,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)').bind(id,email,name,hash,salt,role,created,created).run();}catch(e){if(e instanceof Error&&/UNIQUE/i.test(e.message))return err(409,'Email sudah digunakan.');throw e;}
  return respond({message:'Akun berhasil dibuat. Silakan masuk.',role},201);
 }
 if(path==='/api/auth/login'&&method==='POST'){
  const data=await inputData(request);if(!data||!validEmail(data.email)||typeof data.password!=='string'||data.password.length>128)return err(400,'Email atau kata sandi tidak valid.');
  const email=data.email.trim().toLowerCase(),person=await db.prepare('SELECT id,email,full_name,password_hash,salt,role,failed_attempts,locked_until FROM users WHERE email=?').bind(email).first<Record<string,any>>();
  if(!person)return err(401,'Email atau kata sandi salah.');
  if(person.locked_until&&person.locked_until>now())return err(429,'Terlalu banyak percobaan. Coba lagi dalam 15 menit.');
  const hash=await passwordHash(data.password,person.salt,env.AUTO_PASSWORD_PEPPER,person.password_hash);
  if(!secureEqual(hash,person.password_hash)){
   const failures=Number(person.failed_attempts)+1,lock=failures>=5?new Date(Date.now()+15*60000).toISOString():'';
   await db.prepare('UPDATE users SET failed_attempts=?,locked_until=? WHERE id=?').bind(failures>=5?0:failures,lock,person.id).run();
   return err(401,'Email atau kata sandi salah.');
  }
  await db.prepare("UPDATE users SET failed_attempts=0,locked_until='' WHERE id=?").bind(person.id).run();
  return respond({message:'Berhasil masuk.',role:person.role},200,{'Set-Cookie':await createSession(db,person.id,request)});
 }
 if(path==='/api/auth/logout'&&method==='POST')return respond({message:'Anda sudah keluar.'},200,{'Set-Cookie':await deleteSession(db,request)});
 if(path==='/api/auth/me'&&method==='GET')return respond({signedIn:!!user.id,user:{id:user.id,email:user.email,name:user.name,isAdmin:user.isAdmin}});
 if(!user.id)return err(401,'Silakan masuk untuk melanjutkan.');
 if(path==='/api/profile'&&method==='GET'){
  const profile=await db.prepare('SELECT id,full_name,email,phone,created_at FROM users WHERE id=?').bind(user.id).first();return respond({profile});
 }
 if(path==='/api/profile'&&method==='PATCH'){
  const data=await inputData(request);if(!data)return err(400,'Data tidak valid.');const name=str(data.name,70),phone=str(data.phone??'',25);
  if(!name||name.length<2||phone===null||(phone&&!/^\+?[\d ()-]{8,25}$/.test(phone)))return err(400,'Nama atau nomor telepon tidak valid.');
  await db.prepare('UPDATE users SET full_name=?,phone=?,updated_at=? WHERE id=?').bind(name,phone,now(),user.id).run();return respond({message:'Profil diperbarui.'});
 }
 if(path==='/api/notifications'&&method==='GET'){
  const rows=await db.prepare('SELECT id,title,message,read_at,created_at FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 30').bind(user.id).all();return respond({notifications:rows.results});
 }
 const readPath=path.match(/^\/api\/notifications\/([a-f0-9-]{36})\/read$/);
 if(readPath&&method==='POST'){
  await db.prepare("UPDATE notifications SET read_at=? WHERE id=? AND user_id=? AND read_at=''").bind(now(),readPath[1],user.id).run();return respond({message:'Ditandai dibaca.'});
 }
 const adminPath=path.startsWith('/api/admin/');if(adminPath&&!user.isAdmin)return err(403,'Akses khusus pengelola.');
 if((path==='/api/admin/reservations'||path==='/api/reservations')&&method==='GET'){
  await expireReservations(db);
  const admin=adminPath,query=`SELECT r.*,c.brand||' '||c.name AS car_name FROM reservations r JOIN cars c ON c.id=r.car_id ${admin?'':'WHERE r.customer_id=?'} ORDER BY r.created_at DESC LIMIT 100`;
  return respond({reservations:(await db.prepare(query).bind(...(admin?[]:[user.id])).all()).results});
 }
 if(path==='/api/admin/reservations'&&method==='POST'){
  const data=await inputData(request);if(!data||!uuid(data.enquiryId))return err(400,'Pilih permintaan pembelian yang benar.');
  const days=Number(data.days??3);if(!Number.isInteger(days)||days<1||days>7)return err(400,'Lama reservasi 1–7 hari.');
  const enq=await db.prepare('SELECT e.*,c.status AS car_status FROM enquiries e JOIN cars c ON c.id=e.car_id WHERE e.id=?').bind(data.enquiryId).first<Record<string,any>>();
  if(!enq||enq.intent!=='purchase'||enq.car_status!=='published'||!['new','contacted','visit'].includes(enq.status))return err(409,'Hanya permintaan pembelian mobil yang tersedia dapat direservasi.');
  const id=crypto.randomUUID(),created=now(),expiry=new Date(Date.now()+days*86400000).toISOString();
  try{
   // D1 batch executes as one transaction: either both reservation and status change succeed, or neither.
   const result=await db.batch([
    db.prepare("INSERT INTO reservations(id,car_id,enquiry_id,customer_id,status,expires_at,created_at,updated_at) SELECT ?,e.car_id,e.id,e.user_id,'active',?,?,? FROM enquiries e JOIN cars c ON c.id=e.car_id WHERE e.id=? AND c.status='published'").bind(id,expiry,created,created,enq.id),
    db.prepare("UPDATE cars SET status='reserved',updated_at=? WHERE id=? AND status='published'").bind(created,enq.car_id),
   ]);
   if(!result[0].meta.changes||!result[1].meta.changes)return err(409,'Unit sudah tidak tersedia.');
  }catch(e){if(e instanceof Error&&/UNIQUE|constraint/i.test(e.message))return err(409,'Unit atau permintaan sudah direservasi.');throw e;}
  await notify(db,enq.user_id,'Mobil direservasi',`${enq.car_name||'Mobil pilihan Anda'} sudah direservasi hingga ${expiry.slice(0,10)}.`);
  return respond({id,message:'Unit berhasil direservasi.'},201);
 }
 const reserveUpdate=path.match(/^\/api\/admin\/reservations\/([a-f0-9-]{36})\/release$/);
 if(reserveUpdate&&method==='POST'){
  const r=await db.prepare('SELECT * FROM reservations WHERE id=?').bind(reserveUpdate[1]).first<Record<string,any>>();if(!r||r.status!=='active')return err(409,'Reservasi sudah tidak aktif.');
  const linked=await db.prepare("SELECT id FROM transactions WHERE reservation_id=? AND payment_status IN ('pending','verified')").bind(r.id).first();if(linked)return err(409,'Reservasi sudah memiliki transaksi. Batalkan transaksi menunggu pembayaran melalui menu Transaksi terlebih dahulu.');
  const result=await db.batch([db.prepare("UPDATE reservations SET status='cancelled',updated_at=? WHERE id=? AND status='active'").bind(now(),r.id),db.prepare("UPDATE cars SET status='published',updated_at=? WHERE id=? AND status='reserved'").bind(now(),r.car_id)]);
  if(!result[0].meta.changes)return err(409,'Reservasi sudah berubah.');await notify(db,r.customer_id,'Reservasi dibatalkan','Reservasi unit telah dibatalkan oleh pengelola.');return respond({message:'Reservasi dilepas.'});
 }
 if((path==='/api/admin/transactions'||path==='/api/transactions')&&method==='GET'){
  const rows=await db.prepare(`SELECT t.*, c.brand||' '||c.name AS car_name FROM transactions t JOIN cars c ON c.id=t.car_id ${adminPath?'':'WHERE t.customer_id=?'} ORDER BY t.created_at DESC LIMIT 100`).bind(...(adminPath?[]:[user.id])).all();return respond({transactions:rows.results});
 }
 if(path==='/api/admin/transactions'&&method==='POST'){
  const data=await inputData(request);if(!data||!uuid(data.reservationId))return err(400,'Reservasi tidak valid.');
  const methodValue=str(data.paymentMethod,30),price=Number(data.agreedPrice);
  if(!['cash','transfer','financing'].includes(methodValue||'')||!Number.isSafeInteger(price)||price<1000000||price>100000000000)return err(400,'Metode pembayaran atau harga kesepakatan tidak valid.');
  const reservation=await db.prepare("SELECT * FROM reservations WHERE id=? AND status='active' AND expires_at>?").bind(data.reservationId,now()).first<Record<string,any>>();
  if(!reservation)return err(409,'Reservasi tidak aktif atau sudah kedaluwarsa.');
  const id=crypto.randomUUID();try{await db.prepare("INSERT INTO transactions(id,reservation_id,car_id,customer_id,agreed_price,payment_method,created_at) VALUES(?,?,?,?,?,?,?)").bind(id,reservation.id,reservation.car_id,reservation.customer_id,price,methodValue,now()).run();}catch(e){if(e instanceof Error&&/UNIQUE/i.test(e.message))return err(409,'Transaksi unit ini sudah dibuat.');throw e;}
  await notify(db,reservation.customer_id,'Transaksi dicatat','Transaksi penjualan telah dibuat. Menunggu verifikasi pembayaran pengelola.');return respond({id,message:'Transaksi dibuat; pembayaran masih menunggu verifikasi.'},201);
 }
 const cancelTxRoute=path.match(/^\/api\/admin\/transactions\/([a-f0-9-]{36})\/cancel$/);
 if(cancelTxRoute&&method==='POST'){
  const data=await inputData(request);if(data?.confirmed!==true)return err(400,'Konfirmasi pembatalan diperlukan.');
  const tx=await db.prepare("SELECT * FROM transactions WHERE id=? AND payment_status='pending'").bind(cancelTxRoute[1]).first<Record<string,any>>();
  if(!tx)return err(409,'Hanya transaksi yang belum dibayar dapat dibatalkan.');
  const reservation=await db.prepare("SELECT status FROM reservations WHERE id=?").bind(tx.reservation_id).first<{status:string}>();
  const car=await db.prepare('SELECT status FROM cars WHERE id=?').bind(tx.car_id).first<{status:string}>();
  if(reservation?.status!=='active'||car?.status!=='reserved')return err(409,'Status reservasi atau mobil sudah berubah.');
  const changed=now();await db.batch([
   db.prepare("UPDATE transactions SET payment_status='cancelled' WHERE id=? AND payment_status='pending'").bind(tx.id),
   db.prepare("UPDATE reservations SET status='cancelled',updated_at=? WHERE id=? AND status='active'").bind(changed,tx.reservation_id),
   db.prepare("UPDATE cars SET status='published',updated_at=? WHERE id=? AND status='reserved'").bind(changed,tx.car_id),
  ]);
  await notify(db,tx.customer_id,'Transaksi dibatalkan','Transaksi belum dibayar telah dibatalkan pengelola. Mobil kembali tersedia.');
  return respond({message:'Transaksi dan reservasi dibatalkan; mobil kembali tersedia.'});
 }
 const payRoute=path.match(/^\/api\/admin\/transactions\/([a-f0-9-]{36})\/verify$/);
 if(payRoute&&method==='POST'){
  const data=await inputData(request);if(!data)return err(400,'Data tidak valid.');const reference=str(data.reference,100),note=str(data.note??'',500);
  if(!reference||reference.length<4||note===null||data.confirmed!==true)return err(400,'Masukkan referensi pembayaran dan konfirmasi pemeriksaan.');
  const tx=await db.prepare("SELECT * FROM transactions WHERE id=? AND payment_status='pending'").bind(payRoute[1]).first<Record<string,any>>();
  if(!tx)return err(409,'Transaksi tidak ditemukan atau telah diverifikasi.');
  const active=await db.prepare("SELECT r.status AS reservation_status,c.status AS car_status FROM reservations r JOIN cars c ON c.id=r.car_id WHERE r.id=?").bind(tx.reservation_id).first<{reservation_status:string;car_status:string}>();if(active?.reservation_status!=='active'||active.car_status!=='reserved')return err(409,'Reservasi atau stok sudah berubah; pembayaran tidak dapat diverifikasi.');
  const paidAt=now();
  const result=await db.batch([
   db.prepare("UPDATE transactions SET payment_status='verified',reference=?,admin_note=?,paid_at=? WHERE id=? AND payment_status='pending'").bind(reference,note,paidAt,tx.id),
   db.prepare("UPDATE cars SET status='sold',updated_at=? WHERE id=? AND status='reserved'").bind(paidAt,tx.car_id),
   db.prepare("UPDATE reservations SET status='completed',updated_at=? WHERE id=? AND status='active'").bind(paidAt,tx.reservation_id),
  ]);
  if(result.some(r=>!r.meta.changes))return err(409,'Status stok atau reservasi telah berubah.');
  await notify(db,tx.customer_id,'Pembayaran diverifikasi','Pembayaran telah ditandai diverifikasi oleh pengelola. Ringkasan transaksi tersedia di akun Anda.');return respond({message:'Pembayaran diverifikasi manual dan unit ditandai terjual.'});
 }
 const invoice=path.match(/^\/api\/transactions\/([a-f0-9-]{36})\/invoice$/);
 if(invoice&&method==='GET'){
  const tx=await db.prepare("SELECT t.*,c.brand||' '||c.name||' '||c.variant AS car_name,c.year,c.id AS stock_id FROM transactions t JOIN cars c ON c.id=t.car_id WHERE t.id=? AND (t.customer_id=? OR ?=1)").bind(invoice[1],user.id,user.isAdmin?1:0).first<Record<string,any>>();
  if(!tx)return err(404,'Dokumen transaksi tidak ditemukan.');if(tx.payment_status!=='verified')return err(409,'Dokumen tersedia setelah verifikasi pembayaran.');
  const html=`<!doctype html><html lang="id"><meta charset="UTF-8"><title>Invoice ${esc(tx.id.slice(0,8).toUpperCase())} — AutoCars</title><style>body{font:16px system-ui;max-width:760px;margin:50px auto;color:#182239;line-height:1.6;padding:20px}h1{color:#184c73}dl{display:grid;grid-template-columns:210px 1fr;gap:12px}dt{color:#64748b}dd{margin:0}footer{margin-top:48px;color:#64748b;border-top:1px solid #ddd;padding-top:18px}</style><h1>AutoCars · Ringkasan Transaksi</h1><p>Nomor: AC-${esc(tx.id.slice(0,8).toUpperCase())}</p><dl><dt>Mobil</dt><dd>${esc(tx.car_name)} (${esc(tx.year)})</dd><dt>Total disepakati</dt><dd>${new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(tx.agreed_price)}</dd><dt>Metode</dt><dd>${esc(tx.payment_method)}</dd><dt>Referensi</dt><dd>${esc(tx.reference)}</dd><dt>Waktu verifikasi</dt><dd>${esc(tx.paid_at)}</dd><dt>Status</dt><dd>Telah diverifikasi manual oleh pengelola</dd></dl><footer>Ini adalah catatan transaksi AutoCars, bukan kuitansi bank atau bukti pemindahan dana. Simpan bukti pembayaran asli secara terpisah.</footer><script>window.print()</script></html>`;
  return new Response(html,{status:200,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'"}});
 }
 return err(404,'Endpoint tidak tersedia.');
}
// Idempotent inventory reconciliation for unpaid reservations past their deadline.
export async function expireReservations(db:D1Database){
 const cutoff=now();
 const {results}=await db.prepare("SELECT id,customer_id FROM reservations r WHERE status='active' AND expires_at<=? AND NOT EXISTS (SELECT 1 FROM transactions t WHERE t.reservation_id=r.id AND t.payment_status IN ('pending','verified')) LIMIT 30").bind(cutoff).all<{id:string;customer_id:string}>();
 if(!results.length)return;
 await db.batch([
  db.prepare("UPDATE cars SET status='published',updated_at=? WHERE status='reserved' AND id IN (SELECT r.car_id FROM reservations r WHERE r.status='active' AND r.expires_at<=? AND NOT EXISTS (SELECT 1 FROM transactions t WHERE t.reservation_id=r.id AND t.payment_status IN ('pending','verified')))").bind(cutoff,cutoff),
  db.prepare("UPDATE reservations SET status='expired',updated_at=? WHERE status='active' AND expires_at<=? AND NOT EXISTS (SELECT 1 FROM transactions t WHERE t.reservation_id=reservations.id AND t.payment_status IN ('pending','verified'))").bind(cutoff,cutoff),
 ]);
 for(const item of results)await notify(db,item.customer_id,'Reservasi kedaluwarsa','Batas waktu reservasi telah habis dan mobil kembali tersedia.');
}
export {notify};
