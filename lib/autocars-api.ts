import {getStore} from '../db/store';
import {v04Api} from './v04-api';
import {currentIdentity,v03Api,notify,expireReservations,verifyTurnstile} from './v03-api';
type Env={DB?:D1Database;BUCKET?:R2Bucket;AUTO_ADMIN_EMAIL?:string;AUTO_ADMIN_BOOTSTRAP_TOKEN?:string;AUTO_AUTH_MODE?:string;AUTO_PASSWORD_PEPPER?:string;TURNSTILE_SITE_KEY?:string;TURNSTILE_SECRET_KEY?:string;AUTO_NOTIFY_WEBHOOK_URL?:string;AUTO_NOTIFY_WEBHOOK_SECRET?:string};
type Row=Record<string,any>;
export function identity(request:Request,env:Env){
  const id=request.headers.get('oai-authenticated-user-id'),email=request.headers.get('oai-authenticated-user-email');
  const isAdmin=!!(id&&email&&env.AUTO_ADMIN_EMAIL&&email.trim().toLowerCase()===env.AUTO_ADMIN_EMAIL.trim().toLowerCase());
  return {id:id&&email?id:null,email:id&&email?email:null,name:null as string|null,role:isAdmin?'admin':id&&email?'customer':'guest',isAdmin,isStaff:isAdmin};
}
function json(data:unknown,status=200){return Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Vary':'Cookie'}});}
class HttpError extends Error{constructor(public status:number,message:string){super(message);}}
const fail=(status:number,message:string):never=>{throw new HttpError(status,message);};
function clean(value:unknown,max:number,min=0):string{if(typeof value!=='string')return fail(400,'Format data tidak valid.');const v=value.trim();if(v.length<min||v.length>max)fail(400,'Panjang isian tidak sesuai.');return v;}
function choice(value:unknown,values:string[]){const v=clean(value,50);if(!values.includes(v))fail(400,'Pilihan tidak valid.');return v;}
function integer(value:unknown,min:number,max:number):number{if(typeof value!=='number'||!Number.isSafeInteger(value)||value<min||value>max)return fail(400,'Angka di luar rentang yang diizinkan.');return value;}
const uuid=(value:unknown)=>{const v=clean(value,36,36);if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v))fail(400,'Identitas data tidak valid.');return v;};
function phoneNumber(value:unknown,optional=false){const v=clean(value,25,optional?0:8);if(!v&&optional)return '';if(!/^\+?[0-9 ()-]+$/.test(v)||v.replace(/\D/g,'').length<8||v.replace(/\D/g,'').length>15)fail(400,'Nomor telepon harus berisi 8–15 digit.');return v;}
async function body(request:Request):Promise<Row>{
  if(!request.headers.get('content-type')?.startsWith('application/json'))fail(415,'Gunakan data JSON.');
  if(Number(request.headers.get('content-length')||0)>16000)fail(413,'Data terlalu besar.');
  const reader=request.body?.getReader();if(!reader)return fail(400,'Data kosong.');
  const chunks:Uint8Array[]=[];let size=0;
  while(true){const part=await reader.read();if(part.done)break;size+=part.value.length;if(size>16000){await reader.cancel();fail(413,'Data terlalu besar.');}chunks.push(part.value);}
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
  try{const value=JSON.parse(new TextDecoder().decode(bytes));if(!value||Array.isArray(value)||typeof value!=='object')throw 0;return value;}catch{return fail(400,'Data tidak dapat dibaca.');}
}
function imagePath(value:unknown){const v=clean(value,150,1);if(!/^\/api\/images\/[a-f0-9-]{36}\.(jpg|png|webp)$/.test(v))fail(400,'Unggah foto unit melalui formulir.');return v;}
function validateCar(value:Row){
  const image=imagePath(value.image),photos=value.images??[];
  if(!Array.isArray(photos)||photos.length>6)fail(400,'Maksimal enam foto per mobil.');
  const images=[...new Set([image,...photos.map(imagePath)])];if(images.length>6)fail(400,'Maksimal enam foto termasuk foto utama.');
  return {brand:clean(value.brand,50,1),name:clean(value.name,70,1),variant:clean(value.variant,80),year:integer(value.year,1950,new Date().getFullYear()+1),km:integer(value.km,0,3000000),transmission:choice(value.transmission,['Otomatis','Manual']),fuel:choice(value.fuel,['Bensin','Diesel','Hybrid','Listrik']),engine:clean(value.engine,30,1),seats:integer(value.seats,1,30),type:choice(value.type,['SUV','Sedan','MPV','Hatchback','Pickup']),color:clean(value.color,40,1),price:integer(value.price,1000000,100000000000),image,images:JSON.stringify(images),tag:clean(value.tag??'',40),description:clean(value.description??'',2000),status:choice(value.status,['draft','published','reserved','sold']),condition_report:clean(value.condition_report??'',2000)};
}
const carKeys=['brand','name','variant','year','km','transmission','fuel','engine','seats','type','color','price','image','images','tag','description','status','condition_report'];
const states=['new','contacted','visit','completed','cancelled'];
const transitions:Record<string,string[]>={new:['contacted','visit','cancelled'],contacted:['visit','completed','cancelled'],visit:['contacted','completed','cancelled'],completed:[],cancelled:[]};
function serializeCar(car:Row,admin=false){const {created_at,updated_at,status,images,...result}=car;return {...result,images:JSON.parse(images||'[]'),...(admin?{created_at,updated_at,status}:{})};}
async function enrichPublicCars(db:D1Database,carsList:Row[]){
 if(!carsList.length)return carsList;
 try{
  const nowIso=new Date().toISOString();
  const [promos,ratings]=await Promise.all([
   db.prepare("SELECT title,car_id,discount_amount FROM promotions WHERE active=1 AND starts_at<=? AND ends_at>=? ORDER BY discount_amount DESC").bind(nowIso,nowIso).all<{title:string;car_id:string|null;discount_amount:number}>(),
   db.prepare("SELECT car_id,COUNT(*) AS count,ROUND(AVG(stars),1) AS average FROM car_reviews WHERE status='approved' GROUP BY car_id").all<{car_id:string;count:number;average:number}>(),
  ]);
  const ratingMap=new Map(ratings.results.map(r=>[r.car_id,{average:Number(r.average),count:Number(r.count)}]));
  return carsList.map(car=>{
   const match=promos.results.find(pr=>pr.car_id===car.id)||promos.results.find(pr=>!pr.car_id);
   const discount=match&&Number(match.discount_amount)>0?Math.min(Number(match.discount_amount),Math.max(0,Number(car.price)-1000000)):0;
   const promo=match&&discount>0?{title:match.title,discount_amount:discount,final_price:Number(car.price)-discount}:null;
   const rating=ratingMap.get(String(car.id))||null;
   return {...car,promo,rating};
  });
 }catch{return carsList;}
}

function versionAfter(previous=''){return new Date(Math.max(Date.now(),(Date.parse(previous)||0)+1)).toISOString();}
function visitTime(value:unknown){
  const v=clean(value,35,1);if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\+07:00$/.test(v))fail(400,'Jadwal harus menggunakan waktu WIB.');
  const ms=Date.parse(v),wib=new Date(ms+7*3600000);
  if(!Number.isFinite(ms)||wib.toISOString().slice(0,19)!==v.slice(0,19)||ms<=Date.now()||ms>Date.now()+90*86400000)fail(400,'Pilih jadwal mendatang dalam 90 hari.');
  if(wib.getUTCHours()<9||wib.getUTCHours()>=17||![0,30].includes(wib.getUTCMinutes()))fail(400,'Pilih slot 30 menit pukul 09.00–16.30 WIB.');
  return v;
}
function paging(url:URL){const page=integer(Number(url.searchParams.get('page')||1),1,1000000),pageSize=integer(Number(url.searchParams.get('pageSize')||12),1,100);return {page,pageSize,offset:(page-1)*pageSize};}
function carQuery(url:URL,admin:boolean){
  const clauses:string[]=admin?['1=1']:["status='published'"],values:unknown[]=[];const p=url.searchParams;
  const add=(clause:string,value:unknown)=>{clauses.push(clause);values.push(value);};
  if(p.get('q'))add("instr(lower(brand||' '||name||' '||variant||' '||year),lower(?))>0",clean(p.get('q'),100));
  for(const key of ['brand','type','transmission','fuel'])if(p.get(key))add(`${key}=?`,clean(p.get(key),50));
  if(admin&&p.get('status'))add('status=?',choice(p.get('status'),['draft','published','reserved','sold']));
  for(const [key,column,operator,max] of [['minPrice','price','>=',100000000000],['maxPrice','price','<=',100000000000],['minYear','year','>=',2100],['maxYear','year','<=',2100],['maxKm','km','<=',3000000]] as const){if(p.has(key)&&p.get(key)!=='')add(`${column}${operator}?`,integer(Number(p.get(key)),0,max));}
  if(p.has('ids')){const ids=(p.get('ids')||'').split(',').filter(Boolean);if(ids.length>100)fail(400,'Maksimal 100 pilihan.');if(!ids.length)clauses.push('0=1');else{ids.forEach(uuid);clauses.push(`id IN (${ids.map(()=>'?').join(',')})`);values.push(...ids);}}
  const sorts:Record<string,string>={'price-asc':'price ASC','price-desc':'price DESC','year-desc':'year DESC','km-asc':'km ASC',recommended:'created_at DESC'};
  return {where:clauses.join(' AND '),values,sort:(sorts[p.get('sort')||'recommended']||sorts.recommended)+',id ASC'};
}
function enquiryQuery(url:URL,userId:string|null){const clauses=['1=1'],values:unknown[]=[];if(userId){clauses.push('user_id=?');values.push(userId);}if(url.searchParams.get('status')){clauses.push('status=?');values.push(choice(url.searchParams.get('status'),states));}if(url.searchParams.get('q')){clauses.push("instr(lower(car_name||' '||customer_name||' '||phone||' '||id),lower(?))>0");values.push(clean(url.searchParams.get('q'),100));}return {where:clauses.join(' AND '),values};}
const customerColumns='id,car_name,car_year,price,customer_name,phone,note,status,intent,preferred_at,visit_at,public_message,created_at,updated_at';
const settingsDefault={name:'AutoCars',phone:'',email:'',address:'',hours:'',mapUrl:''};
async function checkTestDriveSlot(db:D1Database,slotIso:string,excludeId=''){
 try{
  const shortSlot=slotIso.slice(0,16);
  const slot=await db.prepare('SELECT capacity,is_blocked FROM testdrive_slots WHERE slot_at=? OR slot_at=? LIMIT 1').bind(shortSlot,slotIso).first<{capacity:number;is_blocked:number}>();
  if(slot&&Number(slot.is_blocked)===1)fail(409,'Slot test drive pada waktu tersebut sedang diblokir atau showroom tutup.');
  const count=await db.prepare("SELECT COUNT(*) AS n FROM enquiries WHERE status='visit' AND visit_at=? AND id<>?").bind(slotIso,excludeId).first<{n:number}>();
  const cap=slot?Math.max(1,Number(slot.capacity||1)):1;
  if(Number(count?.n||0)>=cap)fail(409,'Kapasitas slot test drive pada waktu tersebut sudah penuh.');
 }catch(e){if(e instanceof HttpError)throw e;}
}
export async function handleApi(request:Request,env:Env):Promise<Response>{
 try{
  const url=new URL(request.url),path=url.pathname.replace(/\/$/,''),method=request.method,user=env.AUTO_AUTH_MODE==='trusted_proxy'?identity(request,env):await currentIdentity(request,env);
  const v04=await v04Api(request,env,user);if(v04)return v04;
  const extension=await v03Api(request,env,user);if(extension)return extension;
  if(!['GET','HEAD'].includes(method)){
   if(!user.id)fail(401,'Silakan masuk untuk melanjutkan.');
   if(request.headers.get('origin')!==url.origin||request.headers.get('sec-fetch-site')==='cross-site')fail(403,'Asal permintaan tidak diizinkan.');
  }
  const isStaff=Boolean(user.isAdmin||user.isStaff);
  const salesAllowed=isStaff&&((method==='GET'&&(path==='/api/admin/cars'||path==='/api/admin/summary'||path==='/api/admin/enquiries'||path==='/api/admin/export'))||(method==='PATCH'&&/^\/api\/admin\/enquiries\/[a-f0-9-]{36}$/.test(path)));
  if(path.startsWith('/api/admin/')&&!user.isAdmin&&!salesAllowed)fail(user.id?403:401,'Akses khusus pengelola AutoCars.');
  if(path==='/api/me'&&method==='GET')return json({signedIn:!!user.id,isAdmin:user.isAdmin,isStaff,role:user.role||(user.isAdmin?'admin':user.id?'customer':'guest'),name:user.name,email:user.email,turnstileSiteKey:env.TURNSTILE_SITE_KEY||''});
  const db=getStore(env);
  if(path.startsWith('/api/images/')&&method==='GET'){
   const key=path.slice('/api/images/'.length);if(!/^[a-f0-9-]{36}\.(jpg|png|webp)$/.test(key))fail(404,'Foto tidak ditemukan.');
   if(!isStaff){const car=await db.prepare("SELECT id FROM cars WHERE status IN ('published','sold') AND (image=? OR EXISTS (SELECT 1 FROM json_each(cars.images) WHERE value=?)) LIMIT 1").bind(path,path).first();if(!car)fail(404,'Foto tidak ditemukan.');}
   if(!env.BUCKET)throw new Error('BUCKET_UNAVAILABLE');const image=await env.BUCKET.get(key);if(!image)fail(404,'Foto tidak ditemukan.');
   return new Response(image!.body,{headers:{'Content-Type':image!.httpMetadata?.contentType||'image/jpeg','Cache-Control':'private, max-age=300','X-Content-Type-Options':'nosniff'}});
  }
  if(path==='/api/admin/upload'&&method==='POST'){
   if(!env.BUCKET)throw new Error('BUCKET_UNAVAILABLE');const mime=request.headers.get('content-type')||'';
   if(!['image/jpeg','image/png','image/webp'].includes(mime))fail(415,'Gunakan foto JPG, PNG, atau WebP.');
   const max=5*1024*1024;if(Number(request.headers.get('content-length')||0)>max)fail(413,'Foto maksimal 5 MB.');
   const reader=request.body?.getReader();if(!reader)fail(400,'Foto kosong.');let size=0;const chunks:Uint8Array[]=[];
   while(true){const {value,done}=await reader!.read();if(done)break;size+=value.length;if(size>max){await reader!.cancel();fail(413,'Foto maksimal 5 MB.');}chunks.push(value);}
   const bytes=new Uint8Array(size);let off=0;for(const part of chunks){bytes.set(part,off);off+=part.length;}
   const signature=mime==='image/jpeg'?bytes[0]===255&&bytes[1]===216&&bytes[2]===255:mime==='image/png'?[137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n):String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP';
   if(size<16||!signature)fail(400,'Berkas bukan foto yang valid.');
   const key=`${crypto.randomUUID()}.${mime==='image/jpeg'?'jpg':mime==='image/png'?'png':'webp'}`;
   await env.BUCKET.put(key,bytes,{httpMetadata:{contentType:mime},customMetadata:{owner:user.id!}});return json({image:`/api/images/${key}`},201);
  }
  if((path==='/api/showroom'||path==='/api/admin/showroom')&&method==='GET'){
   const row=await db.prepare('SELECT data,updated_at FROM showroom WHERE id=1').first<Row>();return json({showroom:row?JSON.parse(row.data):settingsDefault,version:row?.updated_at||''});
  }
  if(path==='/api/admin/showroom'&&method==='PUT'){
   const input=await body(request),settings={name:clean(input.name,70,1),phone:phoneNumber(input.phone,true),email:clean(input.email,150),address:clean(input.address,500),hours:clean(input.hours,200),mapUrl:clean(input.mapUrl,1000)};
   if(settings.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(settings.email))fail(400,'Alamat email tidak valid.');
   if(settings.mapUrl){try{const link=new URL(settings.mapUrl);if(link.protocol!=='https:'||link.username||link.password)throw 0;}catch{fail(400,'Tautan peta harus berupa URL HTTPS.');}}
   const version=clean(input.version??'',40),now=versionAfter(version);
   const result=version?await db.prepare('UPDATE showroom SET data=?,updated_at=? WHERE id=1 AND updated_at=?').bind(JSON.stringify(settings),now,version).run():await db.prepare('INSERT INTO showroom(id,data,updated_at) VALUES(1,?,?) ON CONFLICT(id) DO NOTHING').bind(JSON.stringify(settings),now).run();
   if(!result.meta.changes)fail(409,'Profil sudah berubah. Muat ulang sebelum menyimpan.');return json({message:'Profil showroom disimpan.',version:now});
  }
  if(path==='/api/catalog-options'&&method==='GET'){
   const rows=await db.prepare("SELECT DISTINCT brand,type FROM cars WHERE status='published' ORDER BY brand,type").all<Row>();return json({brands:[...new Set(rows.results.map(r=>r.brand))],types:[...new Set(rows.results.map(r=>r.type))]});
  }
  if((path==='/api/cars'||path==='/api/admin/cars')&&method==='GET'){
   await expireReservations(db);const admin=path.includes('/admin/'),q=carQuery(url,admin),p=paging(url);
   const count=await db.prepare(`SELECT COUNT(*) AS total FROM cars WHERE ${q.where}`).bind(...q.values).first<{total:number}>();
   const {results}=await db.prepare(`SELECT * FROM cars WHERE ${q.where} ORDER BY ${q.sort} LIMIT ? OFFSET ?`).bind(...q.values,p.pageSize,p.offset).all<Row>();
   const serialized=results.map(car=>serializeCar(car,admin));
   return json({cars:admin?serialized:await enrichPublicCars(db,serialized),page:p.page,pageSize:p.pageSize,total:count!.total,totalPages:Math.ceil(count!.total/p.pageSize)});
  }
  const publicCarRoute=path.match(/^\/api\/cars\/([a-f0-9-]{36})$/);
  if(publicCarRoute&&method==='GET'){
   const car=await db.prepare("SELECT * FROM cars WHERE id=? AND status='published'").bind(publicCarRoute[1]).first<Row>();
   if(!car)fail(404,'Mobil sudah tidak tersedia.');
   const [enriched]=await enrichPublicCars(db,[serializeCar(car!)]);
   let reviews:Row[]=[];
   try{reviews=(await db.prepare("SELECT r.id,r.stars,r.comment,r.created_at,u.full_name AS author_name FROM car_reviews r JOIN users u ON u.id=r.customer_id WHERE r.car_id=? AND r.status='approved' ORDER BY r.created_at DESC LIMIT 10").bind(publicCarRoute[1]).all<Row>()).results;}catch{}
   return json({car:{...enriched,reviews}});
  }
  const carRoute=path.match(/^\/api\/admin\/cars\/([a-f0-9-]{36})$/);
  if(carRoute&&method==='DELETE'){
   const input=await body(request);const result=await db.prepare("DELETE FROM cars WHERE id=? AND status='draft' AND updated_at=? AND NOT EXISTS(SELECT 1 FROM enquiries WHERE car_id=cars.id)").bind(carRoute[1],clean(input.version,40,1)).run();
   if(!result.meta.changes)fail(409,'Hanya draf tanpa riwayat permintaan yang dapat dihapus. Muat ulang jika data berubah.');return json({message:'Draf dihapus.'});
  }
  if((path==='/api/admin/cars'&&method==='POST')||(carRoute&&method==='PATCH')){
   const input=await body(request),car=validateCar(input);if(car.status==='published'&&input.verified!==true)fail(400,'Konfirmasikan bahwa data, foto, dan harga unit sudah benar.');
   for(const photo of JSON.parse(car.images)){if(!env.BUCKET||!(await env.BUCKET.head(photo.split('/').pop()!)))fail(400,'Foto unit tidak ditemukan. Silakan unggah ulang.');}
   const now=versionAfter(carRoute?clean(input.version,40,1):''),id=carRoute?carRoute[1]:crypto.randomUUID();
   let existing:{status:string;image:string;images:string}|null=null;
   if(carRoute){existing=await db.prepare('SELECT status,image,images FROM cars WHERE id=?').bind(id).first<{status:string;image:string;images:string}>();if(car.status==='reserved'&&existing?.status!=='reserved')fail(409,'Reservasi hanya dapat dibuat melalui menu Reservasi & transaksi.');const active=await db.prepare("SELECT id FROM reservations WHERE car_id=? AND status='active'").bind(id).first();if(active&&car.status!=='reserved')fail(409,'Unit masih memiliki reservasi aktif. Gunakan menu Reservasi & transaksi.');const changed=await db.prepare(`UPDATE cars SET ${carKeys.map(k=>`${k}=?`).join(',')},updated_at=? WHERE id=? AND updated_at=?`).bind(...carKeys.map(k=>(car as Row)[k]),now,id,input.version).run();if(!changed.meta.changes)fail(409,'Data telah berubah. Muat ulang daftar sebelum menyimpan.');}
   else {if(car.status==='reserved')fail(400,'Gunakan fitur reservasi untuk mengunci stok mobil.');await db.prepare(`INSERT INTO cars(id,${carKeys.join(',')},created_at,updated_at) VALUES(${Array(carKeys.length+3).fill('?').join(',')})`).bind(id,...carKeys.map(k=>(car as Row)[k]),now,now).run();}
   if(carRoute&&env.BUCKET){
     try{
      const nextImages=new Set<string>([car.image,...JSON.parse(car.images)]);
      const oldImages=new Set<string>([existing?.image||'',...(JSON.parse(existing?.images||'[]') as string[])].filter(Boolean));
      for(const oldPath of oldImages){
       if(!nextImages.has(oldPath)&&oldPath.startsWith('/api/images/')){
        const stillUsed=await db.prepare('SELECT id FROM cars WHERE id<>? AND (image=? OR EXISTS (SELECT 1 FROM json_each(cars.images) WHERE value=?)) LIMIT 1').bind(id,oldPath,oldPath).first();
        if(!stillUsed&&typeof env.BUCKET.delete==='function')await env.BUCKET.delete(oldPath.slice('/api/images/'.length));
       }
      }
     }catch{}
    }
    return json({id,message:'Data mobil disimpan.'},carRoute?200:201);
  }
  if(path==='/api/admin/cleanup-images'&&method==='POST'){
   if(!env.BUCKET||typeof env.BUCKET.list!=='function'||typeof env.BUCKET.delete!=='function')throw new Error('BUCKET_UNAVAILABLE');
   const listed=await env.BUCKET.list({limit:500});
   const {results:allCars}=await db.prepare('SELECT image,images FROM cars').all<{image:string;images:string}>();
   const usedKeys=new Set<string>();
   for(const c of allCars){
    if(c.image?.startsWith('/api/images/'))usedKeys.add(c.image.slice('/api/images/'.length));
    try{for(const img of JSON.parse(c.images||'[]'))if(typeof img==='string'&&img.startsWith('/api/images/'))usedKeys.add(img.slice('/api/images/'.length));}catch{}
   }
   const deleted:string[]=[];
   for(const obj of listed.objects){
    if(/^[a-f0-9-]{36}\.(jpg|png|webp)$/.test(obj.key)&&!usedKeys.has(obj.key)){
     await env.BUCKET.delete(obj.key);deleted.push(obj.key);
    }
   }
   return json({deletedCount:deleted.length,message:deleted.length?`${deleted.length} foto yatim dibersihkan dari R2.`:'Tidak ada foto yatim di R2.'});
  }
  if(path==='/api/admin/summary'&&method==='GET'){
   const stock=await db.prepare("SELECT COUNT(*) total,COALESCE(SUM(status='published'),0) published,COALESCE(SUM(status='draft'),0) draft,COALESCE(SUM(status='sold'),0) sold,COALESCE(SUM(status='reserved'),0) reserved,COALESCE(SUM(CASE WHEN status='published' THEN price ELSE 0 END),0) stockValue FROM cars").first();
   const enquiries=await db.prepare("SELECT COUNT(*) total,COALESCE(SUM(status='new'),0) pending,COALESCE(SUM(status='completed'),0) completed,COALESCE(SUM(status='visit' AND visit_at>=?),0) scheduled FROM enquiries").bind(new Date(Date.now()+7*3600000).toISOString().slice(0,19)+'+07:00').first();return json({stock,enquiries});
  }
  if((path==='/api/enquiries'||path==='/api/admin/enquiries')&&method==='GET'){
   if(!user.id)fail(401,'Silakan masuk untuk melihat permintaan Anda.');const admin=path.includes('/admin/'),q=enquiryQuery(url,admin?null:user.id),p=paging(url);
   const count=await db.prepare(`SELECT COUNT(*) total FROM enquiries WHERE ${q.where}`).bind(...q.values).first<{total:number}>();
   const {results}=await db.prepare(`SELECT ${admin?'*':customerColumns} FROM enquiries WHERE ${q.where} ORDER BY created_at DESC,id ASC LIMIT ? OFFSET ?`).bind(...q.values,p.pageSize,p.offset).all();
   return json({enquiries:results,page:p.page,pageSize:p.pageSize,total:count!.total,totalPages:Math.ceil(count!.total/p.pageSize)});
  }
  if(path==='/api/admin/export'&&method==='GET'){
   const kind=choice(url.searchParams.get('kind'),['cars','enquiries']),q=kind==='cars'?carQuery(url,true):enquiryQuery(url,null);
   const count=await db.prepare(`SELECT COUNT(*) total FROM ${kind} WHERE ${q.where}`).bind(...q.values).first<{total:number}>();if(count!.total>10000)fail(400,'Ekspor maksimal 10.000 baris. Persempit pencarian/status terlebih dahulu.');
   const columns=kind==='cars'?['id','brand','name','variant','year','km','price','status']:['id','car_name','customer_name','phone','status','intent','preferred_at','visit_at','price','created_at'];
   const {results}=await db.prepare(`SELECT ${columns.join(',')} FROM ${kind} WHERE ${q.where} ORDER BY created_at DESC,id ASC LIMIT 10000`).bind(...q.values).all<Row>();
   const cell=(value:unknown)=>{let str=String(value??'');if(/^[\s]*[=+@-]/.test(str)||/^[\t\r\n]/.test(str))str="'"+str;return '"'+str.replace(/"/g,'""')+'"';};
   return new Response('\uFEFF'+[columns.map(cell).join(','),...results.map(row=>columns.map(k=>cell(row[k])).join(','))].join('\r\n'),{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':`attachment; filename="AutoCars-${kind}.csv"`,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
  }
  if(path==='/api/testdrive-availability'&&method==='GET'){
   const raw=clean(url.searchParams.get('slot')||'',35,10);
   const normalized=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw)?raw+':00+07:00':raw;
   try{
    visitTime(normalized);
    await checkTestDriveSlot(db,normalized);
    return json({available:true});
   }catch(e){
    if(e instanceof HttpError)return json({available:false,reason:e.message});
    return json({available:true});
   }
  }
  if(path==='/api/enquiries'&&method==='POST'){
   const input=await body(request),name=clean(input.name,70,2),phone=phoneNumber(input.phone),note=clean(input.note??'',1000),carId=uuid(input.carId),key=uuid(input.requestKey),intent=choice(input.intent??'purchase',['purchase','test_drive']);
   if(input.consent!==true)fail(400,'Persetujuan untuk dihubungi diperlukan.');
   if(!(await verifyTurnstile(input.turnstileToken,env,request)))fail(400,'Verifikasi keamanan gagal. Muat ulang halaman.');
   const previous=await db.prepare('SELECT id FROM enquiries WHERE user_id=? AND request_key=?').bind(user.id,key).first();if(previous)return json({id:previous.id,message:'Permintaan sudah diterima.'});
   const preferred=intent==='test_drive'?visitTime(input.preferredAt):'',now=new Date().toISOString(),id=crypto.randomUUID(),since=new Date(Date.now()-3600000).toISOString();
   if(preferred)await checkTestDriveSlot(db,preferred);
   const result=await db.prepare("INSERT INTO enquiries(id,user_id,car_id,car_name,car_year,price,customer_name,phone,note,status,admin_note,request_key,created_at,updated_at,intent,preferred_at) SELECT ?,?,id,brand||' '||name||' '||variant,year,price,?,?,?,'new','',?,?,?,?,? FROM cars WHERE id=? AND status='published' AND (SELECT COUNT(*) FROM enquiries WHERE user_id=? AND created_at>?)<5 ON CONFLICT(user_id,request_key) DO NOTHING").bind(id,user.id,name,phone,note,key,now,now,intent,preferred,carId,user.id,since).run();
   if(!result.meta.changes){const existing=await db.prepare('SELECT id FROM enquiries WHERE user_id=? AND request_key=?').bind(user.id,key).first();if(existing)return json({id:existing.id,message:'Permintaan sudah diterima.'});const available=await db.prepare("SELECT id FROM cars WHERE id=? AND status='published'").bind(carId).first();if(!available)fail(409,'Mobil ini sudah tidak tersedia. Silakan pilih unit lain.');fail(429,'Batas lima permintaan per jam tercapai. Coba lagi nanti.');}
   return json({id,message:'Permintaan berhasil diterima. Jadwal menunggu konfirmasi pengelola.'},201);
  }
  const cancelRoute=path.match(/^\/api\/enquiries\/([a-f0-9-]{36})\/cancel$/);
  if(cancelRoute&&method==='POST'){
   const input=await body(request);const previous=await db.prepare('SELECT updated_at FROM enquiries WHERE id=? AND user_id=?').bind(cancelRoute[1],user.id).first<Row>();
   if(!previous)fail(409,'Permintaan tidak ditemukan atau statusnya sudah berubah.');
   const result=await db.prepare("UPDATE enquiries SET status='cancelled',visit_at='',updated_at=? WHERE id=? AND user_id=? AND updated_at=? AND status IN ('new','contacted','visit')").bind(versionAfter(previous!.updated_at),cancelRoute[1],user.id,input.version??previous!.updated_at).run();
   if(!result.meta.changes)fail(409,'Permintaan sudah berubah. Muat ulang sebelum membatalkan.');return json({message:'Permintaan dibatalkan.'});
  }
  const updateRoute=path.match(/^\/api\/admin\/enquiries\/([a-f0-9-]{36})$/);
  if(updateRoute&&method==='PATCH'){
   const input=await body(request),status=choice(input.status,states),note=clean(input.adminNote??'',1000),publicMessage=clean(input.publicMessage??'',1000),version=clean(input.version,40,1);
   const previous=await db.prepare('SELECT status,visit_at,car_id,updated_at FROM enquiries WHERE id=?').bind(updateRoute[1]).first<Row>();if(!previous)fail(404,'Permintaan tidak ditemukan.');
   if(previous!.updated_at!==version)fail(409,'Permintaan telah diperbarui. Muat ulang sebelum menyimpan.');
   if(status!==previous!.status&&!transitions[previous!.status]?.includes(status))fail(409,'Perubahan status ini tidak diizinkan.');
   let visit=status==='completed'?previous!.visit_at:'';
   if(status==='visit'){
    const proposed=input.visitAt??previous!.visit_at;
    visit=previous!.status==='visit'&&proposed===previous!.visit_at?previous!.visit_at:visitTime(proposed);
    const available=await db.prepare("SELECT id FROM cars WHERE id=? AND status='published'").bind(previous!.car_id).first();if(!available)fail(409,'Unit sudah tidak ditampilkan. Kunjungan tidak dapat dijadwalkan.');
    await checkTestDriveSlot(db,visit,updateRoute[1]);
   }
   try{
    const changed=await db.prepare('UPDATE enquiries SET status=?,admin_note=?,public_message=?,visit_at=?,updated_at=? WHERE id=? AND updated_at=?').bind(status,note,publicMessage,visit,versionAfter(version),updateRoute[1],version).run();if(!changed.meta.changes)fail(409,'Permintaan telah diperbarui. Muat ulang sebelum menyimpan.');
    const account=await db.prepare('SELECT user_id FROM enquiries WHERE id=?').bind(updateRoute[1]).first<{user_id:string}>();
    if(account)await notify(db,account.user_id,'Perubahan status permintaan',`Status permintaan: ${status}. ${publicMessage}`,env);
   }catch(error){if(error instanceof Error&&/UNIQUE constraint failed.*visit_at/i.test(error.message))fail(409,'Slot tersebut sudah dikonfirmasi untuk pelanggan lain. Pilih waktu lain.');throw error;}
   return json({message:'Status permintaan diperbarui.'});
  }
  return fail(404,'Halaman tidak ditemukan.');
 }catch(error){if(error instanceof HttpError)return json({error:error.message},error.status);console.error('AutoCars API unavailable',error instanceof Error?error.message:'unknown');return json({error:'Layanan sedang tidak tersedia. Periksa migrasi dan konfigurasi server sebelum mencoba kembali.'},503);}
}
