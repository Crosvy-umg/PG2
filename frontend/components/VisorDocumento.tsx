'use client';

import { useEffect, useRef, useState } from 'react';

import DOMPurify from 'dompurify';

import {
  Solucion,
  descargarSolucion,
  obtenerBlobSolucion,
  rutaSolucion,
  tipoDocumento,
} from './TarjetaSolucion';

type Vista =
  | { tipo: 'cargando' }
  | { tipo: 'error'; mensaje: string }
  | { tipo: 'html'; html: string }
  | { tipo: 'pdf'; url: string }
  | { tipo: 'docx' }
  | { tipo: 'hojas'; hojas: { nombre: string; html: string }[] }
  | { tipo: 'sinVista' };

function extension(nombre: string) {
  return nombre.split('.').pop()?.toLowerCase() ?? '';
}

/*
 * Muestra el documento dentro del sitio:
 * - Creado en el editor: su contenido.
 * - PDF: visor del navegador.
 * - Word (.docx): conversión en el navegador.
 * - Excel: tabla por hoja.
 * - Otros (PowerPoint, .doc antiguo): opción de descarga.
 */
export default function VisorDocumento({
  solucion,
  publico = false,
  onCerrar,
  accionExtra,
}: {
  solucion: Solucion;
  publico?: boolean;
  onCerrar: () => void;
  accionExtra?: React.ReactNode;
}) {
  const [vista, setVista] = useState<Vista>({ tipo: 'cargando' });
  const [hoja, setHoja] = useState(0);
  const [descargando, setDescargando] = useState(false);
  const contenedorDocx = useRef<HTMLDivElement>(null);
  const blobDocx = useRef<Blob | null>(null);
  const tipo = tipoDocumento(solucion.tipoMime, solucion.nombreOriginal);

  /* Bloquear el desplazamiento de fondo y cerrar con Escape. */
  useEffect(() => {
    const anterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && onCerrar();
    window.addEventListener('keydown', tecla);
    return () => {
      document.body.style.overflow = anterior;
      window.removeEventListener('keydown', tecla);
    };
  }, [onCerrar]);

  useEffect(() => {
    let vigente = true;
    let urlCreada: string | null = null;

    async function cargar() {
      try {
        /* Documentos creados en el sitio: mostramos su contenido. */
        if (solucion.origen === 'Editor') {
          const base = process.env.NEXT_PUBLIC_API_URL;
          const token = publico ? null : localStorage.getItem('access_token');
          const r = await fetch(
            `${base}/${publico ? 'publico/' : ''}soluciones/${solucion.idSolucion}/contenido`,
            { headers: token ? { Authorization: `Bearer ${token}` } : {} },
          );
          if (r.ok) {
            const data = await r.json();
            if (data?.contenidoHtml) {
              if (vigente) {
                setVista({
                  tipo: 'html',
                  html: DOMPurify.sanitize(data.contenidoHtml, { USE_PROFILES: { html: true } }),
                });
              }
              return;
            }
          }
        }

        const ext = extension(solucion.nombreOriginal);
        const esPdf = solucion.tipoMime === 'application/pdf' || ext === 'pdf';
        const esDocx = ext === 'docx';
        const esExcel = ['xls', 'xlsx'].includes(ext);

        if (!esPdf && !esDocx && !esExcel) {
          if (vigente) setVista({ tipo: 'sinVista' });
          return;
        }

        const blob = await obtenerBlobSolucion(solucion, publico);

        if (!vigente) return;

        if (esPdf) {
          urlCreada = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
          setVista({ tipo: 'pdf', url: urlCreada });
          return;
        }

        if (esDocx) {
          blobDocx.current = blob;
          setVista({ tipo: 'docx' });
          return;
        }

        const XLSX = await import('xlsx');
        const libro = XLSX.read(await blob.arrayBuffer(), { type: 'array' });
        const hojas = libro.SheetNames.map((nombre) => ({
          nombre,
          html: DOMPurify.sanitize(
            XLSX.utils.sheet_to_html(libro.Sheets[nombre], { header: '', footer: '' }),
          ),
        }));
        if (vigente) setVista({ tipo: 'hojas', hojas });
      } catch {
        if (vigente) setVista({ tipo: 'error', mensaje: 'No fue posible mostrar el documento.' });
      }
    }

    cargar();

    return () => {
      vigente = false;
      if (urlCreada) URL.revokeObjectURL(urlCreada);
    };
  }, [solucion, publico]);

  /* Render del Word cuando el contenedor ya existe. */
  useEffect(() => {
    if (vista.tipo !== 'docx' || !contenedorDocx.current || !blobDocx.current) return;

    let vigente = true;
    const destino = contenedorDocx.current;

    import('docx-preview')
      .then(({ renderAsync }) =>
        renderAsync(blobDocx.current as Blob, destino, undefined, {
          inWrapper: true,
          ignoreWidth: window.innerWidth < 768,
          ignoreHeight: window.innerWidth < 768,
          breakPages: true,
          experimental: true,
        }),
      )
      .catch(() => {
        if (vigente) setVista({ tipo: 'error', mensaje: 'No fue posible mostrar el documento de Word.' });
      });

    return () => {
      vigente = false;
    };
  }, [vista.tipo]);

  async function descargar() {
    setDescargando(true);
    try {
      await descargarSolucion(solucion, publico);
    } finally {
      setDescargando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-stretch justify-center bg-slate-900/60 backdrop-blur-sm sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={solucion.titulo}>
      <div className="flex h-full w-full flex-col overflow-hidden bg-white shadow-2xl sm:h-[92vh] sm:max-w-5xl sm:rounded-2xl">
        {/* Encabezado */}
        <div className="flex items-start gap-3 border-b border-slate-200 px-4 py-3 sm:px-6 sm:py-4">
          <span className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[11px] font-bold ${tipo.fondo} ${tipo.texto}`}>
            {solucion.origen === 'Editor' ? 'DOC' : tipo.etiqueta}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-slate-900">{solucion.titulo}</p>
            <p className="truncate text-xs text-[#1F4697]">{rutaSolucion(solucion)}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {accionExtra}
            <button
              type="button"
              onClick={descargar}
              disabled={descargando}
              className="hidden rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 sm:inline-block"
            >
              {descargando ? 'Descargando…' : 'Descargar'}
            </button>
            <button
              type="button"
              onClick={onCerrar}
              aria-label="Cerrar"
              className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
        </div>

        {/* Contenido */}
        <div className="flex-1 overflow-auto bg-slate-100">
          {vista.tipo === 'cargando' && (
            <div className="flex h-full items-center justify-center gap-3 text-sm text-slate-500">
              <span className="h-5 w-5 animate-spin rounded-full border-2 border-slate-300 border-t-[#1F4697]" />
              Abriendo documento…
            </div>
          )}

          {vista.tipo === 'error' && (
            <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
              <p className="text-sm font-medium text-red-700">{vista.mensaje}</p>
              <button type="button" onClick={descargar} className="rounded-lg bg-[#1F4697] px-4 py-2 text-sm font-semibold text-white">
                Descargar documento
              </button>
            </div>
          )}

          {vista.tipo === 'sinVista' && (
            <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
              <p className="font-semibold text-slate-800">Este formato no se puede mostrar en el navegador</p>
              <p className="max-w-md text-sm text-slate-500">
                Los archivos {tipo.etiqueta} se abren con su programa. Descárguelo para verlo.
              </p>
              <button type="button" onClick={descargar} className="rounded-lg bg-[#1F4697] px-4 py-2 text-sm font-semibold text-white">
                Descargar documento
              </button>
            </div>
          )}

          {vista.tipo === 'html' && (
            <div className="mx-auto my-0 max-w-3xl bg-white px-5 py-6 shadow-sm sm:my-6 sm:rounded-xl sm:px-12 sm:py-10">
              {solucion.descripcion && (
                <p className="mb-6 border-b border-slate-100 pb-4 text-sm text-slate-500">{solucion.descripcion}</p>
              )}
              <div className="contenido-doc" dangerouslySetInnerHTML={{ __html: vista.html }} />
            </div>
          )}

          {vista.tipo === 'pdf' && (
            <iframe src={vista.url} title={solucion.titulo} className="h-full w-full border-0 bg-white" />
          )}

          {vista.tipo === 'docx' && (
            <div className="visor-docx p-2 sm:p-6" ref={contenedorDocx} />
          )}

          {vista.tipo === 'hojas' && (
            <div className="flex h-full flex-col">
              {vista.hojas.length > 1 && (
                <div className="flex gap-1 overflow-x-auto border-b border-slate-200 bg-white px-3 pt-2">
                  {vista.hojas.map((h, i) => (
                    <button
                      key={h.nombre}
                      type="button"
                      onClick={() => setHoja(i)}
                      className={`-mb-px shrink-0 border-b-2 px-3 pb-2 text-xs font-semibold ${
                        i === hoja ? 'border-[#1F4697] text-[#1F4697]' : 'border-transparent text-slate-500'
                      }`}
                    >
                      {h.nombre}
                    </button>
                  ))}
                </div>
              )}
              <div className="contenido-doc flex-1 overflow-auto bg-white p-3" dangerouslySetInnerHTML={{ __html: vista.hojas[hoja]?.html ?? '' }} />
            </div>
          )}
        </div>

        {/* Descargar en móvil */}
        <div className="border-t border-slate-200 p-3 sm:hidden">
          <button
            type="button"
            onClick={descargar}
            disabled={descargando}
            className="w-full rounded-lg border border-slate-300 py-2.5 text-sm font-semibold text-slate-700"
          >
            {descargando ? 'Descargando…' : 'Descargar documento'}
          </button>
        </div>
      </div>
    </div>
  );
}
