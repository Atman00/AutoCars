'use client';
import {useEffect,useState} from 'react';
import AdminPanel from './panel';
export default function AdminGate(){const [allowed,setAllowed]=useState<boolean|null>(null);useEffect(()=>{fetch('/api/me',{cache:'no-store'}).then(r=>r.json()).then((d:any)=>setAllowed(Boolean(d.isAdmin||d.isStaff))).catch(()=>setAllowed(false));},[]);if(allowed===null)return <main className="container denied"><p>Memeriksa akses pengelola…</p></main>;if(!allowed)return <main className="container denied"><h1>Akses khusus pengelola.</h1><p>Masuk sebagai admin AutoCars untuk mengelola showroom.</p><a className="primary-button" href="/account">Masuk / daftar</a></main>;return <AdminPanel/>;}
