// Idempotent local upgrade for the original AutoCars schema and version 0.2.
// Never contacts the production database. Existing data is not reset.
import {execFileSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('../',import.meta.url)));
if(!existsSync('dist/server/wrangler.json'))throw new Error('Jalankan pnpm build terlebih dahulu.');
const base=['--import','./scripts/sites-env.mjs','./node_modules/wrangler/bin/wrangler.js','d1','execute','DB','--local','--config','dist/server/wrangler.json','--persist-to','.wrangler/state'];
function inspect(table){const output=execFileSync(process.execPath,[...base,'--command',`PRAGMA table_info(${table})`,'--json'],{encoding:'utf8'});const result=JSON.parse(output);if(!result.every(r=>r.success))throw new Error('Pemeriksaan database gagal.');return result.flatMap(r=>r.results.map(c=>c.name));}
function migrate(file){console.log('Menerapkan '+file);execFileSync(process.execPath,[...base,'--file',file],{stdio:'inherit'});}
let cars=inspect('cars'),enquiries=inspect('enquiries');
if(!cars.length&&!enquiries.length)migrate('drizzle/0000_living_mister_sinister.sql');
else if(!cars.length||!enquiries.length)throw new Error('Skema awal tidak lengkap. Periksa backup sebelum melanjutkan.');
cars=inspect('cars');enquiries=inspect('enquiries');const showroom=inspect('showroom');
const additions=[cars.includes('images'),...['intent','preferred_at','visit_at','public_message'].map(c=>enquiries.includes(c)),showroom.length>0];
if(additions.every(Boolean))console.log('Database lokal sudah menggunakan skema AutoCars 0.2.');
else if(additions.some(Boolean))throw new Error('Migrasi baru terpasang sebagian. Periksa skema; jangan reset data.');
else migrate('drizzle/0001_nebulous_marrow.sql');

// AutoCars 0.3 migration: existing data is retained, and re-running is safe.
const v03=inspect('users');const condition=inspect('cars').includes('condition_report');
if(v03.length&&!condition)throw new Error('Migrasi 0.3 baru terpasang sebagian; periksa database.');
if(!v03.length&&condition)throw new Error('Migrasi 0.3 tidak lengkap; periksa database.');
if(!v03.length)migrate('drizzle/0002_autocars_v03.sql');
else console.log('Database lokal sudah menggunakan skema AutoCars 0.3.');
// Version 0.4: additive migration, safe to repeat.
if(!inspect('crm_leads').length)migrate('drizzle/0003_autocars_v04.sql');
else console.log('Database lokal sudah menggunakan skema AutoCars 0.4.');

// Version 0.4.5: password reset tokens table.
if(!inspect('password_resets').length)migrate('drizzle/0004_password_resets.sql');
else console.log('Database lokal sudah menggunakan skema reset kata sandi.');

// Version 0.4.7: synced favorites table.
if(!inspect('favorites').length)migrate('drizzle/0005_favorites.sql');
else console.log('Database lokal sudah menggunakan skema favorit tersinkron.');
