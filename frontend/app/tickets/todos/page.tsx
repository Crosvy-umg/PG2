'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';

import { useRouter } from 'next/navigation';

import AppShell from '../../../components/AppShell';

import { rutaCategoria } from '../../../lib/categoria';
import { nombreVisible } from '../../../lib/nombreVisible';

import { claseFilaUrgente, clasePrioridad, esUrgente, esVencido } from '../../../lib/urgencia';
const POR_PAGINA = 10;

/* Vistas que llegan desde Analítica (?vista=...&desde=...&hasta=...). */
const VISTAS: Record<string, string> = {
  vencidos: 'Más de 3 horas',
  sinResolver: 'Sin resolver',
  abiertos: 'Abiertos',
  sinAsignar: 'Sin asignar',
  atendidos: 'Atendidos (resueltos o cerrados)',
};
const abierto = (idEstado: number) => idEstado !== 5 && idEstado !== 6;

interface Perfil {
  sub: number;
  usuario: string;
  idRol: number;
  rol: string;
}

interface Usuario {
  id: number;
  usuario: string;
}

interface Categoria {
  idCategoria: number;
  nombre: string;
}

interface Prioridad {
  idPrioridad: number;
  nombre: string;
  nivel: number;
}

interface Estado {
  idEstado: number;
  nombre: string;
}

interface Ticket {
  idTicket: number;
  codigo: string;
  titulo: string;
  descripcion: string;
  impacto: string;
  urgencia: string;

  fechaCreacion: string;
  fechaActualizacion: string;
  fechaCierre: string | null;

  idSolicitante: number;
  solicitante?: Usuario | null;
  correoSolicitante?: string | null;

  idTecnico: number | null;
  tecnico?: Usuario | null;

  idCategoria: number;
  categoria?: Categoria;

  idPrioridad: number | null;
  prioridad?: Prioridad | null;

  idEstado: number;
  estado?: Estado;
  fechaEscalado?: string | null;
  inicioPausa?: string | null;
}

export default function TodosTicketsPage() {
  const router = useRouter();

  const [perfil, setPerfil] =
    useState<Perfil | null>(null);

  const [tickets, setTickets] =
    useState<Ticket[]>([]);

  const [cargando, setCargando] =
    useState(true);

  const [mensaje, setMensaje] =
    useState('');

  const [busqueda, setBusqueda] =
    useState('');

  const [filtroEstado, setFiltroEstado] =
    useState('');

  const [
    filtroTecnico,
    setFiltroTecnico,
  ] = useState('');

  const [
    filtroPrioridad,
    setFiltroPrioridad,
  ] = useState('');

  const [pagina, setPagina] = useState(1);

  const [vista, setVista] = useState<{ id: string; desde?: string; hasta?: string } | null>(null);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const id = q.get('vista');
    if (id && VISTAS[id]) {
      setVista({ id, desde: q.get('desde') ?? undefined, hasta: q.get('hasta') ?? undefined });
    }
  }, []);

  function quitarVista() {
    setVista(null);
    router.replace('/tickets/todos');
  }

  const cargarDatos = useCallback(
    async () => {
      const token =
        localStorage.getItem(
          'access_token',
        );

      if (!token) {
        router.replace('/');
        return;
      }

      try {
        const respuestaPerfil =
          await fetch(
            `${process.env.NEXT_PUBLIC_API_URL}/auth/perfil`,
            {
              headers: {
                Authorization:
                  `Bearer ${token}`,
              },
            },
          );

        if (!respuestaPerfil.ok) {
          localStorage.removeItem(
            'access_token',
          );

          router.replace('/');
          return;
        }

        const dataPerfil =
          await respuestaPerfil.json();

        const perfilNormalizado: Perfil =
          dataPerfil.usuario &&
          typeof dataPerfil.usuario ===
            'object'
            ? dataPerfil.usuario
            : dataPerfil;

        const autorizado =
          [2, 6, 7].includes(
            Number(perfilNormalizado.idRol),
          );

        if (!autorizado) {
          router.replace('/dashboard');
          return;
        }

        setPerfil(perfilNormalizado);

        const respuestaTickets =
          await fetch(
            `${process.env.NEXT_PUBLIC_API_URL}/tickets`,
            {
              headers: {
                Authorization:
                  `Bearer ${token}`,
              },
            },
          );

        if (
          respuestaTickets.status === 401
        ) {
          localStorage.removeItem(
            'access_token',
          );

          router.replace('/');
          return;
        }

        if (
          respuestaTickets.status === 403
        ) {
          setMensaje(
            'No tiene permisos para consultar todos los tickets.',
          );

          return;
        }

        if (!respuestaTickets.ok) {
          setMensaje(
            'No fue posible cargar los tickets.',
          );

          return;
        }

        const ticketsData: Ticket[] =
          await respuestaTickets.json();

        setTickets(ticketsData);
      } catch {
        setMensaje(
          'No fue posible conectar con el servidor.',
        );
      } finally {
        setCargando(false);
      }
    },
    [router],
  );

  useEffect(() => {
    cargarDatos();
  }, [cargarDatos]);

  const estados = useMemo(() => {
    const mapa = new Map<
      number,
      Estado
    >();

    tickets.forEach((ticket) => {
      if (ticket.estado) {
        mapa.set(
          ticket.estado.idEstado,
          ticket.estado,
        );
      }
    });

    return Array.from(
      mapa.values(),
    ).sort(
      (a, b) =>
        a.idEstado - b.idEstado,
    );
  }, [tickets]);

  const tecnicos = useMemo(() => {
    const mapa = new Map<
      number,
      Usuario
    >();

    tickets.forEach((ticket) => {
      if (ticket.tecnico) {
        mapa.set(
          ticket.tecnico.id,
          ticket.tecnico,
        );
      }
    });

    return Array.from(
      mapa.values(),
    ).sort((a, b) =>
      a.usuario.localeCompare(
        b.usuario,
      ),
    );
  }, [tickets]);

  const prioridades = useMemo(() => {
    const mapa = new Map<
      number,
      Prioridad
    >();

    tickets.forEach((ticket) => {
      if (ticket.prioridad) {
        mapa.set(
          ticket.prioridad.idPrioridad,
          ticket.prioridad,
        );
      }
    });

    return Array.from(
      mapa.values(),
    ).sort(
      (a, b) =>
        a.nivel - b.nivel,
    );
  }, [tickets]);

  const ticketsFiltrados = useMemo(
    () => {
      return tickets.filter(
        (ticket) => {
          const textoBusqueda =
            busqueda
              .trim()
              .toLowerCase();

          const coincideBusqueda =
            !textoBusqueda ||
            ticket.codigo
              .toLowerCase()
              .includes(
                textoBusqueda,
              ) ||
            ticket.titulo
              .toLowerCase()
              .includes(
                textoBusqueda,
              ) ||
            ticket.solicitante
              ?.usuario
              ?.toLowerCase()
              .includes(
                textoBusqueda,
              ) ||
            ticket.tecnico
              ?.usuario
              ?.toLowerCase()
              .includes(
                textoBusqueda,
              );

          const coincideEstado =
            !filtroEstado ||
            String(
              ticket.idEstado,
            ) === filtroEstado;

          const coincideTecnico =
            !filtroTecnico ||
            String(
              ticket.idTecnico,
            ) === filtroTecnico;

          const coincidePrioridad =
            !filtroPrioridad ||
            String(
              ticket.idPrioridad,
            ) ===
              filtroPrioridad;

          let coincideVista = true;
          if (vista) {
            const id = vista.id;
            if (id === 'vencidos') coincideVista = esVencido(ticket);
            else if (id === 'sinResolver' || id === 'abiertos') coincideVista = abierto(ticket.idEstado);
            else if (id === 'sinAsignar') coincideVista = abierto(ticket.idEstado) && ticket.idTecnico === null;
            else if (id === 'atendidos') coincideVista = !abierto(ticket.idEstado);

            const fecha = new Date(ticket.fechaCreacion);
            const local = `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
            if (vista.desde && local < vista.desde) coincideVista = false;
            if (vista.hasta && local > vista.hasta) coincideVista = false;
          }

          return (
            coincideVista &&
            coincideBusqueda &&
            coincideEstado &&
            coincideTecnico &&
            coincidePrioridad
          );
        },
      );
    },
    [
      tickets,
      vista,
      busqueda,
      filtroEstado,
      filtroTecnico,
      filtroPrioridad,
    ],
  );

  /* Al cambiar un filtro se vuelve a la primera página. */
  useEffect(() => {
    setPagina(1);
  }, [vista, busqueda, filtroEstado, filtroTecnico, filtroPrioridad]);

  const totalPaginas = Math.max(
    1,
    Math.ceil(ticketsFiltrados.length / POR_PAGINA),
  );
  const paginaActual = Math.min(pagina, totalPaginas);
  const desde = (paginaActual - 1) * POR_PAGINA;
  const ticketsPagina = ticketsFiltrados.slice(desde, desde + POR_PAGINA);

  function limpiarFiltros() {
    setBusqueda('');
    setFiltroEstado('');
    setFiltroTecnico('');
    setFiltroPrioridad('');
    if (vista) quitarVista();
  }

  function formatearFechaCorta(fecha: string) {
    const d = new Date(fecha);
    return (
      d.toLocaleDateString('es-GT', { day: '2-digit', month: '2-digit', year: 'numeric' }) +
      ' ' +
      d.toLocaleTimeString('es-GT', { hour: '2-digit', minute: '2-digit' })
    );
  }

  function claseEstado(
    idEstado: number,
  ) {
    switch (idEstado) {
      case 1:
        return 'bg-blue-50 text-[#1d4ed8]';

      case 2:
        return 'bg-violet-50 text-violet-700';

      case 3:
        return 'bg-orange-50 text-orange-700';

      case 4:
        return 'bg-amber-50 text-amber-700';

      case 5:
        return 'bg-green-50 text-green-700';

      case 6:
        return 'bg-slate-100 text-slate-700';

      default:
        return 'bg-slate-100 text-slate-700';
    }
  }

  if (cargando) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f4f6f9]">
        <p className="text-[#64748b]">
          Cargando...
        </p>
      </main>
    );
  }

  if (!perfil) {
    return null;
  }

  return (
    <AppShell perfil={perfil}>
      <section className="mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-8 lg:px-8">
        <div className="mb-8">
          <p className="mb-1 text-sm font-semibold text-[#dc2626]">
            Gestión de tickets
          </p>

          <h1 className="text-2xl font-bold text-[#1d4ed8] sm:text-3xl">
            Todos los tickets
          </h1>

          <p className="mt-2 text-[#64748b]">
            Consulte y filtre los incidentes
            registrados en el sistema.
          </p>
        </div>

        {mensaje && (
          <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
            {mensaje}
          </div>
        )}

        {vista && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-[#1d4ed8]">
            <span>
              Mostrando: <span className="font-semibold">{VISTAS[vista.id]}</span>
              {vista.desde && vista.hasta && (
                <> · creados del {vista.desde.split('-').reverse().join('/')} al {vista.hasta.split('-').reverse().join('/')}</>
              )}
              {' '}({ticketsFiltrados.length})
            </span>
            <button
              type="button"
              onClick={quitarVista}
              className="rounded-lg border border-[#1d4ed8] bg-white px-3 py-1.5 text-xs font-semibold hover:bg-blue-100"
            >
              Ver todos
            </button>
          </div>
        )}

        <div className="mb-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-[#1d4ed8]">
                Filtros de búsqueda
              </h2>

              <p className="mt-1 text-sm text-[#64748b]">
                Utilice uno o varios filtros
                para localizar incidentes.
              </p>
            </div>

            <div className="hidden h-1 w-12 rounded-full bg-[#dc2626] sm:block" />
          </div>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Buscar
              </label>

              <input
                type="text"
                value={busqueda}
                onChange={(event) =>
                  setBusqueda(
                    event.target.value,
                  )
                }
                placeholder="Código, título o usuario"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-[#1d4ed8] focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Estado
              </label>

              <select
                value={filtroEstado}
                onChange={(event) =>
                  setFiltroEstado(
                    event.target.value,
                  )
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-[#1d4ed8]"
              >
                <option value="">
                  Todos
                </option>

                {estados.map(
                  (estado) => (
                    <option
                      key={
                        estado.idEstado
                      }
                      value={
                        estado.idEstado
                      }
                    >
                      {estado.nombre}
                    </option>
                  ),
                )}
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Técnico
              </label>

              <select
                value={filtroTecnico}
                onChange={(event) =>
                  setFiltroTecnico(
                    event.target.value,
                  )
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-[#1d4ed8]"
              >
                <option value="">
                  Todos
                </option>

                {tecnicos.map(
                  (tecnico) => (
                    <option
                      key={tecnico.id}
                      value={tecnico.id}
                    >
                      {nombreVisible(tecnico)}
                    </option>
                  ),
                )}
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Prioridad
              </label>

              <select
                value={
                  filtroPrioridad
                }
                onChange={(event) =>
                  setFiltroPrioridad(
                    event.target.value,
                  )
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-[#1d4ed8]"
              >
                <option value="">
                  Todas
                </option>

                {prioridades.map(
                  (prioridad) => (
                    <option
                      key={
                        prioridad.idPrioridad
                      }
                      value={
                        prioridad.idPrioridad
                      }
                    >
                      {prioridad.nombre}
                    </option>
                  ),
                )}
              </select>
            </div>

            <div className="flex items-end">
              <button
                type="button"
                onClick={limpiarFiltros}
                className="w-full rounded-lg border border-[#1d4ed8] bg-white px-4 py-2.5 text-sm font-semibold text-[#1d4ed8] transition hover:bg-blue-50"
              >
                Limpiar filtros
              </button>
            </div>
          </div>
        </div>

        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-[#1d4ed8]">
              Incidentes registrados
            </h2>

            <p className="mt-1 text-sm text-[#64748b]">
              {ticketsFiltrados.length === 0 ? (
                <>
                  Mostrando <strong>0</strong> de{' '}
                  <strong>{tickets.length}</strong> tickets
                </>
              ) : (
                <>
                  Mostrando{' '}
                  <strong>
                    {desde + 1}–{desde + ticketsPagina.length}
                  </strong>{' '}
                  de <strong>{ticketsFiltrados.length}</strong>
                  {ticketsFiltrados.length !== tickets.length && (
                    <> (filtrados de {tickets.length})</>
                  )}{' '}
                  tickets
                </>
              )}
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white px-4 py-2 shadow-sm">
            <p className="text-xs text-[#64748b]">
              Resultados
            </p>

            <p className="text-xl font-bold text-[#1d4ed8]">
              {ticketsFiltrados.length}
            </p>
          </div>
        </div>

        {ticketsFiltrados.length ===
        0 ? (
          <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center shadow-sm">
            <p className="font-semibold text-[#1d4ed8]">
              No se encontraron tickets.
            </p>

            <p className="mt-2 text-sm text-[#64748b]">
              Cambie o elimine los filtros
              seleccionados.
            </p>
          </div>
        ) : (
          <>
            {/* Pantallas anchas: tabla ajustada al ancho disponible */}
            <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm lg:block">
              <table className="w-full table-fixed text-sm">
                <colgroup>
                  <col className="w-[9%]" />
                  <col className="w-[22%]" />
                  <col className="w-[11%]" />
                  <col className="w-[16%]" />
                  <col className="w-[10%]" />
                  <col className="w-[8%]" />
                  <col className="w-[10%]" />
                  <col className="w-[8%]" />
                  <col className="w-[6%]" />
                </colgroup>
                <thead className="border-b border-slate-200 bg-slate-50">
                  <tr className="text-left text-xs font-semibold uppercase tracking-wide text-[#1d4ed8]">
                    <th className="px-3 py-3">Código</th>
                    <th className="px-3 py-3">Título</th>
                    <th className="px-3 py-3">Solicitante</th>
                    <th className="px-3 py-3">Categoría</th>
                    <th className="px-3 py-3">Técnico</th>
                    <th className="px-3 py-3">Prioridad</th>
                    <th className="px-3 py-3">Estado</th>
                    <th className="px-3 py-3">Fecha</th>
                    <th className="px-3 py-3 text-center">
                      <span className="sr-only">Acciones</span>
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {ticketsPagina.map((ticket) => (
                    <tr
                      key={ticket.idTicket}
                      onClick={() => router.push(`/tickets/${ticket.idTicket}`)}
                      className={`cursor-pointer border-b border-slate-100 align-top transition last:border-0 hover:bg-slate-50 ${claseFilaUrgente(ticket)}`}
                    >
                      <td className="px-3 py-3 font-bold text-[#1d4ed8] break-words">
                        {ticket.codigo}
                      </td>

                      <td className="px-3 py-3 font-medium text-slate-800">
                        <span className="line-clamp-2 break-words" title={ticket.titulo}>
                          {ticket.titulo}
                        </span>
                      </td>

                      <td className="px-3 py-3 text-slate-700">
                        <span className="block truncate" title={nombreVisible(ticket.solicitante) ?? ticket.correoSolicitante ?? ''}>
                          {nombreVisible(ticket.solicitante) ??
                            ticket.correoSolicitante ??
                            'Sin solicitante'}
                        </span>
                      </td>

                      <td className="px-3 py-3 text-slate-700">
                        <span className="line-clamp-2 break-words" title={rutaCategoria(ticket)}>
                          {rutaCategoria(ticket)}
                        </span>
                      </td>

                      <td className="px-3 py-3 text-slate-700">
                        <span className="block truncate">
                          {nombreVisible(ticket.tecnico) ?? 'Sin asignar'}
                        </span>
                      </td>

                      <td className="px-3 py-3 text-slate-700">
                        <span className={`inline-block max-w-full truncate rounded px-1.5 py-0.5 text-xs font-semibold ${clasePrioridad(ticket)}`}>
                          {esVencido(ticket) ? 'Vencido' : ticket.prioridad?.nombre ?? '—'}
                        </span>
                      </td>

                      <td className="px-3 py-3">
                        <span
                          className={`inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${claseEstado(
                            ticket.idEstado,
                          )}`}
                        >
                          {ticket.estado?.nombre ?? 'Sin estado'}
                        </span>
                      </td>

                      <td className="px-3 py-3 text-xs text-[#64748b]">
                        {formatearFechaCorta(ticket.fechaCreacion)}
                      </td>

                      <td className="px-3 py-3 text-center">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            router.push(`/tickets/${ticket.idTicket}`);
                          }}
                          className="rounded-lg bg-[#1d4ed8] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-900"
                        >
                          Ver
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pantallas angostas: una tarjeta por ticket */}
            <div className="space-y-3 lg:hidden">
              {ticketsPagina.map((ticket) => (
                <button
                  type="button"
                  key={ticket.idTicket}
                  onClick={() => router.push(`/tickets/${ticket.idTicket}`)}
                  className={`block w-full rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-[#1d4ed8] ${claseFilaUrgente(ticket)}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="font-bold text-[#1d4ed8]">{ticket.codigo}</span>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${claseEstado(
                        ticket.idEstado,
                      )}`}
                    >
                      {ticket.estado?.nombre ?? 'Sin estado'}
                    </span>
                  </div>
                  <p className="mt-1 font-medium text-slate-800 break-words">{ticket.titulo}</p>
                  <p className="mt-1 text-xs text-slate-500 break-words">{rutaCategoria(ticket)}</p>
                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                    <dt className="text-slate-500">Solicitante</dt>
                    <dd className="truncate text-slate-700">
                      {nombreVisible(ticket.solicitante) ?? ticket.correoSolicitante ?? 'Sin solicitante'}
                    </dd>
                    <dt className="text-slate-500">Técnico</dt>
                    <dd className="truncate text-slate-700">{nombreVisible(ticket.tecnico) ?? 'Sin asignar'}</dd>
                    <dt className="text-slate-500">Prioridad</dt>
                    <dd className={esUrgente(ticket) ? 'font-semibold text-red-700' : 'text-slate-700'}>{esVencido(ticket) ? 'Vencido (Urgente)' : ticket.prioridad?.nombre ?? 'Sin prioridad'}</dd>
                    <dt className="text-slate-500">Fecha</dt>
                    <dd className="text-slate-700">{formatearFechaCorta(ticket.fechaCreacion)}</dd>
                  </dl>
                </button>
              ))}
            </div>

            {totalPaginas > 1 && (
              <nav
                aria-label="Paginación"
                className="mt-4 flex flex-wrap items-center justify-between gap-3"
              >
                <p className="text-sm text-[#64748b]">
                  Página <strong>{paginaActual}</strong> de{' '}
                  <strong>{totalPaginas}</strong>
                </p>

                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setPagina(paginaActual - 1)}
                    disabled={paginaActual === 1}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-[#1d4ed8] transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    ‹ Anterior
                  </button>

                  {numerosPagina(paginaActual, totalPaginas).map((n, i) =>
                    n === null ? (
                      <span key={`sep-${i}`} className="px-1 text-slate-400">
                        …
                      </span>
                    ) : (
                      <button
                        type="button"
                        key={n}
                        onClick={() => setPagina(n)}
                        aria-current={n === paginaActual ? 'page' : undefined}
                        className={`min-w-[2.25rem] rounded-lg border px-3 py-2 text-sm font-semibold transition ${
                          n === paginaActual
                            ? 'border-[#1d4ed8] bg-[#1d4ed8] text-white'
                            : 'border-slate-300 bg-white text-[#1d4ed8] hover:bg-slate-50'
                        }`}
                      >
                        {n}
                      </button>
                    ),
                  )}

                  <button
                    type="button"
                    onClick={() => setPagina(paginaActual + 1)}
                    disabled={paginaActual === totalPaginas}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-[#1d4ed8] transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Siguiente ›
                  </button>
                </div>
              </nav>
            )}
          </>
        )}
      </section>
    </AppShell>
  );
}

/* Números de página a mostrar: 1 … 4 5 6 … 12 (null = separador). */
function numerosPagina(actual: number, total: number): (number | null)[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const paginas = new Set([1, total, actual - 1, actual, actual + 1]);
  const lista = [...paginas].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
  const salida: (number | null)[] = [];
  lista.forEach((n, i) => {
    if (i > 0 && n - lista[i - 1] > 1) salida.push(null);
    salida.push(n);
  });
  return salida;
}
