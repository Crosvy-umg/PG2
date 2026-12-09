'use client';

import { useEffect, useState } from 'react';

/*
 * Catálogo de estados de los tickets (tabla `estados`).
 * Se carga una vez por página y se comparte entre componentes.
 */
export interface EstadoCatalogo {
  idEstado: number;
  nombre: string;
  pausaSla: boolean;
  sistema: boolean;
  activo: boolean;
  orden: number;
  color: string | null;
  tickets?: number;
}

export const ESTADO_RESUELTO = 5;
export const ESTADO_CERRADO = 6;

let cache: Promise<EstadoCatalogo[]> | null = null;

export function cargarEstados(forzar = false): Promise<EstadoCatalogo[]> {
  if (!cache || forzar) {
    cache = (async () => {
      const token = localStorage.getItem('access_token');
      const r = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/estados`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!r.ok) throw new Error('No fue posible cargar los estados');
      return (await r.json()) as EstadoCatalogo[];
    })().catch((e) => {
      cache = null;
      throw e;
    });
  }
  return cache;
}

export function useEstados() {
  const [estados, setEstados] = useState<EstadoCatalogo[]>([]);

  useEffect(() => {
    let vivo = true;
    cargarEstados()
      .then((lista) => vivo && setEstados(lista))
      .catch(() => {
        /* sin catálogo: se usan los nombres que trae cada ticket */
      });
    return () => {
      vivo = false;
    };
  }, []);

  return estados;
}

/* Abierto: todo lo que no es Resuelto ni Cerrado. */
export function esEstadoAbierto(idEstado: number) {
  return idEstado !== ESTADO_RESUELTO && idEstado !== ESTADO_CERRADO;
}

/* Estilo de la insignia de un estado según su color. */
export function estiloEstado(color: string | null | undefined) {
  const c = color && /^#[0-9a-fA-F]{6}$/.test(color) ? color : '#64748b';
  return { color: c, backgroundColor: `${c}14`, borderColor: `${c}33` };
}
