'use client';

import { useConfirmacion } from '../../components/DialogoConfirmacion';
import {
  DragEvent,
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { useRouter } from 'next/navigation';

import AppShell from '../../components/AppShell';

import TarjetaSolucion, {
  Solucion,
  formatearTamano,
} from '../../components/TarjetaSolucion';

import type { NodoArea } from '../../components/SelectorCategoria';

import CreadorSolucion from '../../components/CreadorSolucion';

interface Perfil {
  sub: number;
  usuario: string;
  idRol: number;
  rol: string;
}

interface Carpeta {
  idCarpeta: number;
  nombre: string;
  descripcion: string | null;
  color: string | null;
  total: number;
}

const COLORES_CARPETA = ['#1d4ed8', '#dc2626', '#059669', '#d97706', '#7c3aed', '#0891b2', '#64748b'];

const EXTENSIONES = '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx';
const MAX_BYTES = 20 * 1024 * 1024;

/* Opciones de categoría de un área: principales y subcategorías. */
function opcionesCategoria(area: NodoArea | undefined) {
  if (!area) return [];
  return area.categorias.flatMap((c) => [
    { id: c.idCategoria, nombre: c.subcategorias.length ? `${c.nombre} (todas)` : c.nombre },
    ...c.subcategorias.map((s) => ({ id: s.idCategoria, nombre: `${c.nombre} › ${s.nombre}` })),
  ]);
}

export default function SolucionesPage() {
  const [confirmar, dialogoConfirmacion] = useConfirmacion();

  const router = useRouter();

  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [arbol, setArbol] = useState<NodoArea[]>([]);
  const [soluciones, setSoluciones] = useState<Solucion[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');

  const [filtroArea, setFiltroArea] = useState<number | null>(null);
  const [busqueda, setBusqueda] = useState('');
  const [verArchivadas, setVerArchivadas] = useState(false);

  /* Carpetas: null = vista principal */
  const [carpetas, setCarpetas] = useState<Carpeta[]>([]);
  const [carpetaActual, setCarpetaActual] = useState<number | null>(null);
  const [formCarpeta, setFormCarpeta] = useState<{ id: number | null; nombre: string; color: string } | null>(null);
  const [idCarpetaForm, setIdCarpetaForm] = useState('');

  /* Formulario de carga */
  const [mostrarForm, setMostrarForm] = useState(false);
  /* Editor: null = cerrado, 'nuevo' o la solución a editar */
  const [editor, setEditor] = useState<'nuevo' | Solucion | null>(null);
  const [titulo, setTitulo] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [idAreaForm, setIdAreaForm] = useState('');
  const [idCategoriaForm, setIdCategoriaForm] = useState('');
  const [publica, setPublica] = useState(true);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [arrastrando, setArrastrando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [procesando, setProcesando] = useState<number | null>(null);
  const inputArchivo = useRef<HTMLInputElement>(null);

  const esAgente = !!perfil && [2, 6, 7].includes(Number(perfil.idRol));

  /* Las soluciones son solo de IT: el área se toma sola. */
  const areaIT = arbol.find((a) => /^(it|tecnolog|inform)/i.test(a.nombre.trim())) ?? arbol[0];
  useEffect(() => {
    if (areaIT && !idAreaForm) setIdAreaForm(String(areaIT.idArea));
  }, [areaIT, idAreaForm]);

  const cargarSoluciones = useCallback(
    async (incluirArchivadas: boolean) => {
      const token = localStorage.getItem('access_token');
      if (!token) return;

      const r = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/soluciones${incluirArchivadas ? '?todas=true' : ''}`,
        { headers: { Authorization: `Bearer ${token}` } },
      );

      if (r.status === 401) {
        localStorage.removeItem('access_token');
        router.replace('/');
        return;
      }

      if (!r.ok) throw new Error();
      setSoluciones(await r.json());

      const rc = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/soluciones/carpetas`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (rc.ok) setCarpetas(await rc.json());
    },
    [router],
  );

  useEffect(() => {
    async function cargar() {
      const token = localStorage.getItem('access_token');
      if (!token) {
        router.replace('/');
        return;
      }

      try {
        const rp = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/auth/perfil`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!rp.ok) {
          localStorage.removeItem('access_token');
          router.replace('/');
          return;
        }
        const data = await rp.json();
        const p = data.usuario && typeof data.usuario === 'object' ? data.usuario : data;
        /* Las soluciones solo las ve el personal de IT. */
        if (![2, 6, 7].includes(Number(p?.idRol))) {
          router.replace('/dashboard');
          return;
        }
        setPerfil(p);

        const ra = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/categorias/arbol`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (ra.ok) setArbol(await ra.json());

        await cargarSoluciones(false);
      } catch {
        setError('No fue posible cargar las soluciones.');
      } finally {
        setCargando(false);
      }
    }

    cargar();
  }, [router, cargarSoluciones]);

  const buscando = busqueda.trim().length > 0;

  const visibles = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    return soluciones.filter(
      (s) =>
        /* Al buscar se revisan todas las carpetas. */
        (texto ? true : (s.idCarpeta ?? null) === carpetaActual) &&
        (!texto ||
          [s.titulo, s.descripcion, s.nombreOriginal, s.categoria?.nombre, s.categoria?.padre?.nombre]
            .filter(Boolean)
            .some((v) => String(v).toLowerCase().includes(texto))),
    );
  }, [soluciones, filtroArea, busqueda, carpetaActual]);

  const conteoPorArea = useMemo(() => {
    const m = new Map<number, number>();
    for (const s of soluciones) {
      if (s.area && s.activo !== false) m.set(s.area.idArea, (m.get(s.area.idArea) ?? 0) + 1);
    }
    return m;
  }, [soluciones]);

  function elegirArchivo(f: File | undefined | null) {
    if (!f) return;
    if (f.size > MAX_BYTES) {
      setError('El documento supera 20 MB.');
      return;
    }
    setError('');
    setArchivo(f);
    if (!titulo.trim()) setTitulo(f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
  }

  function soltar(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setArrastrando(false);
    elegirArchivo(e.dataTransfer.files?.[0]);
  }

  async function subir(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    setMensaje('');

    if (!titulo.trim() || !idAreaForm || !archivo) {
      setError('Indique el título y el documento.');
      return;
    }

    const token = localStorage.getItem('access_token');
    if (!token) return;

    const datos = new FormData();
    datos.append('titulo', titulo.trim());
    if (descripcion.trim()) datos.append('descripcion', descripcion.trim());
    if (idCarpetaForm) datos.append('idCarpeta', idCarpetaForm);
    datos.append('idArea', idAreaForm);
    if (idCategoriaForm) datos.append('idCategoria', idCategoriaForm);
    datos.append('publica', String(publica));
    datos.append('archivo', archivo);

    setGuardando(true);

    try {
      const r = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/soluciones`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: datos,
      });
      const data = await r.json().catch(() => null);

      if (!r.ok) {
        setError(Array.isArray(data?.message) ? data.message.join('. ') : data?.message ?? 'No fue posible subir la solución.');
        return;
      }

      setMensaje(`Se publicó "${data.titulo}".`);
      setTitulo('');
      setDescripcion('');
      setIdCategoriaForm('');
      setArchivo(null);
      setMostrarForm(false);
      await cargarSoluciones(verArchivadas);
    } catch {
      setError('No fue posible conectar con el servidor.');
    } finally {
      setGuardando(false);
    }
  }

  async function actualizar(s: Solucion, cambios: Partial<Pick<Solucion, 'publica' | 'activo' | 'idCarpeta'>>, texto: string) {
    const token = localStorage.getItem('access_token');
    if (!token) return;

    setProcesando(s.idSolucion);
    setError('');
    setMensaje('');

    try {
      const r = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/soluciones/${s.idSolucion}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(cambios),
      });

      if (!r.ok) {
        const data = await r.json().catch(() => null);
        setError(data?.message ?? 'No fue posible actualizar la solución.');
        return;
      }

      setMensaje(texto);
      await cargarSoluciones(verArchivadas);
    } catch {
      setError('No fue posible conectar con el servidor.');
    } finally {
      setProcesando(null);
    }
  }

  /* Administrador, supervisor o autor pueden eliminar. */
  function puedeEliminar(s: Solucion) {
    if (!perfil) return false;
    return [6, 7].includes(Number(perfil.idRol)) || s.usuario?.id === Number(perfil.sub);
  }

  async function eliminar(s: Solucion) {
    const confirmado = await confirmar({
      titulo: '¿Eliminar la solución?',
      mensaje: (
        <>
          <p className="font-semibold text-slate-800">{s.titulo}</p>
          <p className="mt-2">Se borrará el documento del servidor y no se podrá recuperar. Si solo quiere ocultarla, use “Archivar”.</p>
        </>
      ),
      textoConfirmar: 'Eliminar',
      peligro: true,
    });
    if (!confirmado) return;

    const token = localStorage.getItem('access_token');
    if (!token) return;

    setProcesando(s.idSolucion);
    setError('');
    setMensaje('');

    try {
      const r = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/soluciones/${s.idSolucion}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!r.ok) {
        const data = await r.json().catch(() => null);
        setError(data?.message ?? 'No fue posible eliminar la solución.');
        return;
      }

      if (editor !== null && editor !== 'nuevo' && editor.idSolucion === s.idSolucion) {
        setEditor(null);
      }
      setMensaje('La solución se eliminó.');
      await cargarSoluciones(verArchivadas);
    } catch {
      setError('No fue posible conectar con el servidor.');
    } finally {
      setProcesando(null);
    }
  }

  async function guardarCarpeta(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!formCarpeta) return;
    const nombre = formCarpeta.nombre.trim();
    if (!nombre) {
      setError('Escriba el nombre de la carpeta.');
      return;
    }

    const token = localStorage.getItem('access_token');
    if (!token) return;

    setGuardando(true);
    setError('');
    setMensaje('');

    try {
      const r = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/soluciones/carpetas${formCarpeta.id ? `/${formCarpeta.id}` : ''}`,
        {
          method: formCarpeta.id ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ nombre, color: formCarpeta.color }),
        },
      );
      const data = await r.json().catch(() => null);
      if (!r.ok) {
        setError(Array.isArray(data?.message) ? data.message.join('. ') : data?.message ?? 'No fue posible guardar la carpeta.');
        return;
      }
      setMensaje(formCarpeta.id ? `La carpeta ahora se llama "${data.nombre}".` : `Se creó la carpeta "${data.nombre}".`);
      setFormCarpeta(null);
      await cargarSoluciones(verArchivadas);
    } catch {
      setError('No fue posible conectar con el servidor.');
    } finally {
      setGuardando(false);
    }
  }

  async function eliminarCarpeta(c: Carpeta) {
    const confirmado = await confirmar({
      titulo: '¿Eliminar la carpeta?',
      mensaje: (
        <>
          <p className="font-semibold text-slate-800">{c.nombre}</p>
          <p className="mt-2">
            Los documentos que tiene no se borran: pasan a la vista principal (sin carpeta).
          </p>
        </>
      ),
      textoConfirmar: 'Eliminar carpeta',
      peligro: true,
    });
    if (!confirmado) return;

    const token = localStorage.getItem('access_token');
    if (!token) return;

    setError('');
    setMensaje('');

    try {
      const r = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/soluciones/carpetas/${c.idCarpeta}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await r.json().catch(() => null);
      if (!r.ok) {
        setError(data?.message ?? 'No fue posible eliminar la carpeta.');
        return;
      }
      setMensaje(`Se eliminó la carpeta "${c.nombre}".`);
      setCarpetaActual(null);
      await cargarSoluciones(verArchivadas);
    } catch {
      setError('No fue posible conectar con el servidor.');
    }
  }

  function abrirCarpeta(id: number | null) {
    setCarpetaActual(id);
    setBusqueda('');
    setFormCarpeta(null);
    setIdCarpetaForm(id ? String(id) : '');
  }

  if (cargando) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f4f6f9]">
        <p className="text-[#64748b]">Cargando...</p>
      </main>
    );
  }

  if (!perfil) return null;

  const esSupervisor = [6, 7].includes(Number(perfil.idRol));
  const carpeta = carpetas.find((c) => c.idCarpeta === carpetaActual) ?? null;

  const areaForm = arbol.find((a) => String(a.idArea) === idAreaForm);
  const claseCampo =
    'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-[#1d4ed8] focus:ring-2 focus:ring-blue-100';

  return (
    <AppShell perfil={perfil}>
      {dialogoConfirmacion}
      <section className="mx-auto max-w-6xl px-4 py-5 sm:px-6 sm:py-8 lg:px-8">
        {/* Encabezado */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#1d4ed8] via-[#1e40af] to-[#1e3a8a] px-5 py-6 sm:rounded-3xl sm:px-8 sm:py-8 text-white shadow-lg">
          <div className="absolute -right-16 -top-20 h-64 w-64 rounded-full bg-white/5" />
          <div className="relative flex flex-wrap items-end justify-between gap-6">
            <div className="max-w-2xl">
              <p className="text-sm font-semibold text-blue-100">Base de conocimiento</p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Soluciones</h1>
              <p className="mt-2 text-sm leading-6 text-blue-100">
                Guías y documentos para resolver los problemas más frecuentes sin esperar.
                Revise aquí antes de crear un ticket.
              </p>
            </div>
            {esAgente && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditor('nuevo');
                    setMostrarForm(false);
                  }}
                  className="rounded-xl bg-white px-5 py-3 text-sm font-semibold text-[#1d4ed8] shadow transition hover:bg-blue-50"
                >
                  + Crear documento
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMostrarForm((v) => !v);
                    setIdCarpetaForm(carpetaActual ? String(carpetaActual) : '');
                    setEditor(null);
                  }}
                  className="rounded-xl bg-white/10 px-5 py-3 text-sm font-semibold text-white ring-1 ring-white/30 transition hover:bg-white/20"
                >
                  {mostrarForm ? 'Cerrar' : 'Subir archivo'}
                </button>
              </div>
            )}
          </div>

          <div className="relative mt-6">
            <svg className="pointer-events-none absolute left-4 top-3.5 h-5 w-5 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input
              type="search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="¿Qué necesita resolver? Ej. contraseña, impresora, estado de cuenta…"
              className="w-full rounded-2xl border-0 bg-white py-3.5 pl-12 pr-4 text-slate-900 shadow-lg outline-none placeholder:text-slate-400 focus:ring-4 focus:ring-white/30"
            />
          </div>
        </div>

        {(error || mensaje) && (
          <div
            className={`mt-6 rounded-xl px-4 py-3 text-sm font-medium ${
              error ? 'border border-red-100 bg-red-50 text-red-700' : 'border border-emerald-200 bg-emerald-50 text-emerald-800'
            }`}
          >
            {error || mensaje}
          </div>
        )}

        {/* Editor de documentos */}
        {esAgente && editor && (
          <CreadorSolucion
            key={editor === 'nuevo' ? 'nuevo' : editor.idSolucion}
            arbol={arbol}
            existente={editor === 'nuevo' ? null : editor}
            idCarpeta={carpetaActual}
            onCancelar={() => setEditor(null)}
            onGuardado={async (texto) => {
              setEditor(null);
              setError('');
              setMensaje(texto);
              await cargarSoluciones(verArchivadas);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {/* Formulario de carga */}
        {esAgente && mostrarForm && (
          <form onSubmit={subir} className="mt-6 grid gap-6 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-6 lg:grid-cols-2">
            <div className="space-y-4">
              <h2 className="text-base font-semibold text-slate-900">Nueva solución</h2>

              <div>
                <label htmlFor="titulo" className="mb-1.5 block text-sm font-semibold text-slate-700">Título *</label>
                <input id="titulo" value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={150} placeholder="Ej. Cómo restablecer la contraseña de SAP" className={claseCampo} />
              </div>

              <div>
                <div>
                  <label htmlFor="categoriaSol" className="mb-1.5 block text-sm font-semibold text-slate-700">Categoría</label>
                  <select id="categoriaSol" value={idCategoriaForm} onChange={(e) => setIdCategoriaForm(e.target.value)} disabled={!areaForm} className={`${claseCampo} disabled:bg-slate-100`}>
                    <option value="">General</option>
                    {opcionesCategoria(areaForm).map((o) => (
                      <option key={o.id} value={o.id}>{o.nombre}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="carpetaSol" className="mb-1.5 block text-sm font-semibold text-slate-700">Carpeta</label>
                <select id="carpetaSol" value={idCarpetaForm} onChange={(e) => setIdCarpetaForm(e.target.value)} className={claseCampo}>
                  <option value="">Sin carpeta</option>
                  {carpetas.map((c) => (
                    <option key={c.idCarpeta} value={c.idCarpeta}>{c.nombre}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="descripcionSol" className="mb-1.5 block text-sm font-semibold text-slate-700">Descripción</label>
                <textarea id="descripcionSol" rows={4} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} maxLength={3000} placeholder="¿Qué problema resuelve y cuándo usarla?" className={`${claseCampo} resize-none`} />
              </div>

            </div>

            <div className="flex flex-col">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setArrastrando(true);
                }}
                onDragLeave={() => setArrastrando(false)}
                onDrop={soltar}
                onClick={() => inputArchivo.current?.click()}
                className={`flex flex-1 cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition ${
                  arrastrando ? 'border-[#1d4ed8] bg-blue-50' : 'border-slate-300 bg-slate-50 hover:border-[#1d4ed8]'
                }`}
              >
                <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#1d4ed8" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
                  <path d="M14 3v5h5M12 18v-6M9 15l3-3 3 3" />
                </svg>
                {archivo ? (
                  <>
                    <p className="mt-3 font-semibold text-slate-900">{archivo.name}</p>
                    <p className="text-xs text-slate-500">{formatearTamano(archivo.size)} · clic para cambiar</p>
                  </>
                ) : (
                  <>
                    <p className="mt-3 font-semibold text-[#1d4ed8]">Arrastre el documento o haga clic</p>
                    <p className="mt-1 text-xs text-slate-500">PDF, Word, Excel o PowerPoint · máximo 20 MB</p>
                  </>
                )}
                <input ref={inputArchivo} type="file" accept={EXTENSIONES} className="hidden" onChange={(e) => elegirArchivo(e.target.files?.[0])} />
              </div>

              <button type="submit" disabled={guardando} className="mt-4 rounded-xl bg-[#1d4ed8] px-4 py-3 font-semibold text-white transition hover:bg-blue-900 disabled:bg-slate-400">
                {guardando ? 'Subiendo…' : 'Publicar solución'}
              </button>
            </div>
          </form>
        )}

        {!editor && (
        <>
        {/* Filtros */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
          </div>

          {esAgente && (
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <input
                type="checkbox"
                checked={verArchivadas}
                onChange={async (e) => {
                  setVerArchivadas(e.target.checked);
                  await cargarSoluciones(e.target.checked).catch(() => setError('No fue posible cargar las soluciones.'));
                }}
                className="h-4 w-4 accent-[#1d4ed8]"
              />
              Ver archivadas
            </label>
          )}
        </div>

        {/* Carpetas */}
        {!buscando && (
          <div className="mt-6">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <nav className="flex flex-wrap items-center gap-1.5 text-sm" aria-label="Ubicación">
                <button
                  type="button"
                  onClick={() => abrirCarpeta(null)}
                  className={`font-semibold ${carpeta ? 'text-[#1d4ed8] hover:underline' : 'text-slate-900'}`}
                >
                  Todas las carpetas
                </button>
                {carpeta && (
                  <>
                    <span className="text-slate-400">›</span>
                    <span className="font-semibold text-slate-900">📁 {carpeta.nombre}</span>
                  </>
                )}
              </nav>

              {esAgente && (
                <div className="flex flex-wrap gap-2">
                  {carpeta ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setFormCarpeta({ id: carpeta.idCarpeta, nombre: carpeta.nombre, color: carpeta.color ?? COLORES_CARPETA[0] })}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-[#1d4ed8]"
                      >
                        Renombrar
                      </button>
                      {esSupervisor && (
                        <button
                          type="button"
                          onClick={() => eliminarCarpeta(carpeta)}
                          className="rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
                        >
                          Eliminar carpeta
                        </button>
                      )}
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setFormCarpeta({ id: null, nombre: '', color: COLORES_CARPETA[0] })}
                      className="rounded-lg bg-[#1d4ed8] px-3 py-2 text-xs font-semibold text-white hover:bg-blue-900"
                    >
                      + Nueva carpeta
                    </button>
                  )}
                </div>
              )}
            </div>

            {formCarpeta && (
              <form onSubmit={guardarCarpeta} className="mb-4 flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <label className="min-w-[14rem] flex-1 text-sm font-semibold text-slate-700">
                  {formCarpeta.id ? 'Nuevo nombre' : 'Nombre de la carpeta'}
                  <input
                    autoFocus
                    value={formCarpeta.nombre}
                    maxLength={100}
                    onChange={(e) => setFormCarpeta({ ...formCarpeta, nombre: e.target.value })}
                    placeholder="Ej. SAP, Impresoras, Correo"
                    className={`mt-1.5 ${claseCampo}`}
                  />
                </label>
                <div>
                  <p className="text-sm font-semibold text-slate-700">Color</p>
                  <div className="mt-1.5 flex gap-1.5">
                    {COLORES_CARPETA.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setFormCarpeta({ ...formCarpeta, color: c })}
                        aria-label={`Color ${c}`}
                        className={`h-8 w-8 rounded-full ring-offset-2 ${formCarpeta.color === c ? 'ring-2 ring-slate-900' : ''}`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button type="submit" disabled={guardando} className="rounded-lg bg-[#1d4ed8] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-900 disabled:bg-slate-400">
                    {guardando ? 'Guardando…' : formCarpeta.id ? 'Guardar' : 'Crear carpeta'}
                  </button>
                  <button type="button" onClick={() => setFormCarpeta(null)} className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50">
                    Cancelar
                  </button>
                </div>
              </form>
            )}

            {!carpeta && carpetas.length > 0 && (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {carpetas.map((c) => (
                  <button
                    key={c.idCarpeta}
                    type="button"
                    onClick={() => abrirCarpeta(c.idCarpeta)}
                    className="group flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 text-left shadow-sm transition hover:border-[#1d4ed8] hover:shadow-md"
                  >
                    <span
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
                      style={{ color: c.color ?? '#1d4ed8', backgroundColor: `${c.color ?? '#1d4ed8'}1a` }}
                    >
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                        <path d="M3 6.5A2.5 2.5 0 0 1 5.5 4h4l2 2h7A2.5 2.5 0 0 1 21 8.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z" />
                      </svg>
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-slate-900 group-hover:text-[#1d4ed8]">{c.nombre}</span>
                      <span className="text-xs text-slate-500">
                        {c.total} {c.total === 1 ? 'documento' : 'documentos'}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            )}

            {!carpeta && carpetas.length > 0 && visibles.length > 0 && (
              <h2 className="mt-6 text-sm font-semibold uppercase tracking-wide text-slate-500">Sin carpeta</h2>
            )}
          </div>
        )}

        {/* Lista */}
        {visibles.length === 0 && !buscando && !carpeta && carpetas.length > 0 ? null : visibles.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
            <p className="font-semibold text-slate-800">
              {carpeta && !buscando
                ? 'Esta carpeta está vacía'
                : soluciones.length === 0
                  ? 'Aún no hay soluciones publicadas'
                  : 'No encontramos soluciones con esa búsqueda'}
            </p>
            <p className="mt-1 text-sm text-slate-500">
              {esAgente ? 'Cree la primera con “Crear documento” o suba un archivo.' : '¿No encontró lo que buscaba? Cree un ticket y lo atenderemos.'}
            </p>
            {!esAgente && (
              <button type="button" onClick={() => router.push('/tickets/nuevo')} className="mt-4 rounded-lg bg-[#dc2626] px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700">
                Crear ticket
              </button>
            )}
          </div>
        ) : (
          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            {visibles.map((s) => (
              <TarjetaSolucion
                key={s.idSolucion}
                solucion={s}
                mostrarCarpeta={buscando}
                accionVisor={
                  esAgente && s.origen === 'Editor' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setEditor(s);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="rounded-lg bg-[#1d4ed8] px-3 py-2 text-xs font-semibold text-white"
                    >
                      Editar
                    </button>
                  ) : undefined
                }
                acciones={
                  esAgente ? (
                    <>
                      {s.origen === 'Editor' && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditor(s);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="rounded-lg border border-[#1d4ed8] px-2.5 py-1 text-xs font-semibold text-[#1d4ed8] hover:bg-blue-50"
                        >
                          Editar
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={procesando === s.idSolucion}
                        onClick={() => actualizar(s, { activo: s.activo === false }, s.activo === false ? 'La solución se restauró.' : 'La solución se archivó.')}
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                      >
                        {s.activo === false ? 'Restaurar' : 'Archivar'}
                      </button>
                      {carpetas.length > 0 && (
                        <select
                          aria-label="Mover a carpeta"
                          disabled={procesando === s.idSolucion}
                          value={s.idCarpeta ?? ''}
                          onChange={(e) => {
                            const id = e.target.value ? Number(e.target.value) : null;
                            const destino = carpetas.find((c) => c.idCarpeta === id);
                            actualizar(
                              s,
                              { idCarpeta: id },
                              destino ? `"${s.titulo}" se movió a ${destino.nombre}.` : `"${s.titulo}" quedó sin carpeta.`,
                            );
                          }}
                          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                        >
                          <option value="">📁 Sin carpeta</option>
                          {carpetas.map((c) => (
                            <option key={c.idCarpeta} value={c.idCarpeta}>📁 {c.nombre}</option>
                          ))}
                        </select>
                      )}
                      {puedeEliminar(s) && (
                        <button
                          type="button"
                          disabled={procesando === s.idSolucion}
                          onClick={() => eliminar(s)}
                          className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                        >
                          Eliminar
                        </button>
                      )}
                    </>
                  ) : undefined
                }
              />
            ))}
          </div>
        )}
        </>
        )}
      </section>
    </AppShell>
  );
}
