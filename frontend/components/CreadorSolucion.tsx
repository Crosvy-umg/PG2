'use client';

import { useConfirmacion } from './DialogoConfirmacion';
import SelectorAlcance from './SelectorAlcance';
import { useCallback, useEffect, useRef, useState } from 'react';

import dynamic from 'next/dynamic';

import type { NodoArea } from './SelectorCategoria';
import type { Solucion } from './TarjetaSolucion';

import {
  descargarBlob,
  htmlADocx,
  htmlAPdf,
  nombreArchivoSeguro,
} from '../lib/exportarDocumento';

const EditorDocumento = dynamic(() => import('./EditorDocumento'), {
  ssr: false,
  loading: () => <div className="h-[480px] animate-pulse rounded-2xl bg-slate-100" />,
});

const CLAVE_BORRADOR = 'pg2_borrador_solucion';

interface Borrador {
  titulo: string;
  descripcion: string;
  idArea: string;
  idCategoria: string;
  publica: boolean;
  html: string;
  guardado: number;
}

function opcionesCategoria(area: NodoArea | undefined) {
  if (!area) return [];
  return area.categorias.flatMap((c) => [
    { id: c.idCategoria, nombre: c.subcategorias.length ? `${c.nombre} (todas)` : c.nombre },
    ...c.subcategorias.map((s) => ({ id: s.idCategoria, nombre: `${c.nombre} › ${s.nombre}` })),
  ]);
}

function leerBorrador(): Borrador | null {
  try {
    const texto = localStorage.getItem(CLAVE_BORRADOR);
    return texto ? (JSON.parse(texto) as Borrador) : null;
  } catch {
    return null;
  }
}

/*
 * Crear (o editar) un documento de solución en el sitio
 * y guardarlo como Word o PDF en la biblioteca.
 */
export default function CreadorSolucion({
  arbol,
  existente,
  onGuardado,
  onCancelar,
}: {
  arbol: NodoArea[];
  /* Documento creado en el editor que se quiere modificar. */
  existente?: Solucion | null;
  onGuardado: (mensaje: string) => void | Promise<void>;
  onCancelar: () => void;
}) {
  const [confirmar, dialogoConfirmacion] = useConfirmacion();

  const editando = !!existente;

  const [titulo, setTitulo] = useState(existente?.titulo ?? '');
  const [descripcion, setDescripcion] = useState(existente?.descripcion ?? '');
  const [idArea, setIdArea] = useState(existente?.area ? String(existente.area.idArea) : '');
  const [idCategoria, setIdCategoria] = useState(existente?.categoria ? String(existente.categoria.idCategoria) : '');
  const [publica, setPublica] = useState(existente?.publica ?? true);
  const [htmlInicial, setHtmlInicial] = useState<string | null>(editando ? null : '');
  const [html, setHtml] = useState('');
  const [vacio, setVacio] = useState(true);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [avisoBorrador, setAvisoBorrador] = useState('');
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);

  /* Cargar contenido existente o borrador guardado. */
  useEffect(() => {
    if (editando && existente) {
      const token = localStorage.getItem('access_token');
      fetch(`${process.env.NEXT_PUBLIC_API_URL}/soluciones/${existente.idSolucion}/contenido`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => setHtmlInicial(data?.contenidoHtml ?? ''))
        .catch(() => setHtmlInicial(''));
      return;
    }

    const b = leerBorrador();
    if (b && (b.html || b.titulo)) {
      setTitulo(b.titulo);
      setDescripcion(b.descripcion);
      setIdArea(b.idArea);
      setIdCategoria(b.idCategoria);
      setPublica(b.publica);
      setHtmlInicial(b.html);
      setAvisoBorrador(
        `Se recuperó su borrador del ${new Date(b.guardado).toLocaleString('es-GT', { dateStyle: 'medium', timeStyle: 'short' })}.`,
      );
    }
  }, [editando, existente]);

  /* Autoguardado del borrador (solo documentos nuevos). */
  useEffect(() => {
    if (editando) return;
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = setTimeout(() => {
      try {
        if (!titulo && vacio) return;
        const b: Borrador = { titulo, descripcion, idArea, idCategoria, publica, html, guardado: Date.now() };
        localStorage.setItem(CLAVE_BORRADOR, JSON.stringify(b));
      } catch {
        /* almacenamiento lleno o no disponible */
      }
    }, 800);
    return () => {
      if (temporizador.current) clearTimeout(temporizador.current);
    };
  }, [editando, titulo, descripcion, idArea, idCategoria, publica, html, vacio]);

  const alCambiar = useCallback((nuevo: string, estaVacio: boolean) => {
    setHtml(nuevo);
    setVacio(estaVacio);
  }, []);

  function validar(paraGuardar: boolean) {
    if (!titulo.trim()) return 'Escriba el título del documento.';
    if (vacio) return 'El documento está vacío.';
    if (paraGuardar && !idArea) return 'Seleccione el área.';
    return '';
  }

  async function generar(formato: 'pdf' | 'docx') {
    const desc = descripcion.trim() || undefined;
    const blob = formato === 'pdf' ? await htmlAPdf(titulo.trim(), html, desc) : await htmlADocx(titulo.trim(), html, desc);
    return { blob, nombre: nombreArchivoSeguro(titulo, formato) };
  }

  async function descargar(formato: 'pdf' | 'docx') {
    const v = validar(false);
    if (v) return setError(v);
    setError('');
    setOcupado(`descargar-${formato}`);
    try {
      const { blob, nombre } = await generar(formato);
      descargarBlob(blob, nombre);
    } catch {
      setError('No fue posible generar el documento.');
    } finally {
      setOcupado(null);
    }
  }

  async function guardar(formato: 'pdf' | 'docx') {
    const v = validar(true);
    if (v) return setError(v);
    setError('');
    setOcupado(`guardar-${formato}`);

    try {
      const { blob, nombre } = await generar(formato);
      const tipo =
        formato === 'pdf'
          ? 'application/pdf'
          : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

      const datos = new FormData();
      datos.append('titulo', titulo.trim());
      datos.append('descripcion', descripcion.trim());
      datos.append('idArea', idArea);
      datos.append('idCategoria', idCategoria || '');
      datos.append('publica', String(publica));
      datos.append('contenidoHtml', html);
      datos.append('archivo', new File([blob], nombre, { type: tipo }));

      const token = localStorage.getItem('access_token');
      const r = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/soluciones${editando ? `/${existente!.idSolucion}/documento` : ''}`,
        {
          method: editando ? 'PATCH' : 'POST',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: datos,
        },
      );
      const data = await r.json().catch(() => null);

      if (!r.ok) {
        setError(Array.isArray(data?.message) ? data.message.join('. ') : data?.message ?? 'No fue posible guardar el documento.');
        return;
      }

      if (!editando) {
        try {
          localStorage.removeItem(CLAVE_BORRADOR);
        } catch {
          /* sin almacenamiento */
        }
      }

      await onGuardado(
        editando
          ? `Se actualizó "${titulo.trim()}" (${formato === 'pdf' ? 'PDF' : 'Word'}).`
          : `Se guardó "${titulo.trim()}" en Soluciones como ${formato === 'pdf' ? 'PDF' : 'Word'}.`,
      );
    } catch {
      setError('No fue posible generar o guardar el documento.');
    } finally {
      setOcupado(null);
    }
  }

  async function descartarBorrador() {
    const aceptado = await confirmar({
      titulo: '¿Descartar el borrador?',
      mensaje: 'Se perderá lo escrito y empezará un documento nuevo.',
      textoConfirmar: 'Descartar',
      peligro: true,
    });
    if (!aceptado) return;
    try {
      localStorage.removeItem(CLAVE_BORRADOR);
    } catch {
      /* sin almacenamiento */
    }
    setTitulo('');
    setDescripcion('');
    setIdArea('');
    setIdCategoria('');
    setPublica(true);
    setAvisoBorrador('');
    setHtmlInicial(null);
    setTimeout(() => setHtmlInicial(''), 0);
  }

  const area = arbol.find((a) => String(a.idArea) === idArea);
  const campo =
    'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-[#1F4697] focus:ring-2 focus:ring-blue-100';
  const boton = (principal: boolean) =>
    `rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
      principal ? 'bg-[#1F4697] text-white shadow-sm hover:bg-blue-900' : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
    }`;

  return (
    <div className="mt-6 space-y-4">
      {dialogoConfirmacion}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">{editando ? 'Editar documento' : 'Crear documento'}</h2>
          <p className="text-xs text-slate-500">
            {editando
              ? 'Al guardar se reemplaza la versión publicada.'
              : 'Se guarda un borrador automáticamente en este equipo mientras escribe.'}
          </p>
        </div>
        <div className="flex gap-2">
          {!editando && avisoBorrador && (
            <button type="button" onClick={descartarBorrador} className="text-xs font-semibold text-slate-500 hover:text-red-600">
              Descartar borrador
            </button>
          )}
          <button type="button" onClick={onCancelar} className={boton(false)}>
            Cerrar
          </button>
        </div>
      </div>

      {avisoBorrador && !editando && (
        <p className="rounded-xl border border-blue-100 bg-blue-50 px-4 py-2.5 text-sm text-[#1F4697]">{avisoBorrador}</p>
      )}

      <div className="grid gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5 lg:grid-cols-4">
        <div className="lg:col-span-2">
          <label htmlFor="tituloDoc" className="mb-1.5 block text-sm font-semibold text-slate-700">Título *</label>
          <input id="tituloDoc" value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={150} placeholder="Ej. Cómo configurar la impresora de tienda" className={campo} />
        </div>
        <div>
          <label htmlFor="areaDoc" className="mb-1.5 block text-sm font-semibold text-slate-700">Área *</label>
          <select
            id="areaDoc"
            value={idArea}
            onChange={(e) => {
              setIdArea(e.target.value);
              setIdCategoria('');
            }}
            className={campo}
          >
            <option value="">Seleccione</option>
            {arbol.map((a) => (
              <option key={a.idArea} value={a.idArea}>{a.nombre}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="catDoc" className="mb-1.5 block text-sm font-semibold text-slate-700">Categoría</label>
          <select id="catDoc" value={idCategoria} onChange={(e) => setIdCategoria(e.target.value)} disabled={!area} className={`${campo} disabled:bg-slate-100`}>
            <option value="">Toda el área</option>
            {opcionesCategoria(area).map((o) => (
              <option key={o.id} value={o.id}>{o.nombre}</option>
            ))}
          </select>
        </div>
        <div className="lg:col-span-3">
          <label htmlFor="descDoc" className="mb-1.5 block text-sm font-semibold text-slate-700">Resumen</label>
          <input id="descDoc" value={descripcion} onChange={(e) => setDescripcion(e.target.value)} maxLength={300} placeholder="¿Qué problema resuelve?" className={campo} />
        </div>
        <div className="lg:col-span-4">
          <p className="mb-1.5 text-sm font-semibold text-slate-700">¿Con quién se comparte?</p>
          <SelectorAlcance publica={publica} onChange={setPublica} nombreArea={area?.nombre} compacto />
        </div>
      </div>

      {htmlInicial === null ? (
        <div className="h-[480px] animate-pulse rounded-2xl bg-slate-100" />
      ) : (
        <EditorDocumento contenidoInicial={htmlInicial} onCambio={alCambiar} onError={setError} />
      )}

      {error && (
        <p className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{error}</p>
      )}

      {/* Acciones */}
      <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border sm:shadow-lg">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => descargar('docx')} disabled={!!ocupado} className={boton(false)}>
            {ocupado === 'descargar-docx' ? 'Generando…' : 'Descargar Word'}
          </button>
          <button type="button" onClick={() => descargar('pdf')} disabled={!!ocupado} className={boton(false)}>
            {ocupado === 'descargar-pdf' ? 'Generando…' : 'Descargar PDF'}
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => guardar('docx')} disabled={!!ocupado} className={boton(true)}>
            {ocupado === 'guardar-docx' ? 'Guardando…' : 'Guardar como Word'}
          </button>
          <button
            type="button"
            onClick={() => guardar('pdf')}
            disabled={!!ocupado}
            className="rounded-xl bg-[#EC2328] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {ocupado === 'guardar-pdf' ? 'Guardando…' : 'Guardar como PDF'}
          </button>
        </div>
      </div>
    </div>
  );
}
