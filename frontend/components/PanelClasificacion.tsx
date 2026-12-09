'use client';

import { useEffect, useState } from 'react';

import SelectorCategoria, { NodoArea } from './SelectorCategoria';

interface PanelClasificacionProps {
  idTicket: number;
  idCategoriaActual: number;
  rutaActual: string;
  onActualizado: (mensaje: string) => void | Promise<void>;
  onError: (mensaje: string) => void;
}

/*
 * Permite a los agentes mover el ticket a otra
 * área / categoría cuando llegó mal clasificado.
 */
export default function PanelClasificacion({
  idTicket,
  idCategoriaActual,
  rutaActual,
  onActualizado,
  onError,
}: PanelClasificacionProps) {
  const [arbol, setArbol] = useState<NodoArea[]>([]);
  const [abierto, setAbierto] = useState(false);
  const [idCategoria, setIdCategoria] = useState<number | null>(
    idCategoriaActual,
  );
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!abierto || arbol.length > 0) return;

    const token = localStorage.getItem('access_token');
    if (!token) return;

    fetch(`${process.env.NEXT_PUBLIC_API_URL}/categorias/arbol`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => setArbol(Array.isArray(data) ? data : []))
      .catch(() => setArbol([]));
  }, [abierto, arbol.length]);

  async function guardar() {
    const token = localStorage.getItem('access_token');
    if (!token || !idCategoria) return;

    setGuardando(true);

    try {
      const respuesta = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/tickets/${idTicket}/clasificacion`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ idCategoria }),
        },
      );

      if (!respuesta.ok) {
        const data = await respuesta.json().catch(() => null);
        onError(
          Array.isArray(data?.message)
            ? data.message.join(', ')
            : data?.message ?? 'No fue posible reclasificar el ticket.',
        );
        return;
      }

      setAbierto(false);
      await onActualizado('El ticket se movió a la nueva área / categoría.');
    } catch {
      onError('No fue posible conectar con el servidor.');
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
      <div className="mb-4 h-1 w-10 rounded-full bg-[#dc2626]" />

      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#1d4ed8]">Clasificación</h2>
          <p className="mt-1 text-sm text-slate-800">{rutaActual}</p>
        </div>

        {!abierto && (
          <button
            type="button"
            onClick={() => setAbierto(true)}
            className="shrink-0 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Cambiar
          </button>
        )}
      </div>

      {abierto && (
        <div className="mt-4">
          {arbol.length === 0 ? (
            <p className="text-sm text-[#64748b]">Cargando áreas...</p>
          ) : (
            <SelectorCategoria
              compacto
              arbol={arbol}
              valor={idCategoria}
              onChange={setIdCategoria}
            />
          )}

          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={guardar}
              disabled={
                guardando || !idCategoria || idCategoria === idCategoriaActual
              }
              className="flex-1 rounded-lg bg-[#1d4ed8] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-900 disabled:cursor-not-allowed disabled:bg-slate-400"
            >
              {guardando ? 'Guardando...' : 'Mover ticket'}
            </button>
            <button
              type="button"
              onClick={() => {
                setAbierto(false);
                setIdCategoria(idCategoriaActual);
              }}
              className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
