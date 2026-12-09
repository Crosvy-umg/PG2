'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import AppShell from '../../components/AppShell';
import { Dialogo, useConfirmacion } from '@/components/DialogoConfirmacion';
import { cargarEstados, EstadoCatalogo, estiloEstado } from '@/lib/estados';

interface Perfil {
  sub: number;
  usuario: string;
  idRol: number;
  rol: string;
}

const API = process.env.NEXT_PUBLIC_API_URL;

const COLORES = ['#2563eb', '#7c3aed', '#0891b2', '#059669', '#d97706', '#ea580c', '#db2777', '#64748b'];

const DESCRIPCIONES: Record<number, string> = {
  1: 'Ticket recién registrado, aún sin atención.',
  2: 'Se está analizando la solicitud.',
  3: 'Un técnico está trabajando en el ticket.',
  4: 'Detenido por algún motivo interno.',
  5: 'El técnico registró la solución; el solicitante la confirma (se cierra solo en 2 días).',
  6: 'Ticket finalizado.',
};

type Edicion = { idEstado: number | null; nombre: string; pausaSla: boolean; color: string; sistema: boolean };

function encabezados() {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${localStorage.getItem('access_token')}`,
  };
}

async function mensajeError(r: Response, alterno: string) {
  try {
    const d = await r.json();
    return Array.isArray(d.message) ? d.message.join(' ') : d.message || alterno;
  } catch {
    return alterno;
  }
}

export default function EstadosPage() {
  const router = useRouter();
  const [confirmar, dialogoConfirmacion] = useConfirmacion();

  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [estados, setEstados] = useState<EstadoCatalogo[]>([]);
  const [cargando, setCargando] = useState(true);
  const [mensaje, setMensaje] = useState('');
  const [exito, setExito] = useState('');

  const [edicion, setEdicion] = useState<Edicion | null>(null);
  const [errorEdicion, setErrorEdicion] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [rechazo, setRechazo] = useState('');

  const recargar = useCallback(async () => {
    setEstados(await cargarEstados(true));
  }, []);

  useEffect(() => {
    (async () => {
      const token = localStorage.getItem('access_token');
      if (!token) return router.replace('/');

      try {
        const rp = await fetch(`${API}/auth/perfil`, { headers: { Authorization: `Bearer ${token}` } });
        if (!rp.ok) {
          localStorage.removeItem('access_token');
          return router.replace('/');
        }
        const d = await rp.json();
        const p: Perfil = d.usuario && typeof d.usuario === 'object' ? d.usuario : d;
        if (Number(p.idRol) !== 7 && p.rol?.trim() !== 'Administrador') return router.replace('/dashboard');
        setPerfil(p);
        await recargar();
      } catch {
        setMensaje('No fue posible cargar los estados.');
      } finally {
        setCargando(false);
      }
    })();
  }, [router, recargar]);

  function nuevo() {
    setErrorEdicion('');
    setEdicion({ idEstado: null, nombre: '', pausaSla: true, color: '#7c3aed', sistema: false });
  }

  function editar(e: EstadoCatalogo) {
    setErrorEdicion('');
    setEdicion({ idEstado: e.idEstado, nombre: e.nombre, pausaSla: e.pausaSla, color: e.color ?? '#64748b', sistema: e.sistema });
  }

  async function guardar(ev?: FormEvent) {
    ev?.preventDefault();
    if (!edicion) return;
    if (!edicion.nombre.trim()) return setErrorEdicion('Escriba el nombre del estado.');

    setGuardando(true);
    setErrorEdicion('');
    try {
      const cuerpo = edicion.sistema
        ? { color: edicion.color }
        : { nombre: edicion.nombre.trim(), pausaSla: edicion.pausaSla, color: edicion.color };
      const r = await fetch(edicion.idEstado ? `${API}/estados/${edicion.idEstado}` : `${API}/estados`, {
        method: edicion.idEstado ? 'PATCH' : 'POST',
        headers: encabezados(),
        body: JSON.stringify(cuerpo),
      });
      if (!r.ok) return setErrorEdicion(await mensajeError(r, 'No fue posible guardar el estado.'));
      setExito(edicion.idEstado ? 'Estado actualizado.' : `Se creó el estado "${edicion.nombre.trim()}".`);
      setEdicion(null);
      await recargar();
    } catch {
      setErrorEdicion('No fue posible guardar el estado.');
    } finally {
      setGuardando(false);
    }
  }

  async function alternarActivo(e: EstadoCatalogo) {
    setMensaje('');
    setExito('');
    const r = await fetch(`${API}/estados/${e.idEstado}`, {
      method: 'PATCH',
      headers: encabezados(),
      body: JSON.stringify({ activo: !e.activo }),
    });
    if (!r.ok) return setMensaje(await mensajeError(r, 'No fue posible cambiar el estado.'));
    setExito(e.activo ? `"${e.nombre}" quedó inactivo: ya no se puede elegir.` : `"${e.nombre}" quedó activo.`);
    await recargar();
  }

  async function eliminar(e: EstadoCatalogo) {
    setMensaje('');
    setExito('');
    if (
      !(await confirmar({
        titulo: 'Eliminar estado',
        mensaje: `¿Eliminar el estado "${e.nombre}"? No se puede deshacer.`,
        textoConfirmar: 'Eliminar',
        peligro: true,
      }))
    )
      return;

    const r = await fetch(`${API}/estados/${e.idEstado}`, { method: 'DELETE', headers: encabezados() });
    if (!r.ok) return setRechazo(await mensajeError(r, 'No fue posible eliminar el estado.'));
    setExito(`Se eliminó el estado "${e.nombre}".`);
    await recargar();
  }

  if (cargando || !perfil) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f4f6f9]">
        <p className="text-sm font-medium text-slate-500">Cargando estados…</p>
      </main>
    );
  }

  return (
    <AppShell perfil={perfil}>
      {dialogoConfirmacion}

      {rechazo && (
        <Dialogo
          titulo="No se puede eliminar"
          onCerrar={() => setRechazo('')}
          pie={
            <button
              type="button"
              onClick={() => setRechazo('')}
              className="rounded-lg bg-[#1d4ed8] px-4 py-2 text-sm font-semibold text-white"
            >
              Entendido
            </button>
          }
        >
          <p className="text-sm text-slate-700">{rechazo}</p>
        </Dialogo>
      )}

      {edicion && (
        <Dialogo
          titulo={edicion.idEstado ? 'Modificar estado' : 'Nuevo estado'}
          onCerrar={() => !guardando && setEdicion(null)}
          pie={
            <>
              <button
                type="button"
                onClick={() => setEdicion(null)}
                disabled={guardando}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => guardar()}
                disabled={guardando}
                className="rounded-lg bg-[#1d4ed8] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
              >
                {guardando ? 'Guardando…' : 'Guardar'}
              </button>
            </>
          }
        >
          <form onSubmit={guardar} className="space-y-4">
            {edicion.sistema && (
              <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
                Es un estado base de la plataforma: solo se puede cambiar su color.
              </p>
            )}
            <div>
              <label htmlFor="nombreEstado" className="mb-1 block text-sm font-semibold text-slate-700">
                Nombre
              </label>
              <input
                id="nombreEstado"
                autoFocus
                autoComplete="off"
                maxLength={50}
                disabled={edicion.sistema}
                value={edicion.nombre}
                onChange={(e) => setEdicion({ ...edicion, nombre: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none focus:border-[#1d4ed8] focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100 disabled:text-slate-500"
              />
            </div>

            {!edicion.sistema && (
              <label className="flex items-start gap-3 rounded-lg border border-slate-200 p-3">
                <input
                  type="checkbox"
                  checked={edicion.pausaSla}
                  onChange={(e) => setEdicion({ ...edicion, pausaSla: e.target.checked })}
                  className="mt-1 h-4 w-4"
                />
                <span className="text-sm text-slate-700">
                  <span className="font-semibold">Estado de espera</span>
                  <span className="block text-slate-500">
                    Mientras el ticket esté aquí no corre el tiempo de atención (3 horas hábiles) y no
                    cuenta como atrasado en el dashboard.
                  </span>
                </span>
              </label>
            )}

            <div>
              <p className="mb-1 text-sm font-semibold text-slate-700">Color</p>
              <div className="flex flex-wrap gap-2">
                {COLORES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Color ${c}`}
                    aria-pressed={edicion.color === c}
                    onClick={() => setEdicion({ ...edicion, color: c })}
                    className={`h-8 w-8 rounded-full border-2 ${edicion.color === c ? 'border-slate-900' : 'border-white shadow'}`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            {errorEdicion && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{errorEdicion}</p>}
            <button type="submit" className="hidden" />
          </form>
        </Dialogo>
      )}

      <section className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-[#dc2626]">Administración</p>
            <h1 className="mt-1 text-3xl font-bold text-[#1d4ed8]">Estados</h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-600">
              Los estados de espera detienen el tiempo de atención. Los estados base no se pueden renombrar
              ni eliminar; un estado solo se elimina si ningún ticket lo usa.
            </p>
          </div>
          <button
            type="button"
            onClick={nuevo}
            className="rounded-lg bg-[#1d4ed8] px-4 py-2.5 text-sm font-semibold text-white"
          >
            Nuevo estado
          </button>
        </div>

        {mensaje && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{mensaje}</div>}
        {exito && <div className="mb-4 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">{exito}</div>}

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <ul className="divide-y divide-slate-100">
            {estados.map((e) => (
              <li key={e.idEstado} className="flex flex-wrap items-center gap-3 px-4 py-4 sm:px-6">
                <span
                  className="rounded-full border px-3 py-1 text-xs font-semibold"
                  style={estiloEstado(e.color)}
                >
                  {e.nombre}
                </span>
                <div className="min-w-0 flex-1 text-sm text-slate-600">
                  {DESCRIPCIONES[e.idEstado] ?? (e.pausaSla ? 'Estado de espera: no corre el tiempo de atención.' : 'Estado abierto adicional.')}
                  <span className="ml-2 text-xs text-slate-400">
                    {e.tickets ?? 0} ticket(s)
                    {e.sistema ? ' · base' : ''}
                    {e.pausaSla ? ' · espera' : ''}
                    {!e.activo ? ' · inactivo' : ''}
                  </span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => editar(e)}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Modificar
                  </button>
                  {!e.sistema && (
                    <>
                      <button
                        type="button"
                        onClick={() => alternarActivo(e)}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                      >
                        {e.activo ? 'Desactivar' : 'Activar'}
                      </button>
                      <button
                        type="button"
                        onClick={() => eliminar(e)}
                        className="rounded-lg border border-red-200 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50"
                      >
                        Eliminar
                      </button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </AppShell>
  );
}
