import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "AutoCars — Mobil pilihan, perjalanan baru", description: "Jelajahi pilihan mobil AutoCars, lihat spesifikasi, dan ajukan minat pembelian langsung kepada pengelola.", icons: { icon: "/favicon.svg" } };
export default function RootLayout({children}:{children:React.ReactNode}) { return <html lang="id"><body>{children}</body></html>; }
