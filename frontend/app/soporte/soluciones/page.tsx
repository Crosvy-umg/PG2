'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/*
 * Las soluciones solo las ve el personal de IT (dentro de la plataforma).
 * El portal público ya no las muestra: se envía a crear un ticket.
 */
export default function SolucionesPublicasPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/soporte');
  }, [router]);

  return null;
}
