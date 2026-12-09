'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

/*
 * Entrada desde Comercial 360.
 *
 * Comercial 360 abre /acceso-360#p=<pase firmado>&d=<destino>.
 * El pase va después de "#" para que no quede en registros del servidor.
 * Se cambia por el token de la plataforma y se abre el destino.
 */
const DESTINOS: Record<string, string> = {
  nuevo: '/tickets/nuevo',
  seguimiento: '/tickets/mis-tickets',
  soluciones: '/soluciones',
  plataforma: '/dashboard',
};

export default function Acceso360Page() {
  const router = useRouter();
  const [error, setError] = useState('');

  useEffect(() => {
    const parametros = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const pase = parametros.get('p') ?? '';
    const destino = DESTINOS[parametros.get('d') ?? ''] ?? DESTINOS.plataforma;

    /* Quita el pase de la barra de direcciones y del historial. */
    window.history.replaceState(null, '', window.location.pathname);

    if (!pase) {
      setError('No se recibió el pase de acceso. Abra la opción nuevamente desde Comercial 360.');
      return;
    }

    (async () => {
      try {
        const respuesta = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/auth/acceso-360`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pase }),
        });
        const data = await respuesta.json().catch(() => null);

        if (!respuesta.ok || !data?.token) {
          localStorage.removeItem('access_token');
          setError(
            (Array.isArray(data?.message) ? data.message.join(', ') : data?.message) ??
              'No fue posible iniciar sesión desde Comercial 360.',
          );
          return;
        }

        localStorage.setItem('access_token', data.token);
        router.replace(destino);
      } catch {
        setError('No fue posible conectar con el servidor.');
      }
    })();
  }, [router]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f4f6f9] p-6">
      {error ? (
        <div className="max-w-md rounded-xl border border-red-200 bg-white p-6 text-center shadow-sm">
          <p className="font-semibold text-red-700">No fue posible entrar</p>
          <p className="mt-2 text-sm text-slate-600">{error}</p>
        </div>
      ) : (
        <p className="text-sm text-[#64748b]">Entrando con su usuario de Comercial 360…</p>
      )}
    </main>
  );
}
