'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';

import { useRouter } from 'next/navigation';

import AppShell from '../../components/AppShell';
import { Dialogo, useConfirmacion } from '../../components/DialogoConfirmacion';

import type {
  NodoArea,
  NodoCategoria,
} from '../../components/SelectorCategoria';

interface Perfil {
  sub: number;
  usuario: string;
  idRol: number;
  rol: string;
}

function Interruptor({
  activo,
  ocupado,
  onClick,
  etiqueta,
}: {
  activo: boolean;
  ocupado: boolean;
  onClick: () => void;
  etiqueta: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={activo}
      aria-label={etiqueta}
      disabled={ocupado}
      onClick={onClick}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition disabled:opacity-50 ${
        activo ? 'bg-[#1d4ed8]' : 'bg-slate-300'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 rounded-full bg-white shadow transition ${
          activo ? 'translate-x-[18px]' : 'translate-x-0.5'
        }`}
      />
    </button>
  );
}

export default function CategoriasPage() {
  const router = useRouter();

  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [arbol, setArbol] = useState<NodoArea[]>([]);
  const [idArea, setIdArea] = useState<number | null>(null);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [cambiando, setCambiando] = useState<number | null>(null);
  const [mensaje, setMensaje] = useState('');
  const [error, setError] = useState('');

  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [idPadre, setIdPadre] = useState<string>('');

  /* Crear / editar área */
  const [dialogoArea, setDialogoArea] = useState<'nueva' | NodoArea | null>(null);
  const [nombreArea, setNombreArea] = useState('');
  const [descripcionArea, setDescripcionArea] = useState('');
  const [errorArea, setErrorArea] = useState('');
  const [guardandoArea, setGuardandoArea] = useState(false);
  const [cambiandoArea, setCambiandoArea] = useState(false);
  const [confirmar, dialogoConfirmacion] = useConfirmacion();
  const [prioridades, setPrioridades] = useState<{ idPrioridad: number; nombre: string; activo: boolean }[]>([]);
  const [tecnicos, setTecnicos] = useState<{ id: number; usuario: string; nombre?: string | null }[]>([]);
  const [guardandoRegla, setGuardandoRegla] = useState<number | null>(null);

  /* Vista compacta: subcategorías plegadas y búsqueda. */
  const [desplegadas, setDesplegadas] = useState<Set<number>>(new Set());
  const [buscar, setBuscar] = useState('');
  const alternar = (id: number) =>
    setDesplegadas((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  /* Urgencia y técnico de autoasignación de una categoría. */
  async function cambiarRegla(c: NodoCategoria, campo: 'idPrioridad' | 'idTecnico', valor: string) {
    const token = localStorage.getItem('access_token');
    if (!token) return;
    setGuardandoRegla(c.idCategoria);
    setError('');
    setMensaje('');
    try {
      const r = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/categorias/${c.idCategoria}/reglas`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ [campo]: valor ? Number(valor) : null }),
      });
      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        setError(Array.isArray(d.message) ? d.message.join(' ') : d.message || 'No fue posible guardar el cambio.');
        return;
      }
      setMensaje(campo === 'idPrioridad' ? `Urgencia de "${c.nombre}" actualizada.` : `Responsable de "${c.nombre}" actualizado.`);
      await cargarArbol(token);
    } finally {
      setGuardandoRegla(null);
    }
  }

  const cargarArbol = useCallback(
    async (token: string) => {
      const respuesta = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/categorias/arbol?todas=true`,
        { headers: { Authorization: `Bearer ${token}` } },
      );

      if (respuesta.status === 401) {
        localStorage.removeItem('access_token');
        router.replace('/');
        return;
      }

      if (!respuesta.ok) {
        throw new Error('No fue posible cargar las categorías.');
      }

      const data: NodoArea[] = await respuesta.json();
      setArbol(data);
      setIdArea((actual) => actual ?? data[0]?.idArea ?? null);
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
        const respuestaPerfil = await fetch(
          `${process.env.NEXT_PUBLIC_API_URL}/auth/perfil`,
          { headers: { Authorization: `Bearer ${token}` } },
        );

        if (!respuestaPerfil.ok) {
          localStorage.removeItem('access_token');
          router.replace('/');
          return;
        }

        const data = await respuestaPerfil.json();
        const p: Perfil =
          data.usuario && typeof data.usuario === 'object'
            ? data.usuario
            : data;

        if (Number(p.idRol) !== 7 && p.rol?.trim() !== 'Administrador') {
          router.replace('/dashboard');
          return;
        }

        setPerfil(p);
        await cargarArbol(token);

        const cab = { headers: { Authorization: `Bearer ${token}` } };
        const [rp, rt] = await Promise.all([
          fetch(`${process.env.NEXT_PUBLIC_API_URL}/prioridades`, cab),
          fetch(`${process.env.NEXT_PUBLIC_API_URL}/usuarios/tecnicos`, cab),
        ]);
        if (rp.ok) setPrioridades(await rp.json());
        if (rt.ok) setTecnicos(await rt.json());
      } catch {
        setError('No fue posible conectar con el servidor.');
      } finally {
        setCargando(false);
      }
    }

    cargar();
  }, [router, cargarArbol]);

  const area = arbol.find((a) => a.idArea === idArea) ?? null;

  async function crear(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMensaje('');
    setError('');

    const token = localStorage.getItem('access_token');
    if (!token || !area) return;

    if (!nombre.trim()) {
      setError('Ingrese el nombre.');
      return;
    }

    setGuardando(true);

    try {
      const respuesta = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/categorias`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            nombre: nombre.trim(),
            descripcion: descripcion.trim() || undefined,
            idArea: area.idArea,
            idCategoriaPadre: idPadre ? Number(idPadre) : undefined,
          }),
        },
      );

      if (!respuesta.ok) {
        const data = await respuesta.json().catch(() => null);
        setError(
          Array.isArray(data?.message)
            ? data.message.join(', ')
            : data?.message ?? 'No fue posible crear la categoría.',
        );
        return;
      }

      setMensaje(
        idPadre
          ? `Se agregó "${nombre.trim()}" como subcategoría.`
          : `Se agregó la categoría "${nombre.trim()}" a ${area.nombre}.`,
      );
      setNombre('');
      setDescripcion('');
      await cargarArbol(token);
    } catch {
      setError('No fue posible conectar con el servidor.');
    } finally {
      setGuardando(false);
    }
  }

  function abrirDialogoArea(destino: 'nueva' | NodoArea) {
    setDialogoArea(destino);
    setNombreArea(destino === 'nueva' ? '' : destino.nombre);
    setDescripcionArea(destino === 'nueva' ? '' : destino.descripcion ?? '');
    setErrorArea('');
  }

  async function guardarArea() {
    const token = localStorage.getItem('access_token');
    if (!token || !dialogoArea) return;

    if (!nombreArea.trim()) {
      setErrorArea('Ingrese el nombre del área.');
      return;
    }

    const nueva = dialogoArea === 'nueva';
    setGuardandoArea(true);
    setErrorArea('');

    try {
      const respuesta = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/categorias/areas${nueva ? '' : `/${(dialogoArea as NodoArea).idArea}`}`,
        {
          method: nueva ? 'POST' : 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            nombre: nombreArea.trim(),
            descripcion: descripcionArea.trim(),
          }),
        },
      );

      const data = await respuesta.json().catch(() => null);

      if (!respuesta.ok) {
        setErrorArea(
          Array.isArray(data?.message)
            ? data.message.join(', ')
            : data?.message ?? 'No fue posible guardar el área.',
        );
        return;
      }

      setDialogoArea(null);
      setMensaje(
        nueva
          ? `Se creó el área "${nombreArea.trim()}". Agregue sus categorías para que aparezca en el formulario de tickets.`
          : `Se actualizó el área "${nombreArea.trim()}".`,
      );
      setError('');
      if (nueva && data?.idArea) setIdArea(data.idArea);
      await cargarArbol(token);
    } catch {
      setErrorArea('No fue posible conectar con el servidor.');
    } finally {
      setGuardandoArea(false);
    }
  }

  async function cambiarEstadoArea(a: NodoArea) {
    if (a.activo) {
      const aceptado = await confirmar({
        titulo: `¿Desactivar ${a.nombre}?`,
        mensaje:
          'Ya no aparecerá al crear tickets ni soluciones. Los tickets existentes de esta área se conservan y se pueden seguir atendiendo.',
        textoConfirmar: 'Desactivar',
        peligro: true,
      });
      if (!aceptado) return;
    }

    const token = localStorage.getItem('access_token');
    if (!token) return;

    setCambiandoArea(true);
    setMensaje('');
    setError('');

    try {
      const respuesta = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/categorias/areas/${a.idArea}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ activo: !a.activo }),
      });

      if (!respuesta.ok) {
        const data = await respuesta.json().catch(() => null);
        setError(data?.message ?? 'No fue posible actualizar el área.');
        return;
      }

      setMensaje(a.activo ? `El área ${a.nombre} se desactivó.` : `El área ${a.nombre} se activó.`);
      await cargarArbol(token);
    } catch {
      setError('No fue posible conectar con el servidor.');
    } finally {
      setCambiandoArea(false);
    }
  }

  async function cambiarEstado(categoria: NodoCategoria) {
    const token = localStorage.getItem('access_token');
    if (!token) return;

    setCambiando(categoria.idCategoria);
    setMensaje('');
    setError('');

    try {
      const respuesta = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/categorias/${categoria.idCategoria}/estado`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ activo: !categoria.activo }),
        },
      );

      if (!respuesta.ok) {
        const data = await respuesta.json().catch(() => null);
        setError(data?.message ?? 'No fue posible actualizar la categoría.');
        return;
      }

      await cargarArbol(token);
    } catch {
      setError('No fue posible conectar con el servidor.');
    } finally {
      setCambiando(null);
    }
  }

  if (cargando) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f4f6f9]">
        <p className="text-[#64748b]">Cargando...</p>
      </main>
    );
  }

  if (!perfil) return null;

  const totalCategorias = (a: NodoArea) =>
    a.categorias.reduce((s, c) => s + 1 + c.subcategorias.length, 0);

  return (
    <AppShell perfil={perfil}>
      {dialogoConfirmacion}

      {dialogoArea && (
        <Dialogo
          titulo={dialogoArea === 'nueva' ? 'Nueva área' : `Editar ${dialogoArea.nombre}`}
          onCerrar={() => !guardandoArea && setDialogoArea(null)}
          pie={
            <>
              <button
                type="button"
                onClick={() => setDialogoArea(null)}
                disabled={guardandoArea}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={guardarArea}
                disabled={guardandoArea}
                className="rounded-lg bg-[#1d4ed8] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-900 disabled:opacity-60"
              >
                {guardandoArea ? 'Guardando…' : dialogoArea === 'nueva' ? 'Crear área' : 'Guardar cambios'}
              </button>
            </>
          }
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              guardarArea();
            }}
            className="space-y-3"
          >
            {dialogoArea === 'nueva' && (
              <p className="text-sm text-slate-600">
                Después de crearla, agregue sus categorías. El área aparece en el formulario de tickets cuando tiene al menos una categoría activa.
              </p>
            )}
            <div>
              <label htmlFor="nombreArea" className="mb-1 block text-sm font-semibold text-slate-700">Nombre</label>
              <input
                id="nombreArea"
                autoFocus
                value={nombreArea}
                onChange={(e) => setNombreArea(e.target.value)}
                maxLength={100}
                placeholder="Ej. Recursos Humanos"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none focus:border-[#1d4ed8] focus:ring-2 focus:ring-blue-100"
              />
            </div>
            <div>
              <label htmlFor="descripcionArea" className="mb-1 block text-sm font-semibold text-slate-700">Descripción (opcional)</label>
              <textarea
                id="descripcionArea"
                rows={2}
                value={descripcionArea}
                onChange={(e) => setDescripcionArea(e.target.value)}
                maxLength={255}
                placeholder="¿Qué tipo de solicitudes atiende?"
                className="w-full resize-none rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-[#1d4ed8] focus:ring-2 focus:ring-blue-100"
              />
            </div>
            {errorArea && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{errorArea}</p>}
            <button type="submit" className="hidden" />
          </form>
        </Dialogo>
      )}

      <section className="mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-8 lg:px-8">
        <div className="mb-8">
          <p className="mb-1 text-sm font-semibold text-[#dc2626]">
            Administración
          </p>
          <h1 className="text-2xl font-bold text-[#1d4ed8] sm:text-3xl">
            Áreas y categorías
          </h1>
          <p className="mt-2 text-[#64748b]">
            Cada área tiene sus categorías. Una categoría puede tener
            subcategorías (por ejemplo, Créditos › Apertura de código nuevo);
            en ese caso el solicitante debe elegir la subcategoría.
          </p>
        </div>

        {(mensaje || error) && (
          <div
            className={`mb-6 rounded-lg px-4 py-3 text-sm font-medium ${
              error
                ? 'border border-red-100 bg-red-50 text-red-700'
                : 'border border-green-200 bg-green-50 text-green-800'
            }`}
          >
            {error || mensaje}
          </div>
        )}

        {/* Pestañas de áreas */}
        <div className="mb-6 flex flex-wrap gap-2">
          {arbol.map((a) => (
            <button
              key={a.idArea}
              type="button"
              onClick={() => {
                setIdArea(a.idArea);
                setIdPadre('');
              }}
              className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                a.idArea === idArea
                  ? 'bg-[#1d4ed8] text-white shadow'
                  : 'border border-slate-200 bg-white text-slate-700 hover:border-[#1d4ed8]'
              } ${a.activo === false ? 'opacity-60' : ''}`}
              title={a.activo === false ? 'Área inactiva' : undefined}
            >
              {a.nombre}
              {a.activo === false && <span className="ml-1.5 text-[10px] uppercase">(inactiva)</span>}
              <span
                className={`ml-2 text-xs ${
                  a.idArea === idArea ? 'text-blue-100' : 'text-slate-400'
                }`}
              >
                {totalCategorias(a)}
              </span>
            </button>
          ))}

          <button
            type="button"
            onClick={() => abrirDialogoArea('nueva')}
            className="rounded-full border border-dashed border-[#1d4ed8] px-4 py-2 text-sm font-semibold text-[#1d4ed8] transition hover:bg-blue-50"
          >
            + Nueva área
          </button>
        </div>

        {area && (
          <div className="grid gap-6 lg:grid-cols-3">
            {/* Árbol */}
            <div className="rounded-xl border border-slate-200 bg-white shadow-sm lg:col-span-2">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 px-6 py-4">
                <div className="min-w-0">
                  <h2 className="text-lg font-bold text-[#1d4ed8]">
                    {area.nombre}
                    {area.activo === false && (
                      <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 align-middle text-xs font-semibold text-slate-500">Inactiva</span>
                    )}
                  </h2>
                  {area.descripcion && (
                    <p className="text-sm text-[#64748b]">{area.descripcion}</p>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => abrirDialogoArea(area)}
                    className="text-xs font-semibold text-[#1d4ed8] hover:underline"
                  >
                    Editar área
                  </button>
                  <Interruptor
                    activo={area.activo !== false}
                    ocupado={cambiandoArea}
                    onClick={() => cambiarEstadoArea(area)}
                    etiqueta={`Activar o desactivar el área ${area.nombre}`}
                  />
                </div>
              </div>

              {area.categorias.length === 0 ? (
                <p className="px-6 py-10 text-center text-sm text-[#64748b]">
                  Esta área aún no tiene categorías.
                </p>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-4 py-3">
                    <input
                      type="search"
                      value={buscar}
                      onChange={(e) => setBuscar(e.target.value)}
                      placeholder={`Buscar en ${area.categorias.length} categorías…`}
                      className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm outline-none focus:border-[#1d4ed8]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDesplegadas((prev) =>
                          prev.size ? new Set() : new Set(area.categorias.filter((c) => c.subcategorias.length).map((c) => c.idCategoria)),
                        )
                      }
                      className="text-xs font-semibold text-[#1d4ed8] hover:underline"
                    >
                      {desplegadas.size ? 'Plegar todo' : 'Ver subcategorías'}
                    </button>
                  </div>

                  <div className="hidden grid-cols-[minmax(0,1fr)_9.5rem_11rem_7.5rem] gap-3 border-b border-slate-100 bg-slate-50 px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500 lg:grid">
                    <span>Categoría</span>
                    <span>Urgencia</span>
                    <span>Autoasignar a</span>
                    <span className="text-right">Activa</span>
                  </div>

                  <ul className="divide-y divide-slate-100">
                    {area.categorias
                      .filter((c) => {
                        const t = buscar.trim().toLowerCase();
                        return (
                          !t ||
                          c.nombre.toLowerCase().includes(t) ||
                          c.subcategorias.some((sc) => sc.nombre.toLowerCase().includes(t))
                        );
                      })
                      .map((c) => {
                        const abierta = desplegadas.has(c.idCategoria) || (!!buscar.trim() && c.subcategorias.length > 0);
                        return (
                          <li key={c.idCategoria} className="px-4 py-2.5">
                            <div className="grid items-center gap-2 lg:grid-cols-[minmax(0,1fr)_9.5rem_11rem_7.5rem] lg:gap-3">
                              <div className="flex min-w-0 items-center gap-2">
                                {c.subcategorias.length > 0 ? (
                                  <button
                                    type="button"
                                    onClick={() => alternar(c.idCategoria)}
                                    aria-label={abierta ? 'Ocultar subcategorías' : 'Ver subcategorías'}
                                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-slate-500 hover:bg-slate-100"
                                  >
                                    <span className={`inline-block text-xs transition ${abierta ? 'rotate-90' : ''}`}>▶</span>
                                  </button>
                                ) : (
                                  <span className="w-6 shrink-0" />
                                )}
                                <div className="min-w-0">
                                  <p
                                    className={`truncate text-sm font-semibold ${
                                      c.activo ? 'text-slate-900' : 'text-slate-400 line-through'
                                    }`}
                                    title={c.descripcion ?? c.nombre}
                                  >
                                    {c.nombre}
                                    {c.subcategorias.length > 0 && (
                                      <span className="ml-1.5 text-xs font-normal text-slate-400">({c.subcategorias.length})</span>
                                    )}
                                  </p>
                                </div>
                              </div>

                              <select
                                aria-label={`Urgencia de ${c.nombre}`}
                                title="Urgencia"
                                value={c.idPrioridad ?? ''}
                                disabled={guardandoRegla === c.idCategoria}
                                onChange={(e) => cambiarRegla(c, 'idPrioridad', e.target.value)}
                                className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm text-slate-900"
                              >
                                <option value="">Media (defecto)</option>
                                {prioridades.filter((p) => p.activo || p.idPrioridad === c.idPrioridad).map((p) => (
                                  <option key={p.idPrioridad} value={p.idPrioridad}>{p.nombre}</option>
                                ))}
                              </select>

                              <select
                                aria-label={`Autoasignar ${c.nombre} a`}
                                title="Autoasignar a"
                                value={c.idTecnico ?? ''}
                                disabled={guardandoRegla === c.idCategoria}
                                onChange={(e) => cambiarRegla(c, 'idTecnico', e.target.value)}
                                className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm text-slate-900"
                              >
                                <option value="">Nadie</option>
                                {tecnicos.map((t) => (
                                  <option key={t.id} value={t.id}>{t.nombre?.trim() || t.usuario}</option>
                                ))}
                              </select>

                              <div className="flex items-center justify-end gap-3">
                                <button
                                  type="button"
                                  onClick={() => setIdPadre(String(c.idCategoria))}
                                  title="Agregar subcategoría"
                                  className="text-xs font-semibold text-[#1d4ed8] hover:underline"
                                >
                                  + Sub
                                </button>
                                <Interruptor
                                  activo={!!c.activo}
                                  ocupado={cambiando === c.idCategoria}
                                  onClick={() => cambiarEstado(c)}
                                  etiqueta={`Activar o desactivar ${c.nombre}`}
                                />
                              </div>
                            </div>

                            {abierta && c.subcategorias.length > 0 && (
                              <ul className="ml-8 mt-2 grid gap-x-6 gap-y-1.5 border-l-2 border-slate-100 pl-3 sm:grid-cols-2">
                                {c.subcategorias.map((sc) => (
                                  <li key={sc.idCategoria} className="flex items-center gap-3 text-sm">
                                    <span
                                      className={`min-w-0 flex-1 truncate ${
                                        sc.activo ? 'text-slate-700' : 'text-slate-400 line-through'
                                      }`}
                                    >
                                      {sc.nombre}
                                    </span>
                                    <Interruptor
                                      activo={!!sc.activo}
                                      ocupado={cambiando === sc.idCategoria}
                                      onClick={() => cambiarEstado(sc)}
                                      etiqueta={`Activar o desactivar ${sc.nombre}`}
                                    />
                                  </li>
                                ))}
                              </ul>
                            )}
                          </li>
                        );
                      })}
                  </ul>
                </>
              )}
            </div>

            {/* Formulario */}
            <form
              onSubmit={crear}
              className="h-fit rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6 lg:sticky lg:top-4"
            >
              <div className="mb-4 h-1 w-10 rounded-full bg-[#dc2626]" />
              <h2 className="text-lg font-bold text-[#1d4ed8]">
                Agregar a {area.nombre}
              </h2>

              <label
                htmlFor="padre"
                className="mb-2 mt-5 block text-sm font-semibold text-slate-700"
              >
                Ubicación
              </label>
              <select
                id="padre"
                value={idPadre}
                onChange={(e) => setIdPadre(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none focus:border-[#1d4ed8] focus:ring-2 focus:ring-blue-100"
              >
                <option value="">Nueva categoría principal</option>
                {area.categorias.map((c) => (
                  <option key={c.idCategoria} value={c.idCategoria}>
                    Subcategoría de: {c.nombre}
                  </option>
                ))}
              </select>

              <label
                htmlFor="nombre"
                className="mb-2 mt-4 block text-sm font-semibold text-slate-700"
              >
                Nombre
              </label>
              <input
                id="nombre"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                maxLength={100}
                placeholder="Ej. Mobiliario"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none focus:border-[#1d4ed8] focus:ring-2 focus:ring-blue-100"
              />

              <label
                htmlFor="descripcion"
                className="mb-2 mt-4 block text-sm font-semibold text-slate-700"
              >
                Descripción (opcional)
              </label>
              <textarea
                id="descripcion"
                rows={3}
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                maxLength={255}
                className="w-full resize-none rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-[#1d4ed8] focus:ring-2 focus:ring-blue-100"
              />

              <button
                type="submit"
                disabled={guardando}
                className="mt-5 w-full rounded-lg bg-[#1d4ed8] px-4 py-3 font-semibold text-white transition hover:bg-blue-900 disabled:bg-slate-400"
              >
                {guardando ? 'Guardando...' : 'Agregar'}
              </button>
            </form>
          </div>
        )}
      </section>
    </AppShell>
  );
}
