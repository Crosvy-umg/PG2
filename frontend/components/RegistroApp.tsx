'use client';

import { useEffect } from 'react';

import { instalarCachePerfil } from '../lib/cachePerfil';

/* Se instala al cargar el módulo, antes de que las páginas consulten el perfil. */
instalarCachePerfil();

/*
 * Registra el service worker para que el navegador
 * ofrezca "Instalar aplicación" / "Agregar a pantalla de inicio".
 */
export default function RegistroApp() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;

    navigator.serviceWorker
      .register('/Tickets/sw.js', { scope: '/Tickets/' })
      .catch(() => undefined);
  }, []);

  return null;
}
