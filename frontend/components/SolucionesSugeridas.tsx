'use client';

import { useEffect, useState } from 'react';

import TarjetaSolucion, { Solucion } from './TarjetaSolucion';

/*
 * Muestra documentos de solución relacionados con
 * un área o categoría, para que el usuario intente
 * resolver por su cuenta mientras espera.
 */
export default function SolucionesSugeridas({
  idArea,
  idCategoria,
  publico = false,
  titulo = 'Soluciones que pueden ayudarle',
  subtitulo,
  limite = 4,
}: {
  idArea?: number | null;
  idCategoria?: number | null;
  publico?: boolean;
  titulo?: string;
  subtitulo?: string;
  limite?: number;
}) {
  const [lista, setLista] = useState<Solucion[]>([]);

  useEffect(() => {
    if (!idArea && !idCategoria) {
      setLista([]);
      return;
    }

    const parametros = new URLSearchParams();
    if (idCategoria) parametros.set('idCategoria', String(idCategoria));
    else if (idArea) parametros.set('idArea', String(idArea));

    const token = publico ? null : localStorage.getItem('access_token');
    const url = `${process.env.NEXT_PUBLIC_API_URL}/${publico ? 'publico/' : ''}soluciones?${parametros}`;

    let vigente = true;

    fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => {
        if (vigente) setLista(Array.isArray(data) ? data : []);
      })
      .catch(() => vigente && setLista([]));

    return () => {
      vigente = false;
    };
  }, [idArea, idCategoria, publico]);

  if (lista.length === 0) return null;

  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z" />
          </svg>
        </span>
        <div>
          <p className="font-semibold text-slate-900">{titulo}</p>
          <p className="text-xs text-slate-600">
            {subtitulo ?? 'Revise estos documentos; tal vez resuelvan su problema de inmediato.'}
          </p>
        </div>
      </div>
      <div className="mt-4 space-y-2">
        {lista.slice(0, limite).map((s) => (
          <TarjetaSolucion key={s.idSolucion} solucion={s} publico={publico} compacta />
        ))}
      </div>
    </div>
  );
}
