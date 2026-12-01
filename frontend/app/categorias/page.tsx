'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';

import { useRouter } from 'next/navigation';

import AppShell from '../../components/AppShell';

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
        activo ? 'bg-[#1F4697]' : 'bg-slate-300'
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
      <main className="flex min-h-screen items-center justify-center bg-[#F5F6F8]">
        <p className="text-[#61605E]">Cargando...</p>
      </main>
    );
  }

  if (!perfil) return null;

  const totalCategorias = (a: NodoArea) =>
    a.categorias.reduce((s, c) => s + 1 + c.subcategorias.length, 0);

  return (
    <AppShell perfil={perfil}>
      <section className="mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-8 lg:px-8">
        <div className="mb-8">
          <p className="mb-1 text-sm font-semibold text-[#EC2328]">
            Administración
          </p>
          <h1 className="text-2xl font-bold text-[#1F4697] sm:text-3xl">
            Áreas y categorías
          </h1>
          <p className="mt-2 text-[#61605E]">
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
                  ? 'bg-[#1F4697] text-white shadow'
                  : 'border border-slate-200 bg-white text-slate-700 hover:border-[#1F4697]'
              }`}
            >
              {a.nombre}
              <span
                className={`ml-2 text-xs ${
                  a.idArea === idArea ? 'text-blue-100' : 'text-slate-400'
                }`}
              >
                {totalCategorias(a)}
              </span>
            </button>
          ))}
        </div>

        {area && (
          <div className="grid gap-6 lg:grid-cols-3">
            {/* Árbol */}
            <div className="rounded-xl border border-slate-200 bg-white shadow-sm lg:col-span-2">
              <div className="border-b border-slate-200 px-6 py-4">
                <h2 className="text-lg font-bold text-[#1F4697]">
                  {area.nombre}
                </h2>
                {area.descripcion && (
                  <p className="text-sm text-[#61605E]">{area.descripcion}</p>
                )}
              </div>

              {area.categorias.length === 0 ? (
                <p className="px-6 py-10 text-center text-sm text-[#61605E]">
                  Esta área aún no tiene categorías.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {area.categorias.map((c) => (
                    <li key={c.idCategoria} className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="min-w-0 flex-1">
                          <p
                            className={`font-semibold ${
                              c.activo ? 'text-slate-900' : 'text-slate-400 line-through'
                            }`}
                          >
                            {c.nombre}
                          </p>
                          {c.descripcion && (
                            <p className="truncate text-xs text-[#61605E]">
                              {c.descripcion}
                            </p>
                          )}
                        </div>

                        {c.subcategorias.length > 0 && (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                            {c.subcategorias.length} subcategorías
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => setIdPadre(String(c.idCategoria))}
                          className="text-xs font-semibold text-[#1F4697] hover:underline"
                        >
                          + Subcategoría
                        </button>

                        <Interruptor
                          activo={!!c.activo}
                          ocupado={cambiando === c.idCategoria}
                          onClick={() => cambiarEstado(c)}
                          etiqueta={`Activar o desactivar ${c.nombre}`}
                        />
                      </div>

                      {c.subcategorias.length > 0 && (
                        <ul className="mt-3 space-y-2 border-l-2 border-slate-100 pl-4">
                          {c.subcategorias.map((s) => (
                            <li
                              key={s.idCategoria}
                              className="flex items-center gap-3 text-sm"
                            >
                              <span
                                className={`flex-1 ${
                                  s.activo
                                    ? 'text-slate-700'
                                    : 'text-slate-400 line-through'
                                }`}
                              >
                                {s.nombre}
                              </span>
                              <Interruptor
                                activo={!!s.activo}
                                ocupado={cambiando === s.idCategoria}
                                onClick={() => cambiarEstado(s)}
                                etiqueta={`Activar o desactivar ${s.nombre}`}
                              />
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Formulario */}
            <form
              onSubmit={crear}
              className="h-fit rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
            >
              <div className="mb-4 h-1 w-10 rounded-full bg-[#EC2328]" />
              <h2 className="text-lg font-bold text-[#1F4697]">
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
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none focus:border-[#1F4697] focus:ring-2 focus:ring-blue-100"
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
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none focus:border-[#1F4697] focus:ring-2 focus:ring-blue-100"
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
                className="w-full resize-none rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-[#1F4697] focus:ring-2 focus:ring-blue-100"
              />

              <button
                type="submit"
                disabled={guardando}
                className="mt-5 w-full rounded-lg bg-[#1F4697] px-4 py-3 font-semibold text-white transition hover:bg-blue-900 disabled:bg-slate-400"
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
