import type { Metadata, Viewport } from 'next';
import { Roboto } from 'next/font/google';

import './globals.css';

import RegistroApp from '../components/RegistroApp';
import { SCRIPT_MODO_360, SCRIPT_TEMA } from '../lib/scriptsTema';

const roboto = Roboto({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-roboto',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Portal de Tickets | Grupo Master',
  description:
    'Plataforma de tickets de soporte de Grupo Master: IT, Mantenimiento, Créditos y Cobros y Mercadeo.',
  applicationName: 'Portal de Tickets',
  appleWebApp: {
    capable: true,
    title: 'Portal de Tickets',
    statusBarStyle: 'default',
  },
  icons: {
    icon: [
      { url: '/Tickets/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/Tickets/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: '/Tickets/icons/apple-touch-icon.png',
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#1d4ed8',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className={roboto.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_TEMA + SCRIPT_MODO_360 }} />
      </head>
      <body className={`${roboto.className} min-h-screen antialiased`}>
        <RegistroApp />
        {children}
      </body>
    </html>
  );
}
