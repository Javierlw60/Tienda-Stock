import type { Metadata, Viewport } from 'next';
import { Geist } from 'next/font/google';
import { RegistrarAplicacion } from '@/components/registrar-aplicacion';
import './globals.css';

const geist = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'Tienda-Stock',
  description: 'Gestión de la tienda de ropa: cuenta, local y empleados.',
  applicationName: 'Tienda-Stock',
  manifest: '/manifest.json',
  icons: {
    icon: [
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  appleWebApp: {
    capable: true,
    title: 'Tienda-Stock',
    statusBarStyle: 'default',
  },
};

export const viewport: Viewport = {
  themeColor: '#F6F4FB',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es-AR">
      <body className={`${geist.variable} ${geist.className} antialiased`}>
        {children}
        <RegistrarAplicacion />
      </body>
    </html>
  );
}
