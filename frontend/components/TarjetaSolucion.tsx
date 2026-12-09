'use client';

import { ReactNode, useState } from 'react';

import dynamic from 'next/dynamic';

const VisorDocumento = dynamic(() => import('./VisorDocumento'), { ssr: false });

export interface Solucion {
  idSolucion: number;
  titulo: string;
  descripcion: string | null;
  origen?: string;
  area: { idArea: number; nombre: string } | null;
  categoria: {
    idCategoria: number;
    nombre: string;
    padre?: { nombre: string } | null;
  } | null;
  nombreOriginal: string;
  tipoMime: string;
  tamano: number;
  descargas: number;
  publica?: boolean;
  activo?: boolean;
  fechaActualizacion: string;
  usuario?: { id: number; usuario: string } | null;
  idCarpeta?: number | null;
  carpeta?: { idCarpeta: number; nombre: string; color?: string | null } | null;
}

export function tipoDocumento(mime: string, nombre: string) {
  const ext = nombre.split('.').pop()?.toLowerCase() ?? '';
  if (mime === 'application/pdf' || ext === 'pdf')
    return { etiqueta: 'PDF', fondo: 'bg-red-50', texto: 'text-red-700' };
  if (mime.includes('word') || ['doc', 'docx'].includes(ext))
    return { etiqueta: 'DOC', fondo: 'bg-blue-50', texto: 'text-blue-700' };
  if (mime.includes('sheet') || mime.includes('excel') || ['xls', 'xlsx'].includes(ext))
    return { etiqueta: 'XLS', fondo: 'bg-emerald-50', texto: 'text-emerald-700' };
  if (mime.includes('presentation') || mime.includes('powerpoint') || ['ppt', 'pptx'].includes(ext))
    return { etiqueta: 'PPT', fondo: 'bg-orange-50', texto: 'text-orange-700' };
  return { etiqueta: ext.toUpperCase() || 'DOC', fondo: 'bg-slate-100', texto: 'text-slate-700' };
}

export function formatearTamano(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function rutaSolucion(s: Solucion) {
  /* Las soluciones son solo de IT: no se repite el área. */
  return [s.categoria?.padre?.nombre, s.categoria?.nombre]
    .filter(Boolean)
    .join(' › ');
}

/*
 * Obtiene el archivo (con token si hay sesión).
 */
/* Documentos ya descargados en esta visita (se reutilizan al reabrir). */
const blobsDescargados = new Map<string, Blob>();

export async function obtenerBlobSolucion(
  s: Solucion,
  publico: boolean,
  opciones: { signal?: AbortSignal; onProgreso?: (porcentaje: number) => void } = {},
) {
  const clave = `${s.idSolucion}-${s.fechaActualizacion}`;
  const guardado = blobsDescargados.get(clave);
  if (guardado) return guardado;

  const base = process.env.NEXT_PUBLIC_API_URL;
  const token = publico ? null : localStorage.getItem('access_token');

  const respuesta = await fetch(
    `${base}/${publico ? 'publico/' : ''}soluciones/${s.idSolucion}/archivo`,
    { headers: token ? { Authorization: `Bearer ${token}` } : {}, signal: opciones.signal },
  );

  if (!respuesta.ok) {
    throw new Error('No fue posible obtener el documento.');
  }

  const total = Number(respuesta.headers.get('Content-Length')) || s.tamano || 0;
  let blob: Blob;

  if (respuesta.body && opciones.onProgreso && total > 0) {
    const lector = respuesta.body.getReader();
    const partes: BlobPart[] = [];
    let recibido = 0;
    for (;;) {
      const { done, value } = await lector.read();
      if (done) break;
      partes.push(value);
      recibido += value.length;
      opciones.onProgreso(Math.min(99, Math.round((recibido / total) * 100)));
    }
    blob = new Blob(partes, { type: respuesta.headers.get('Content-Type') ?? s.tipoMime });
  } else {
    blob = await respuesta.blob();
  }

  opciones.onProgreso?.(100);
  blobsDescargados.set(clave, blob);
  return blob;
}

export async function descargarSolucion(s: Solucion, publico: boolean) {
  const blob = await obtenerBlobSolucion(s, publico);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = s.nombreOriginal;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export default function TarjetaSolucion({
  solucion,
  publico = false,
  compacta = false,
  acciones,
  accionVisor,
  mostrarCarpeta = false,
}: {
  solucion: Solucion;
  /* Muestra en qué carpeta está (útil en resultados de búsqueda). */
  mostrarCarpeta?: boolean;
  publico?: boolean;
  compacta?: boolean;
  acciones?: ReactNode;
  /* Botón adicional dentro del visor (p. ej. Editar). */
  accionVisor?: ReactNode;
}) {
  const [abierto, setAbierto] = useState(false);
  const tipo =
    solucion.origen === 'Editor'
      ? { etiqueta: 'DOC', fondo: 'bg-indigo-50', texto: 'text-indigo-700' }
      : tipoDocumento(solucion.tipoMime, solucion.nombreOriginal);

  return (
    <>
      <div
        className={`flex flex-wrap gap-3 rounded-2xl border bg-white transition sm:flex-nowrap sm:gap-4 ${
          solucion.activo === false ? 'border-dashed border-slate-300 opacity-70' : 'border-slate-200/80 hover:shadow-md'
        } ${compacta ? 'p-3' : 'p-5'}`}
      >
        <button
          type="button"
          onClick={() => setAbierto(true)}
          className={`flex shrink-0 items-center justify-center rounded-xl text-[11px] font-bold ${tipo.fondo} ${tipo.texto} ${
            compacta ? 'h-10 w-10' : 'h-12 w-12'
          }`}
          aria-label={`Ver ${solucion.titulo}`}
        >
          {tipo.etiqueta}
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setAbierto(true)}
              className={`text-left font-semibold text-slate-900 hover:text-[#1d4ed8] ${compacta ? 'text-sm' : ''}`}
            >
              {solucion.titulo}
            </button>
            {solucion.origen === 'Editor' && (
              <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-indigo-700">Creado en el portal</span>
            )}
            {solucion.activo === false && (
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-500">Archivada</span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-[#1d4ed8]">
            {mostrarCarpeta && solucion.carpeta && (
              <span className="mr-1.5 font-semibold text-amber-700">📁 {solucion.carpeta.nombre} ·</span>
            )}
            {rutaSolucion(solucion)}
          </p>
          {!compacta && solucion.descripcion && (
            <p className="mt-2 line-clamp-3 text-sm leading-6 text-slate-600">{solucion.descripcion}</p>
          )}
          <p className="mt-2 text-[11px] text-slate-400">
            {solucion.nombreOriginal} · {formatearTamano(solucion.tamano)} · {solucion.descargas}{' '}
            {solucion.descargas === 1 ? 'consulta' : 'consultas'}
          </p>
          {acciones && <div className="mt-3 flex flex-wrap gap-2">{acciones}</div>}
        </div>

        <div className="w-full shrink-0 sm:w-auto">
          <button
            type="button"
            onClick={() => setAbierto(true)}
            className="w-full rounded-lg bg-[#1d4ed8] px-3 py-2 text-xs font-semibold text-white transition hover:bg-blue-900 sm:w-auto"
          >
            Ver documento
          </button>
        </div>
      </div>

      {abierto && (
        <VisorDocumento
          solucion={solucion}
          publico={publico}
          onCerrar={() => setAbierto(false)}
          accionExtra={accionVisor}
        />
      )}
    </>
  );
}
