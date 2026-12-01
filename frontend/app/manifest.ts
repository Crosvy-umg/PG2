import type { MetadataRoute } from 'next';

/*
 * Permite instalar la plataforma como aplicación
 * en celulares, tablets y computadoras.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/Tickets/',
    name: 'Mesa de ayuda · Grupo Master',
    short_name: 'Mesa de ayuda',
    description:
      'Tickets de soporte de IT, Mantenimiento, Créditos y Cobros y Mercadeo.',
    start_url: '/Tickets/dashboard',
    scope: '/Tickets/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#F5F6F8',
    theme_color: '#1F4697',
    lang: 'es',
    icons: [
      { src: '/Tickets/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/Tickets/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/Tickets/icons/icon-192-maskable.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/Tickets/icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Crear ticket', url: '/Tickets/tickets/nuevo' },
      { name: 'Soluciones', url: '/Tickets/soluciones' },
    ],
  };
}
