/** AutoCars 0.4: offline D1 modules. No external services required. */
type Env={DB?:D1Database;BUCKET?:R2Bucket};
type Actor={id:string|null;email:string|null;isAdmin:boolean};
type Item=Record<string,unknown>;
const send=(v:unknown,s=200)=>Response.json(v,{status:s,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const error=(s:number,message:string)=>send({error:message},s);
const iso=()=>new Date().toISOString();
const id=()=>crypto.randomUUID();
const uuid=(v:unknown)=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const txt=(v:unknown,n=500)=>typeof v==='string'&&v.trim().length<=n?v.trim():null;
const num=(v:unknown,min=0,max=100000000000)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max?v:null;
async function data(req:Request):Promise<Item|null>{if(!req.headers.get('content-type')?.startsWith('application/json'))return null;if(Number(req.headers.get('content-length')||0)>12000)return null;const raw=await req.text();if(raw.length>12000)return null;try{const v=JSON.parse(raw);return v&&typeof v==='object'&&!Array.isArray(v)?v:null;}catch{return null;}}
const modules={crm_leads:{owner:'admin',cols:['customer_name','phone','stage','assigned_to','notes','next_followup'],required:['customer_name'],enums:{stage:['new','contacted','negotiating','won','lost']}},promotions:{owner:'admin',cols:['title','car_id','discount_amount','starts_at','ends_at','active'],required:['title','starts_at','ends_at']},trade_ins:{owner:'customer',cols:['make','model','production_year','odometer','description','asking_price'],required:['make','model']},credit_applications:{owner:'customer',cols:['car_id','down_payment','tenor_months','monthly_income'],required:['car_id']},car_reviews:{owner:'customer',cols:['car_id','stars','comment'],required:['car_id','comment']},testdrive_slots:{owner:'admin',cols:['slot_at','sales_id','capacity','is_blocked'],required:['slot_at']}} as const;
type Module=keyof typeof modules;
const dbCols:Record<Module,string>={crm_leads:'id,enquiry_id,customer_name,phone,stage,assigned_to,notes,next_followup,created_at,updated_at',promotions:'id,title,car_id,discount_amount,starts_at,ends_at,active,created_at',trade_ins:'id,customer_id,make,model,production_year,odometer,description,asking_price,offer_price,status,created_at,updated_at',credit_applications:'id,customer_id,car_id,down_payment,tenor_months,monthly_income,status,staff_note,created_at,updated_at',car_reviews:'id,car_id,customer_id,stars,comment,status,created_at',testdrive_slots:'id,slot_at,sales_id,capacity,is_blocked,created_at'};
const safeCsv=(s:unknown)=>{let v=String(s??'');if(/^[\s]*[=+@-]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"';};
async function log(db:D1Database,actor:string,action:string,entity:string,entityId:string){await db.prepare('INSERT INTO activity_logs(id,actor_id,action,entity_type,entity_id,created_at) VALUES(?,?,?,?,?,?)').bind(id(),actor,action,entity,entityId,iso()).run();}
export async function v04Api(req:Request,env:Env,user:Actor):Promise<Response|null>{
 const u=new URL(req.url),path=u.pathname.replace(/\/$/,''),method=req.method;
 if(!path.startsWith('/api/v04/'))return null;
 if(!env.DB)return error(503,'Database lokal belum siap.');const db=env.DB;
 if(!user.id)return error(401,'Masuk terlebih dahulu.');
 if(method!=='GET'&&(req.headers.get('origin')!==u.origin||req.headers.get('sec-fetch-site')==='cross-site'))return error(403,'Asal permintaan ditolak.');
 const profile=await db.prepare('SELECT role FROM users WHERE id=?').bind(user.id).first<{role:string}>();
 const role=profile?.role||'customer',staff=['admin','owner','sales'].includes(role),owner=role==='admin'||role==='owner';
 if(path==='/api/v04/me'&&method==='GET')return send({role,staff,owner});
 if(path==='/api/v04/analytics'&&method==='GET'){
  if(!staff)return error(403,'Khusus staf.');
  const [cars,leads,transactions,monthly]=await Promise.all([
   db.prepare('SELECT status,COUNT(*) count FROM cars GROUP BY status').all(),
   db.prepare('SELECT stage,COUNT(*) count FROM crm_leads GROUP BY stage').all(),
   db.prepare("SELECT payment_status,COUNT(*) count,COALESCE(SUM(agreed_price),0) amount FROM transactions GROUP BY payment_status").all(),
   db.prepare("SELECT substr(paid_at,1,7) month,COUNT(*) count,COALESCE(SUM(agreed_price),0) revenue FROM transactions WHERE payment_status='verified' AND paid_at<>'' GROUP BY substr(paid_at,1,7) ORDER BY month DESC LIMIT 12").all()]);return send({cars:cars.results,leads:leads.results,transactions:transactions.results,monthly:monthly.results});
 }
 if(path==='/api/v04/staff'&&method==='GET'){
  if(!staff)return error(403,'Khusus staf.');return send({users:(await db.prepare("SELECT id,full_name,email,role FROM users WHERE role IN ('admin','owner','sales') ORDER BY full_name").all()).results});
 }
 if(path==='/api/v04/staff/role'&&method==='POST'){
  if(!owner)return error(403,'Khusus owner/admin.');const v=await data(req);if(!v||!uuid(v.userId)||!['customer','sales','admin','owner'].includes(String(v.role)))return error(400,'Data role tidak valid.');
  if(v.userId===user.id&&v.role==='customer')return error(409,'Tidak dapat menurunkan role akun sendiri.');
  const r=await db.prepare('UPDATE users SET role=?,updated_at=? WHERE id=?').bind(v.role,iso(),v.userId).run();if(!r.meta.changes)return error(404,'Akun tidak ditemukan.');await log(db,user.id,'change_role','user',String(v.userId));return send({message:'Role diperbarui.'});
 }
 if(path==='/api/v04/customers'&&method==='GET'){
  if(!staff)return error(403,'Khusus staf.');return send({customers:(await db.prepare("SELECT id,full_name,email,phone,role,created_at FROM users ORDER BY created_at DESC LIMIT 250").all()).results});
 }
 if(path==='/api/v04/logs'&&method==='GET'){
  if(!staff)return error(403,'Khusus staf.');return send({logs:(await db.prepare('SELECT * FROM activity_logs ORDER BY created_at DESC LIMIT 200').all()).results});
 }
 if(path==='/api/v04/payments'&&method==='GET'){
  const filter=staff?'':'WHERE p.customer_id=?';return send({payments:(await db.prepare(`SELECT p.*,t.agreed_price FROM payment_proofs p JOIN transactions t ON t.id=p.transaction_id ${filter} ORDER BY p.created_at DESC LIMIT 150`).bind(...(staff?[]:[user.id])).all()).results});
 }
 if(path==='/api/v04/payments/upload'&&method==='POST'){
  if(!env.BUCKET)return error(503,'Penyimpanan foto lokal belum siap.');const transactionId=u.searchParams.get('transactionId'),mime=req.headers.get('content-type')||'';
  if(!uuid(transactionId)||!['image/jpeg','image/png','image/webp','application/pdf'].includes(mime))return error(400,'Gunakan transaksi milik Anda dan file JPG, PNG, WebP, atau PDF.');
  const t=await db.prepare("SELECT id FROM transactions WHERE id=? AND customer_id=? AND payment_status='pending'").bind(transactionId,user.id).first();if(!t)return error(409,'Transaksi tidak tersedia untuk unggah bukti.');
  const bytes=await req.arrayBuffer();if(bytes.byteLength<50||bytes.byteLength>3*1024*1024)return error(413,'Ukuran bukti harus 50 byte–3 MB.');const b=new Uint8Array(bytes);
  const valid=mime==='application/pdf'?(String.fromCharCode(...b.slice(0,5))==='%PDF-'):mime==='image/png'?(b[0]===137&&b[1]===80&&b[2]===78&&b[3]===71):mime==='image/jpeg'?(b[0]===255&&b[1]===216):b[0]===82&&b[1]===73&&b[2]===70&&b[3]===70&&String.fromCharCode(...b.slice(8,12))==='WEBP';if(!valid)return error(400,'Isi file tidak cocok dengan format.');
  const proofId=id(),key=`proof-${proofId}`;await env.BUCKET.put(key,bytes,{httpMetadata:{contentType:mime}});
  await db.prepare('INSERT INTO payment_proofs(id,transaction_id,customer_id,object_key,content_type,created_at,updated_at) VALUES(?,?,?,?,?,?,?)').bind(proofId,transactionId,user.id,key,mime,iso(),iso()).run();await log(db,user.id,'upload_proof','payment',proofId);return send({id:proofId,message:'Bukti diterima untuk pemeriksaan manual.'},201);
 }
 const proofFile=path.match(/^\/api\/v04\/payments\/([a-f0-9-]{36})\/file$/);
 if(proofFile&&method==='GET'){
  const p=await db.prepare('SELECT * FROM payment_proofs WHERE id=?').bind(proofFile[1]).first<Record<string,string>>();if(!p||(p.customer_id!==user.id&&!staff)||!env.BUCKET)return error(404,'Bukti tidak ditemukan.');const obj=await env.BUCKET.get(p.object_key);if(!obj)return error(404,'File tidak ditemukan.');return new Response(obj.body,{headers:{'Content-Type':p.content_type,'Content-Disposition':'attachment; filename="bukti-'+p.id+'"','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
 }
 if(path==='/api/v04/payments/review'&&method==='POST'){
  if(!staff)return error(403,'Khusus staf.');const v=await data(req);if(!v||!uuid(v.id)||!['approved','rejected'].includes(String(v.status))||txt(v.note,500)===null)return error(400,'Data tidak valid.');
  const r=await db.prepare("UPDATE payment_proofs SET status=?,staff_note=? WHERE id=? AND status='submitted'").bind(v.status,v.note,v.id).run();if(!r.meta.changes)return error(409,'Bukti telah diproses.');await log(db,user.id,'review_proof','payment',String(v.id));return send({message:'Hasil pemeriksaan disimpan. Status transaksi tetap diverifikasi pada menu transaksi.'});
 }
 if(path==='/api/v04/report'&&method==='GET'){
  if(!staff)return error(403,'Khusus staf.');const kind=u.searchParams.get('kind');if(!['transactions','cars','crm_leads','trade_ins','credit_applications'].includes(kind||''))return error(400,'Jenis laporan tidak valid.');const table=kind!;
  const rows=(await db.prepare(`SELECT * FROM ${table} ORDER BY created_at DESC LIMIT 3000`).all()).results as Record<string,unknown>[];
  const cols=rows.length?Object.keys(rows[0]):['id'];const lines=[cols.map(safeCsv).join(','),...rows.map(r=>cols.map(k=>safeCsv(r[k])).join(','))];
  return new Response('\uFEFF'+lines.join('\r\n'),{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':`attachment; filename="AutoCars-${table}.csv"`,'Cache-Control':'no-store'}});
 }
 if(path==='/api/v04/backup'&&method==='GET'){
  if(!owner)return error(403,'Khusus owner/admin.');const tables=['cars','enquiries','showroom','users','sessions','notifications','reservations','transactions',...Object.keys(modules),'payment_proofs','activity_logs','favorites'];const result:Record<string,unknown>={format:'AutoCars-local-v04',createdAt:iso(),tables:{}};
  for(const table of tables)(result.tables as Record<string,unknown>)[table]=(await db.prepare(`SELECT * FROM ${table}`).all()).results;
  await log(db,user.id,'download_backup','database','local');return new Response(JSON.stringify(result),{headers:{'Content-Type':'application/json','Content-Disposition':'attachment; filename="autocars-backup-v04.json"','Cache-Control':'no-store'}});
 }
 const match=path.match(/^\/api\/v04\/(crm_leads|promotions|trade_ins|credit_applications|car_reviews|testdrive_slots)$/);if(!match)return error(404,'Endpoint tidak dikenal.');
 const table=match[1] as Module,cfg=modules[table],isStaffModule=cfg.owner==='admin';
 if(method==='GET'){
  if(isStaffModule&&!staff&&table!=='promotions'&&table!=='testdrive_slots')return error(403,'Khusus staf.');
  const where= !staff&&!isStaffModule?' WHERE customer_id=?':table==='car_reviews'&&!staff?" WHERE status='approved' OR customer_id=?":table==='promotions'&&!staff?' WHERE active=1':table==='testdrive_slots'&&!staff?' WHERE is_blocked=0':'';
  const vals=where.includes('?')?[user.id]:[];return send({items:(await db.prepare(`SELECT ${dbCols[table]} FROM ${table}${where} ORDER BY created_at DESC LIMIT 200`).bind(...vals).all()).results});
 }
 if(method==='POST'){
  if(isStaffModule&&!staff)return error(403,'Khusus staf.');const v=await data(req);if(!v)return error(400,'Data tidak valid.');
  for(const field of cfg.required)if(v[field]===undefined||v[field]===null||v[field]==='')return error(400,`Isi ${field}.`);
  const allowed=cfg.cols as readonly string[];const values:Record<string,unknown>={};
  for(const field of allowed){if(v[field]===undefined)continue;const value=v[field];if(['stars','production_year','odometer','asking_price','down_payment','tenor_months','monthly_income','discount_amount','capacity','active','is_blocked'].includes(field)){if(num(value,field==='stars'||field==='capacity'||field==='tenor_months'?1:0,field==='stars'?5:field==='production_year'?2100:field==='tenor_months'?120:100000000000)===null)return error(400,`Angka ${field} tidak valid.`);}else if(txt(value,field==='description'||field==='notes'||field==='comment'?1500:160)===null)return error(400,`Teks ${field} tidak valid.`);values[field]=value;}
  if(table==='crm_leads'&&!['new','contacted','negotiating','won','lost'].includes(String(values.stage??'new')))return error(400,'Tahap CRM tidak valid.');
  if(table==='promotions'&&(String(values.ends_at)<=String(values.starts_at)||num(values.discount_amount??0,0,100000000000)===null))return error(400,'Periode promo tidak valid.');
  if(table==='credit_applications'&&!uuid(values.car_id)||table==='car_reviews'&&!uuid(values.car_id))return error(400,'Mobil tidak valid.');
  if(table==='testdrive_slots'&&(!/^\d{4}-\d{2}-\d{2}T\d\d:\d\d/.test(String(values.slot_at))||String(values.slot_at)<=iso()))return error(400,'Jadwal harus di masa depan.');
  const recordId=id(),extra=isStaffModule?{}:{customer_id:user.id},fields={...values,...extra,id:recordId,created_at:iso(),...(table==='trade_ins'||table==='credit_applications'||table==='crm_leads'?{updated_at:iso()}:{})};
  const names=Object.keys(fields);try{await db.prepare(`INSERT INTO ${table}(${names.join(',')}) VALUES(${names.map(()=>'?').join(',')})`).bind(...names.map(k=>fields[k as keyof typeof fields])).run();}catch(e){return error(409,'Data terkait tidak ditemukan atau sudah pernah dikirim.');}
  await log(db,user.id,'create',table,recordId);return send({id:recordId,message:'Data disimpan.'},201);
 }
 if(method==='PATCH'){
  if(!staff)return error(403,'Khusus staf.');const v=await data(req);if(!v||!uuid(v.id))return error(400,'ID tidak valid.');
  const fields:Record<string,string[]>={crm_leads:['stage','notes','assigned_to','next_followup'],promotions:['title','discount_amount','active','starts_at','ends_at'],trade_ins:['status','offer_price'],credit_applications:['status','staff_note'],car_reviews:['status'],testdrive_slots:['is_blocked','sales_id','capacity']};
  const permitted=fields[table],patch=permitted.filter(k=>v[k]!==undefined);if(!patch.length)return error(400,'Tidak ada perubahan.');
  for(const key of patch){if(typeof v[key]==='string'&&txt(v[key],1000)===null||typeof v[key]==='number'&&num(v[key],0,100000000000)===null)return error(400,'Nilai tidak valid.');}
  if(table==='car_reviews'&&!['approved','rejected'].includes(String(v.status)))return error(400,'Status ulasan tidak valid.');
  if(table==='trade_ins'&&v.status&&!['submitted','reviewed','offered','accepted','rejected'].includes(String(v.status)))return error(400,'Status trade-in tidak valid.');
  if(table==='credit_applications'&&v.status&&!['submitted','reviewed','approved','rejected'].includes(String(v.status)))return error(400,'Status kredit tidak valid.');
  if(table==='crm_leads'&&v.stage&&!['new','contacted','negotiating','won','lost'].includes(String(v.stage)))return error(400,'Tahap CRM tidak valid.');
  const update=[...patch.map(k=>`${k}=?`),...(table==='crm_leads'||table==='trade_ins'||table==='credit_applications'?['updated_at=?']:[])];const vals=[...patch.map(k=>v[k]),...(update.length>patch.length?[iso()]:[])];const res=await db.prepare(`UPDATE ${table} SET ${update.join(',')} WHERE id=?`).bind(...vals,v.id).run();if(!res.meta.changes)return error(404,'Data tidak ditemukan.');await log(db,user.id,'update',table,String(v.id));return send({message:'Perubahan tersimpan.'});
 }
 return error(405,'Metode tidak diizinkan.');
}
