'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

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
  | { tipo: 'pdf'; paginas: number }
  | { tipo: 'docx' }
  | { tipo: 'hojas'; hojas: { nombre: string; html: string }[] }
  | { tipo: 'sinVista' };

/* Tipos mínimos de pdf.js que usamos. */
interface PaginaPdf {
  getViewport: (o: { scale: number }) => { width: number; height: number };
  render: (o: { canvasContext: CanvasRenderingContext2D; viewport: unknown }) => { promise: Promise<void>; cancel: () => void };
}
interface DocumentoPdf {
  numPages: number;
  getPage: (n: number) => Promise<PaginaPdf>;
  destroy: () => Promise<void>;
}

const ZOOM_MIN = 0.25;
const ZOOM_MAX = 4;

const limitar = (z: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(z * 100) / 100));

function extension(nombre: string) {
  return nombre.split('.').pop()?.toLowerCase() ?? '';
}

/* Promise.withResolvers no existe en iOS anteriores a 17.4 (lo usa pdf.js). */
function asegurarPolyfills() {
  const P = Promise as unknown as { withResolvers?: unknown };
  if (!P.withResolvers) {
    P.withResolvers = function withResolvers<T>() {
      let resolve!: (v: T) => void;
      let reject!: (e: unknown) => void;
      const promise = new Promise<T>((a, b) => {
        resolve = a;
        reject = b;
      });
      return { promise, resolve, reject };
    };
  }
}

/*
 * Visor de documentos dentro del sitio, con zoom
 * (botones, pellizco con dos dedos y Ctrl + rueda).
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
  const [progreso, setProgreso] = useState<number | null>(null);
  const [lento, setLento] = useState(false);
  const [intento, setIntento] = useState(0);
  const [hoja, setHoja] = useState(0);
  const [descargando, setDescargando] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [zoomAjuste, setZoomAjuste] = useState(1);

  const desplazable = useRef<HTMLDivElement>(null);
  const contenedorDocx = useRef<HTMLDivElement>(null);
  const blobDocx = useRef<Blob | null>(null);
  const anchoPagina = useRef(0);
  const pdf = useRef<DocumentoPdf | null>(null);
  const lienzos = useRef<(HTMLCanvasElement | null)[]>([]);
  const zoomActual = useRef(1);

  const tipo = tipoDocumento(solucion.tipoMime, solucion.nombreOriginal);
  const conZoom = ['pdf', 'docx', 'html', 'hojas'].includes(vista.tipo);

  zoomActual.current = zoom;

  /* Cambia el zoom manteniendo el punto de enfoque. */
  const aplicarZoom = useCallback((nuevo: number, centro?: { x: number; y: number }) => {
    const el = desplazable.current;
    const anterior = zoomActual.current;
    const z = limitar(nuevo);
    if (z === anterior) return;

    const cx = centro?.x ?? (el ? el.clientWidth / 2 : 0);
    const cy = centro?.y ?? (el ? el.clientHeight / 2 : 0);
    const sx = el ? (el.scrollLeft + cx) / anterior : 0;
    const sy = el ? (el.scrollTop + cy) / anterior : 0;

    zoomActual.current = z;
    setZoom(z);

    requestAnimationFrame(() => {
      if (!el) return;
      el.scrollLeft = sx * z - cx;
      el.scrollTop = sy * z - cy;
    });
  }, []);

  /* Bloquear el fondo y cerrar con Escape. */
  useEffect(() => {
    const anterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCerrar();
      if ((e.ctrlKey || e.metaKey) && (e.key === '+' || e.key === '=')) {
        e.preventDefault();
        aplicarZoom(zoomActual.current * 1.2);
      }
      if ((e.ctrlKey || e.metaKey) && e.key === '-') {
        e.preventDefault();
        aplicarZoom(zoomActual.current / 1.2);
      }
    };
    window.addEventListener('keydown', tecla);
    return () => {
      document.body.style.overflow = anterior;
      window.removeEventListener('keydown', tecla);
    };
  }, [onCerrar, aplicarZoom]);

  /* Pellizco (dos dedos) y Ctrl + rueda. */
  useEffect(() => {
    const el = desplazable.current;
    if (!el) return;

    let distanciaInicial = 0;
    let zoomInicial = 1;

    const distancia = (t: TouchList) =>
      Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);

    const inicio = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        distanciaInicial = distancia(e.touches);
        zoomInicial = zoomActual.current;
      }
    };

    const mover = (e: TouchEvent) => {
      if (e.touches.length !== 2 || !distanciaInicial) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const centro = {
        x: (e.touches[0].clientX + e.touches[1].clientX) / 2 - r.left,
        y: (e.touches[0].clientY + e.touches[1].clientY) / 2 - r.top,
      };
      aplicarZoom(zoomInicial * (distancia(e.touches) / distanciaInicial), centro);
    };

    const fin = (e: TouchEvent) => {
      if (e.touches.length < 2) distanciaInicial = 0;
    };

    const rueda = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      aplicarZoom(zoomActual.current * (e.deltaY < 0 ? 1.1 : 1 / 1.1), {
        x: e.clientX - r.left,
        y: e.clientY - r.top,
      });
    };

    el.addEventListener('touchstart', inicio, { passive: true });
    el.addEventListener('touchmove', mover, { passive: false });
    el.addEventListener('touchend', fin, { passive: true });
    el.addEventListener('wheel', rueda, { passive: false });

    return () => {
      el.removeEventListener('touchstart', inicio);
      el.removeEventListener('touchmove', mover);
      el.removeEventListener('touchend', fin);
      el.removeEventListener('wheel', rueda);
    };
  }, [aplicarZoom, vista.tipo]);

  /* Cargar el documento. */
  useEffect(() => {
    let vigente = true;
    const cancelar = new AbortController();
    setVista({ tipo: 'cargando' });
    setProgreso(null);
    setLento(false);
    /* Si tarda, se ofrece reintentar en lugar de esperar sin fin. */
    const avisoLento = setTimeout(() => vigente && setLento(true), 15000);

    async function cargar() {
      try {
        if (solucion.origen === 'Editor') {
          const base = process.env.NEXT_PUBLIC_API_URL;
          const token = publico ? null : localStorage.getItem('access_token');
          const r = await fetch(
            `${base}/${publico ? 'publico/' : ''}soluciones/${solucion.idSolucion}/contenido`,
            { headers: token ? { Authorization: `Bearer ${token}` } : {}, signal: cancelar.signal },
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

        const blob = await obtenerBlobSolucion(solucion, publico, {
          signal: cancelar.signal,
          onProgreso: (p) => vigente && setProgreso(p),
        });
        if (!vigente) return;
        clearTimeout(avisoLento);
        setLento(false);

        if (esPdf) {
          asegurarPolyfills();
          const pdfjs = await import('pdfjs-dist');
          pdfjs.GlobalWorkerOptions.workerSrc = '/Tickets/pdfjs/pdf.worker.min.mjs';
          const documento = (await pdfjs.getDocument({ data: await blob.arrayBuffer() }).promise) as unknown as DocumentoPdf;
          if (!vigente) {
            documento.destroy();
            return;
          }
          pdf.current = documento;

          const primera = await documento.getPage(1);
          const ancho = primera.getViewport({ scale: 1 }).width;
          anchoPagina.current = ancho;
          const disponible = (desplazable.current?.clientWidth ?? window.innerWidth) - 24;
          const ajuste = limitar(Math.min(1.5, disponible / ancho));
          setZoomAjuste(ajuste);
          zoomActual.current = ajuste;
          setZoom(ajuste);
          setVista({ tipo: 'pdf', paginas: documento.numPages });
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
          html: DOMPurify.sanitize(XLSX.utils.sheet_to_html(libro.Sheets[nombre], { header: '', footer: '' })),
        }));
        if (vigente) setVista({ tipo: 'hojas', hojas });
      } catch {
        if (vigente) setVista({ tipo: 'error', mensaje: 'No fue posible mostrar el documento.' });
      }
    }

    cargar().finally(() => clearTimeout(avisoLento));

    return () => {
      vigente = false;
      cancelar.abort();
      clearTimeout(avisoLento);
      pdf.current?.destroy().catch(() => undefined);
      pdf.current = null;
    };
    /* Solo cambia si es otro documento (no por cada render del padre). */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [solucion.idSolucion, solucion.fechaActualizacion, publico, intento]);

  /* Word: se dibuja a tamaño real de página y se ajusta al ancho con zoom. */
  useEffect(() => {
    if (vista.tipo !== 'docx' || !contenedorDocx.current || !blobDocx.current) return;

    let vigente = true;
    const destino = contenedorDocx.current;

    import('docx-preview')
      .then(({ renderAsync }) =>
        renderAsync(blobDocx.current as Blob, destino, undefined, {
          inWrapper: true,
          ignoreWidth: false,
          ignoreHeight: false,
          breakPages: true,
          experimental: true,
          useBase64URL: true,
        }),
      )
      .then(() => {
        if (!vigente) return;
        const pagina = destino.querySelector('section.docx') as HTMLElement | null;
        const ancho = pagina?.offsetWidth || 816;
        anchoPagina.current = ancho;
        const disponible = (desplazable.current?.clientWidth ?? window.innerWidth) - 24;
        const ajuste = limitar(Math.min(1, disponible / ancho));
        setZoomAjuste(ajuste);
        zoomActual.current = ajuste;
        setZoom(ajuste);
      })
      .catch(() => {
        if (vigente) setVista({ tipo: 'error', mensaje: 'No fue posible mostrar el documento de Word.' });
      });

    return () => {
      vigente = false;
    };
  }, [vista.tipo]);

  /* PDF: se vuelve a dibujar con la resolución del zoom (texto nítido). */
  useEffect(() => {
    if (vista.tipo !== 'pdf' || !pdf.current) return;

    const documento = pdf.current;
    const tareas: { cancel: () => void }[] = [];
    let vigente = true;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);

    const temporizador = setTimeout(async () => {
      for (let n = 1; n <= documento.numPages && vigente; n++) {
        const lienzo = lienzos.current[n - 1];
        if (!lienzo) continue;
        try {
          const pagina = await documento.getPage(n);
          const vp = pagina.getViewport({ scale: zoom * dpr });
          const ctx = lienzo.getContext('2d');
          if (!ctx || !vigente) return;
          lienzo.width = Math.floor(vp.width);
          lienzo.height = Math.floor(vp.height);
          lienzo.style.width = `${Math.floor(vp.width / dpr)}px`;
          lienzo.style.height = `${Math.floor(vp.height / dpr)}px`;
          const tarea = pagina.render({ canvasContext: ctx, viewport: vp });
          tareas.push(tarea);
          await tarea.promise.catch(() => undefined);
        } catch {
          /* página cancelada */
        }
      }
    }, 120);

    /* Mientras se redibuja, se estira el lienzo para que el zoom responda al instante. */
    lienzos.current.forEach((l) => {
      if (!l || !l.dataset.ancho) return;
      const base = Number(l.dataset.ancho);
      const alto = Number(l.dataset.alto);
      l.style.width = `${base * zoom}px`;
      l.style.height = `${alto * zoom}px`;
    });

    return () => {
      vigente = false;
      clearTimeout(temporizador);
      tareas.forEach((t) => t.cancel());
    };
  }, [vista, zoom]);

  /* Tamaño base (zoom 1) de cada página PDF, para estirar mientras se redibuja. */
  useEffect(() => {
    if (vista.tipo !== 'pdf' || !pdf.current) return;
    const documento = pdf.current;
    (async () => {
      for (let n = 1; n <= documento.numPages; n++) {
        const l = lienzos.current[n - 1];
        if (!l) continue;
        const vp = (await documento.getPage(n)).getViewport({ scale: 1 });
        l.dataset.ancho = String(vp.width);
        l.dataset.alto = String(vp.height);
      }
    })().catch(() => undefined);
  }, [vista]);

  async function descargar() {
    setDescargando(true);
    try {
      await descargarSolucion(solucion, publico);
    } finally {
      setDescargando(false);
    }
  }

  const controlesZoom = conZoom && (
    <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-0.5">
      <button type="button" onClick={() => aplicarZoom(zoom / 1.25)} className="flex h-8 w-8 items-center justify-center rounded-md text-lg text-slate-700 hover:bg-slate-100" aria-label="Alejar">
        −
      </button>
      <button
        type="button"
        onClick={() => aplicarZoom(vista.tipo === 'html' || vista.tipo === 'hojas' ? 1 : zoomAjuste)}
        className="h-8 min-w-14 rounded-md px-1.5 text-xs font-semibold tabular-nums text-slate-700 hover:bg-slate-100"
        title="Ajustar al ancho"
      >
        {Math.round(zoom * 100)}%
      </button>
      <button type="button" onClick={() => aplicarZoom(zoom * 1.25)} className="flex h-8 w-8 items-center justify-center rounded-md text-lg text-slate-700 hover:bg-slate-100" aria-label="Acercar">
        +
      </button>
    </div>
  );

  return (
    <div className="fixed inset-0 z-[60] flex items-stretch justify-center bg-slate-900/60 backdrop-blur-sm sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={solucion.titulo}>
      <div className="flex h-full w-full flex-col overflow-hidden bg-white shadow-2xl sm:h-[94vh] sm:max-w-6xl sm:rounded-2xl">
        {/* Encabezado */}
        <div className="flex items-center gap-3 border-b border-slate-200 px-3 py-2.5 sm:px-5 sm:py-3">
          <span className={`hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[11px] font-bold sm:flex ${tipo.fondo} ${tipo.texto}`}>
            {solucion.origen === 'Editor' ? 'DOC' : tipo.etiqueta}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-slate-900 sm:text-base">{solucion.titulo}</p>
            <p className="truncate text-xs text-[#1d4ed8]">{rutaSolucion(solucion)}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <div className="hidden sm:block">{controlesZoom}</div>
            {accionExtra}
            <button
              type="button"
              onClick={descargar}
              disabled={descargando}
              className="hidden rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 sm:inline-block"
            >
              {descargando ? 'Descargando…' : 'Descargar'}
            </button>
            <button type="button" onClick={onCerrar} aria-label="Cerrar" className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
        </div>

        {/* Contenido */}
        <div ref={desplazable} className="relative flex-1 overflow-auto bg-slate-200/70" style={{ touchAction: 'pan-x pan-y' }}>
          {vista.tipo === 'cargando' && (
            <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center text-sm text-slate-500">
              <div className="flex items-center gap-3">
                <span className="h-5 w-5 animate-spin rounded-full border-2 border-slate-300 border-t-[#1d4ed8]" />
                {progreso !== null && progreso < 100 ? `Descargando documento… ${progreso}%` : 'Abriendo documento…'}
              </div>
              {progreso !== null && progreso < 100 && (
                <div className="h-1.5 w-56 overflow-hidden rounded-full bg-slate-200">
                  <div className="h-full rounded-full bg-[#1d4ed8] transition-all" style={{ width: `${progreso}%` }} />
                </div>
              )}
              {lento && (
                <div className="max-w-sm space-y-3">
                  <p>Está tardando más de lo normal. Puede volver a intentarlo o descargar el archivo.</p>
                  <div className="flex justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIntento((n) => n + 1)}
                      className="rounded-lg bg-[#1d4ed8] px-4 py-2 text-sm font-semibold text-white"
                    >
                      Reintentar
                    </button>
                    <button
                      type="button"
                      onClick={descargar}
                      className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700"
                    >
                      Descargar
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {vista.tipo === 'error' && (
            <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
              <p className="text-sm font-medium text-red-700">{vista.mensaje}</p>
              <div className="flex gap-2">
                <button type="button" onClick={() => setIntento((n) => n + 1)} className="rounded-lg bg-[#1d4ed8] px-4 py-2 text-sm font-semibold text-white">
                  Reintentar
                </button>
                <button type="button" onClick={descargar} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700">
                  Descargar documento
                </button>
              </div>
            </div>
          )}

          {vista.tipo === 'sinVista' && (
            <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
              <p className="font-semibold text-slate-800">Este formato no se puede mostrar en el navegador</p>
              <p className="max-w-md text-sm text-slate-500">Los archivos {tipo.etiqueta} se abren con su programa. Descárguelo para verlo.</p>
              <button type="button" onClick={descargar} className="rounded-lg bg-[#1d4ed8] px-4 py-2 text-sm font-semibold text-white">
                Descargar documento
              </button>
            </div>
          )}

          {vista.tipo === 'html' && (
            <div style={{ zoom }} className="min-w-fit p-0 sm:p-6">
              <div className="mx-auto max-w-3xl bg-white px-5 py-6 shadow-sm sm:rounded-xl sm:px-12 sm:py-10">
                {solucion.descripcion && <p className="mb-6 border-b border-slate-100 pb-4 text-sm text-slate-500">{solucion.descripcion}</p>}
                <div className="contenido-doc" dangerouslySetInnerHTML={{ __html: vista.html }} />
              </div>
            </div>
          )}

          {vista.tipo === 'pdf' && (
            <div className="flex min-w-fit flex-col items-center gap-3 p-3">
              {Array.from({ length: vista.paginas }, (_, i) => (
                <canvas
                  key={i}
                  ref={(el) => {
                    lienzos.current[i] = el;
                  }}
                  className="block bg-white shadow-md"
                  aria-label={`Página ${i + 1}`}
                />
              ))}
            </div>
          )}

          {vista.tipo === 'docx' && (
            <div className="min-w-fit p-3">
              <div ref={contenedorDocx} className="visor-docx mx-auto w-fit" style={{ zoom }} />
            </div>
          )}

          {vista.tipo === 'hojas' && (
            <div className="flex h-full flex-col">
              {vista.hojas.length > 1 && (
                <div className="sticky left-0 top-0 z-10 flex gap-1 overflow-x-auto border-b border-slate-200 bg-white px-3 pt-2">
                  {vista.hojas.map((h, i) => (
                    <button
                      key={h.nombre}
                      type="button"
                      onClick={() => setHoja(i)}
                      className={`-mb-px shrink-0 border-b-2 px-3 pb-2 text-xs font-semibold ${i === hoja ? 'border-[#1d4ed8] text-[#1d4ed8]' : 'border-transparent text-slate-500'}`}
                    >
                      {h.nombre}
                    </button>
                  ))}
                </div>
              )}
              <div style={{ zoom }} className="contenido-doc min-w-fit bg-white p-3" dangerouslySetInnerHTML={{ __html: vista.hojas[hoja]?.html ?? '' }} />
            </div>
          )}
        </div>

        {/* Barra inferior en celular: zoom y descarga */}
        <div className="flex items-center justify-between gap-2 border-t border-slate-200 bg-white px-3 py-2 sm:hidden" style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}>
          {controlesZoom || <span />}
          <button type="button" onClick={descargar} disabled={descargando} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700">
            {descargando ? 'Descargando…' : 'Descargar'}
          </button>
        </div>
      </div>
    </div>
  );
}
