/** Offline backup & restore of the complete Wrangler local persistent storage. STOP the server first. */
import {existsSync,mkdirSync,cpSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {resolve,join,dirname} from 'node:path';
const [op,folder]=process.argv.slice(2);
const state=resolve('.wrangler/state');
if(!['backup','restore'].includes(op)||!folder){console.error('Usage: node scripts/local-snapshot.mjs backup|restore FOLDER');process.exit(1);}
const target=resolve(folder);if(target===state||target.startsWith(state+'/'))throw Error('Target tidak boleh berada di dalam folder state.');
if(op==='backup'){
 if(!existsSync(state))throw Error('Belum ada database lokal di .wrangler/state. Jalankan aplikasi dan migrasi dahulu.');
 if(existsSync(target))throw Error('Folder tujuan sudah ada. Gunakan nama folder cadangan baru.');
 mkdirSync(target,{recursive:true});cpSync(state,join(target,'state'),{recursive:true});writeFileSync(join(target,'autocars-backup.json'),JSON.stringify({app:'AutoCars',version:'0.4',createdAt:new Date().toISOString(),contents:'Wrangler local state including D1 and R2'}));console.log('Backup dibuat:',target);
}else{
 if(!existsSync(join(target,'autocars-backup.json'))||!existsSync(join(target,'state')))throw Error('Folder bukan backup AutoCars yang valid.');
 const manifest=JSON.parse(readFileSync(join(target,'autocars-backup.json'),'utf8'));if(manifest.app!=='AutoCars'||manifest.version!=='0.4')throw Error('Backup tidak kompatibel.');
 if(existsSync(state))throw Error('Hentikan server, lalu pindahkan folder .wrangler/state lama secara manual sebelum restore. Untuk mencegah kehilangan data, script tidak menimpa database.');
 mkdirSync(dirname(state),{recursive:true});cpSync(join(target,'state'),state,{recursive:true});console.log('Restore berhasil:',state);
}
