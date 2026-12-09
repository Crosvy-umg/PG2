'use client';

import { ReactNode, useCallback, useEffect, useMemo, useState } from 'react';

import { useRouter } from 'next/navigation';

import AppShell from '../../components/AppShell';
import ListaTicketsAnalitica, { TicketLista, VistaAnalitica } from '../../components/ListaTicketsAnalitica';

import { exportarAnaliticaExcel } from '../../lib/exportarAnaliticaExcel';
import { exportarAnaliticaPdf } from '../../lib/exportarAnaliticaPdf';

/* ------------------------------------------------------------------ */
/* Tipos                                                               */
/* ------------------------------------------------------------------ */

interface Perfil {
  sub: number;
  usuario: string;
  idRol: number;
  rol: string;
}

interface Resumen {
  total: number;
  nuevos: number;
  enRevision: number;
  enAtencion: number;
  pendientes: number;
  resueltos: number;
  cerrados: number;
  sinAsignar: number;
}

interface CategoriaAnalitica {
  idCategoria: number;
  categoria: string;
  categoriaPadre?: string | null;
  area?: string | null;
  total: number;
  porcentaje: number;
}

interface PrioridadAnalitica {
  idPrioridad: number;
  prioridad: string;
  nivel: number;
  total: number;
  porcentaje: number;
}

interface TecnicoAnalitica {
  idTecnico: number;
  tecnico: string;
  totalAsignados: number;
  nuevos: number;
  enRevision: number;
  enAtencion: number;
  pendientes: number;
  resueltos: number;
  cerrados: number;
}

interface MensualAnalitica {
  anio: number;
  mes: number;
  nombreMes: string;
  periodo: string;
  total: number;
  nuevos: number;
  enRevision: number;
  enAtencion: number;
  pendientes: number;
  resueltos: number;
  cerrados: number;
}

interface TicketTiempo {
  idTicket: number;
  codigo: string;
  titulo: string;
  tiempoResolucionMinutos: number;
  tiempoResolucionHoras: number;
}

interface MetricasTiempo {
  periodo: { desde: string | null; hasta: string | null };
  totalTickets: number;
  ticketsConResolucion: number;
  ticketsCerrados: number;
  promedioResolucionMinutos: number;
  promedioResolucionHoras: number;
  promedioCierreMinutos: number;
  promedioCierreHoras: number;
  promedioResolucionHabilMinutos?: number;
  menorTiempoResolucionMinutos: number;
  mayorTiempoResolucionMinutos: number;
  ticketMasRapido: TicketTiempo | null;
  ticketMasLento: TicketTiempo | null;
}

interface AreaAnalitica {
  idArea: number | null;
  area: string;
  total: number;
  abiertos: number;
  resueltos: number;
  cerrados: number;
  sinAsignar: number;
  promedioResolucionMinutos: number;
  porcentaje: number;
}

interface Alertas {
  sinResolver: number;
  enEspera: number;
  sinAsignar: number;
  vencidos: number;
  limiteHoras: number;
}

interface Datos {
  alertas: Alertas | null;
  resumen: Resumen;
  categorias: CategoriaAnalitica[];
  prioridades: PrioridadAnalitica[];
  tecnicos: TecnicoAnalitica[];
  mensual: MensualAnalitica[];
  tiempos: MetricasTiempo;
  areas: AreaAnalitica[];
}

type IdPeriodo = 'todo' | '7' | '30' | '90' | 'anio' | 'personalizado';

/* ------------------------------------------------------------------ */
/* Constantes de diseño (misma paleta del Dashboard)                   */
/* ------------------------------------------------------------------ */

const ESTADOS: { clave: keyof Resumen & keyof MensualAnalitica; nombre: string; color: string }[] = [
  { clave: 'nuevos', nombre: 'Nuevo', color: '#2a78d6' },
  { clave: 'enRevision', nombre: 'En revisión', color: '#eb6834' },
  { clave: 'enAtencion', nombre: 'En atención', color: '#1baf7a' },
  { clave: 'pendientes', nombre: 'Pendiente', color: '#eda100' },
  { clave: 'resueltos', nombre: 'Resuelto', color: '#e87ba4' },
  { clave: 'cerrados', nombre: 'Cerrado', color: '#008300' },
];

const RAMPA = ['#86b6ef', '#3987e5', '#1c5cab', '#1e3a8a'];

const PERIODOS: { id: IdPeriodo; nombre: string }[] = [
  { id: '7', nombre: '7 días' },
  { id: '30', nombre: '30 días' },
  { id: '90', nombre: '90 días' },
  { id: 'anio', nombre: 'Este año' },
  { id: 'todo', nombre: 'Todo' },
  { id: 'personalizado', nombre: 'Personalizado' },
];

const API = process.env.NEXT_PUBLIC_API_URL;

/* ------------------------------------------------------------------ */
/* Utilidades                                                          */
/* ------------------------------------------------------------------ */

function fechaLocal(d: Date) {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dia = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${dia}`;
}

function rangoDePeriodo(id: IdPeriodo): { desde?: string; hasta?: string } {
  const hoy = new Date();
  if (id === 'todo' || id === 'personalizado') return {};
  if (id === 'anio') return { desde: `${hoy.getFullYear()}-01-01`, hasta: fechaLocal(hoy) };
  const inicio = new Date(hoy);
  inicio.setDate(inicio.getDate() - (Number(id) - 1));
  return { desde: fechaLocal(inicio), hasta: fechaLocal(hoy) };
}

function formatearFecha(fecha: string) {
  const [a, m, d] = fecha.split('-').map(Number);
  return new Date(a, m - 1, d).toLocaleDateString('es-GT', { day: 'numeric', month: 'short', year: 'numeric' });
}

function formatearDuracion(minutos: number) {
  if (!Number.isFinite(minutos) || minutos <= 0) return '—';
  const total = Math.round(minutos);
  const dias = Math.floor(total / 1440);
  const horas = Math.floor((total % 1440) / 60);
  const min = total % 60;
  if (dias > 0) return horas ? `${dias} d ${horas} h` : `${dias} d`;
  if (horas > 0) return min ? `${horas} h ${min} min` : `${horas} h`;
  return `${min} min`;
}

function pct(parte: number, total: number) {
  return total > 0 ? Math.round((parte / total) * 100) : 0;
}

function iniciales(nombre: string) {
  const partes = nombre.replace(/[._-]+/g, ' ').trim().split(/\s+/);
  return ((partes[0]?.[0] ?? '') + (partes[1]?.[0] ?? '')).toUpperCase() || '?';
}

/* ------------------------------------------------------------------ */
/* Página                                                              */
/* ------------------------------------------------------------------ */

export default function AnaliticaPage() {
  const router = useRouter();

  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [datos, setDatos] = useState<Datos | null>(null);
  const [cargando, setCargando] = useState(true);
  const [actualizando, setActualizando] = useState(false);
  const [error, setError] = useState('');

  const [periodo, setPeriodo] = useState<IdPeriodo>('todo');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [rango, setRango] = useState<{ desde?: string; hasta?: string }>({});
  const [ultimaActualizacion, setUltimaActualizacion] = useState<number | null>(null);

  const [tooltip, setTooltip] = useState<{ x: number; y: number; contenido: ReactNode } | null>(null);
  const [verTodasCategorias, setVerTodasCategorias] = useState(false);
  const [tickets, setTickets] = useState<TicketLista[]>([]);
  const [vista, setVista] = useState<VistaAnalitica>('vencidos');

  const cargarDatos = useCallback(
    async (r: { desde?: string; hasta?: string }) => {
      const token = localStorage.getItem('access_token');
      if (!token) {
        router.replace('/');
        return;
      }

      const params = new URLSearchParams();
      if (r.desde) params.set('desde', r.desde);
      if (r.hasta) params.set('hasta', r.hasta);
      const q = params.toString() ? `?${params}` : '';
      const headers = { Authorization: `Bearer ${token}` };

      const rutas = ['resumen', 'categorias', 'prioridades', 'tecnicos', 'mensual', 'tiempos', 'areas'];
      const respuestas = await Promise.all([
        ...rutas.map((ruta) => fetch(`${API}/analitica/${ruta}${q}`, { headers })),
        /* Situación actual: no depende del período. */
        fetch(`${API}/analitica/alertas`, { headers }),
        /* Lista de tickets para los cuadros clicables. */
        fetch(`${API}/tickets`, { headers }),
      ]);

      if (respuestas.some((x) => x.status === 401)) {
        localStorage.removeItem('access_token');
        router.replace('/');
        return;
      }

      /* "areas" es opcional para no romper si el backend aún no lo tiene. */
      if (respuestas.slice(0, 6).some((x) => !x.ok)) {
        throw new Error('No fue posible cargar la información analítica.');
      }

      const [resumen, categorias, prioridades, tecnicos, mensual, tiempos] = await Promise.all(
        respuestas.slice(0, 6).map((x) => x.json()),
      );
      const areas = respuestas[6].ok ? await respuestas[6].json() : [];
      const alertas = respuestas[7].ok ? await respuestas[7].json() : null;
      if (respuestas[8].ok) setTickets(await respuestas[8].json());

      setDatos({ alertas, resumen, categorias, prioridades, tecnicos, mensual, tiempos, areas });
      setRango(r);
      setUltimaActualizacion(Date.now());
    },
    [router],
  );

  useEffect(() => {
    async function iniciar() {
      const token = localStorage.getItem('access_token');
      if (!token) {
        router.replace('/');
        return;
      }

      try {
        const rp = await fetch(`${API}/auth/perfil`, { headers: { Authorization: `Bearer ${token}` } });
        if (!rp.ok) {
          localStorage.removeItem('access_token');
          router.replace('/');
          return;
        }
        const data = await rp.json();
        const p: Perfil = data.usuario && typeof data.usuario === 'object' ? data.usuario : data;

        const permitido = [6, 7].includes(Number(p.idRol)) || ['Supervisor', 'Administrador'].includes(p.rol?.trim());
        if (!permitido) {
          router.replace('/dashboard');
          return;
        }

        setPerfil(p);
        await cargarDatos({});
      } catch {
        setError('No fue posible cargar la analítica. Verifique que el servidor esté disponible.');
      } finally {
        setCargando(false);
      }
    }
    iniciar();
  }, [router, cargarDatos]);

  async function cambiarPeriodo(id: IdPeriodo) {
    setPeriodo(id);
    if (id === 'personalizado') return;
    await aplicar(rangoDePeriodo(id));
  }

  async function aplicar(r: { desde?: string; hasta?: string }) {
    setError('');
    setActualizando(true);
    try {
      await cargarDatos(r);
    } catch {
      setError('No fue posible aplicar el período seleccionado.');
    } finally {
      setActualizando(false);
    }
  }

  async function aplicarPersonalizado() {
    if (!desde || !hasta) {
      setError('Seleccione la fecha inicial y la fecha final.');
      return;
    }
    if (desde > hasta) {
      setError('La fecha inicial no puede ser posterior a la final.');
      return;
    }
    await aplicar({ desde, hasta });
  }

  function exportar(tipo: 'excel' | 'pdf') {
    if (!datos) return;
    setError('');
    const parametros = {
      resumen: datos.resumen,
      categorias: datos.categorias,
      prioridades: datos.prioridades,
      tecnicos: datos.tecnicos,
      historicoMensual: datos.mensual,
      metricasTiempo: datos.tiempos,
      desde: rango.desde,
      hasta: rango.hasta,
    };
    try {
      if (tipo === 'excel') exportarAnaliticaExcel(parametros);
      else exportarAnaliticaPdf(parametros);
    } catch {
      setError(`No fue posible generar el archivo ${tipo === 'excel' ? 'Excel' : 'PDF'}.`);
    }
  }

  /* En vivo: se actualiza cada minuto con el período elegido. */
  useEffect(() => {
    if (!perfil) return;
    const intervalo = setInterval(() => {
      cargarDatos(rango).catch(() => {
        /* se reintenta en el siguiente minuto */
      });
    }, 60 * 1000);
    return () => clearInterval(intervalo);
  }, [perfil, rango, cargarDatos]);

  /* ---------- Cálculos ---------- */
  /* Como en Inicio: baja a la lista de tickets con el filtro del cuadro. */
  function verTickets(nueva: VistaAnalitica) {
    setVista(nueva);
    document.getElementById('lista-tickets')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  const calc = useMemo(() => {
    if (!datos) return null;
    const r = datos.resumen;
    const abiertos = r.nuevos + r.enRevision + r.enAtencion + r.pendientes;
    const atendidos = r.resueltos + r.cerrados;
    const tecnicos = [...datos.tecnicos]
      .map((t) => {
        const abiertosT = t.nuevos + t.enRevision + t.enAtencion + t.pendientes;
        const atendidosT = t.resueltos + t.cerrados;
        return { ...t, abiertos: abiertosT, atendidos: atendidosT, tasa: pct(atendidosT, t.totalAsignados) };
      })
      .sort((a, b) => b.atendidos - a.atendidos || b.totalAsignados - a.totalAsignados);
    const maxPrioridad = Math.max(1, ...datos.prioridades.map((p) => p.total));
    const maxCategoria = Math.max(1, ...datos.categorias.map((c) => c.total));
    return {
      abiertos,
      atendidos,
      tasaResolucion: pct(atendidos, r.total),
      tecnicos,
      maxPrioridad,
      maxCategoria,
    };
  }, [datos]);

  /* ---------- Render ---------- */
  if (cargando) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f4f6f9]">
        <div className="flex items-center gap-3 text-slate-500">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-slate-300 border-t-[#1d4ed8]" />
          Cargando analítica…
        </div>
      </main>
    );
  }

  if (!perfil) return null;

  const etiquetaPeriodo = rango.desde && rango.hasta
    ? `${formatearFecha(rango.desde)} – ${formatearFecha(rango.hasta)}`
    : 'Todo el historial';

  return (
    <AppShell perfil={perfil}>
      {tooltip && (
        <div
          role="tooltip"
          className="pointer-events-none fixed z-50 min-w-36 -translate-x-1/2 -translate-y-full rounded-lg bg-slate-900/95 px-3 py-2 text-xs text-white shadow-xl"
          style={{ left: tooltip.x, top: tooltip.y - 12 }}
        >
          {tooltip.contenido}
        </div>
      )}

      <section className="mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-8 lg:px-8">
        {/* ---------- Encabezado ---------- */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#1d4ed8] via-[#1e40af] to-[#1e3a8a] px-5 py-6 text-white shadow-lg sm:rounded-3xl sm:px-8 sm:py-7">
          <div className="absolute -right-20 -top-24 h-72 w-72 rounded-full bg-white/5" />
          <div className="absolute -bottom-28 right-40 h-56 w-56 rounded-full bg-white/5" />

          <div className="relative flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-blue-200">Analítica</p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Rendimiento del soporte</h1>
              <p className="mt-2 flex items-center gap-2 text-sm text-blue-100">
                <Icono nombre="calendario" />
                {etiquetaPeriodo}
                {actualizando && <span className="ml-1 h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white" />}
              </p>
              {ultimaActualizacion && (
                <p className="mt-1 flex items-center gap-2 text-sm text-blue-100">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-300 opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                  </span>
                  En vivo · actualizado{' '}
                  {new Date(ultimaActualizacion).toLocaleTimeString('es-GT', { hour: '2-digit', minute: '2-digit' })}
                </p>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => exportar('excel')}
                disabled={!datos}
                className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2.5 text-sm font-semibold text-white ring-1 ring-white/20 backdrop-blur transition hover:bg-white/20 disabled:opacity-60"
              >
                <Icono nombre="descarga" /> Excel
              </button>
              <button
                type="button"
                onClick={() => exportar('pdf')}
                disabled={!datos}
                className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#1d4ed8] shadow transition hover:bg-blue-50 disabled:opacity-60"
              >
                <Icono nombre="descarga" /> Informe PDF
              </button>
            </div>
          </div>

          {/* Períodos */}
          <div className="relative -mx-5 mt-6 flex gap-2 overflow-x-auto px-5 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
            {PERIODOS.map((p) => {
              const activo = periodo === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => cambiarPeriodo(p.id)}
                  disabled={actualizando}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                    activo ? 'bg-white text-[#1d4ed8] shadow' : 'bg-white/10 text-white ring-1 ring-white/20 hover:bg-white/20'
                  }`}
                >
                  {p.nombre}
                </button>
              );
            })}
          </div>

          {periodo === 'personalizado' && (
            <div className="relative mt-4 flex flex-wrap items-end gap-3 rounded-2xl bg-white/10 p-3 ring-1 ring-white/15 sm:p-4">
              <label className="text-xs font-semibold text-blue-100">
                Desde
                <input
                  type="date"
                  value={desde}
                  max={hasta || undefined}
                  onChange={(e) => setDesde(e.target.value)}
                  className="mt-1 block rounded-lg border-0 bg-white px-3 py-2 text-sm text-slate-900 outline-none"
                />
              </label>
              <label className="text-xs font-semibold text-blue-100">
                Hasta
                <input
                  type="date"
                  value={hasta}
                  min={desde || undefined}
                  onChange={(e) => setHasta(e.target.value)}
                  className="mt-1 block rounded-lg border-0 bg-white px-3 py-2 text-sm text-slate-900 outline-none"
                />
              </label>
              <button
                type="button"
                onClick={aplicarPersonalizado}
                disabled={actualizando}
                className="rounded-lg bg-[#dc2626] px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-60"
              >
                Aplicar
              </button>
            </div>
          )}
        </div>

        {error && (
          <div className="mt-6 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{error}</div>
        )}

        {datos && calc && (
          <>
            {/* ---------- Indicadores ---------- */}
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-7">
              <Kpi
                titulo={`Más de ${datos.alertas?.limiteHoras ?? 3} horas`}
                valor={datos.alertas?.vencidos ?? 0}
                detalle={datos.alertas?.vencidos ? 'abiertos fuera de tiempo' : 'todo en tiempo'}
                icono="reloj"
                acento={datos.alertas?.vencidos ? '#dc2626' : '#64748b'}
                alerta={!!datos.alertas?.vencidos}
                resaltar={!!datos.alertas?.vencidos}
                onClick={() => verTickets('vencidos')}
              />
              <Kpi
                titulo="Sin resolver"
                valor={datos.alertas?.sinResolver ?? calc.abiertos}
                detalle={
                  datos.alertas
                    ? `hoy, de todas las fechas${datos.alertas.enEspera ? ` · ${datos.alertas.enEspera} en espera` : ''}`
                    : 'en el período'
                }
                icono="bandeja"
                acento="#1d4ed8"
                onClick={() => verTickets('sinResolver')}
              />
              <Kpi titulo="Abiertos" valor={calc.abiertos} detalle={`${pct(calc.abiertos, datos.resumen.total)}% de ${datos.resumen.total} creados en el período`} icono="reloj" acento="#2a78d6" onClick={() => verTickets('abiertos')} />
              <Kpi
                titulo="Resolución promedio"
                valor={formatearDuracion(datos.tiempos.promedioResolucionHabilMinutos ?? datos.tiempos.promedioResolucionMinutos)}
                detalle="en horas hábiles, sin esperas"
                icono="rayo"
                acento="#eda100"
                onClick={() => verTickets('atendidos')}
              />
              <Kpi
                titulo="Tasa de resolución"
                valor={`${calc.tasaResolucion}%`}
                icono="meta"
                acento="#008300"
                progreso={calc.tasaResolucion}
                onClick={() => verTickets('atendidos')}
              />
              <Kpi
                titulo="Sin asignar"
                valor={datos.alertas?.sinAsignar ?? 0}
                detalle={datos.alertas?.sinAsignar ? 'abiertos sin responsable' : 'todo asignado'}
                icono="usuario"
                acento={datos.alertas?.sinAsignar ? '#dc2626' : '#64748b'}
                alerta={!!datos.alertas?.sinAsignar}
                onClick={() => verTickets('sinAsignar')}
              />
              <Kpi titulo="Atendidos" valor={calc.atendidos} detalle="resueltos o cerrados" icono="check" acento="#1baf7a" onClick={() => verTickets('atendidos')} />
            </div>

            {/* ---------- Tendencia + estados ---------- */}
            <div className="mt-6 grid gap-6 xl:grid-cols-3">
              <Panel
                titulo="Tickets por mes"
                subtitulo="Tickets creados cada mes, según su estado actual"
                className="xl:col-span-2"
                accion={<Leyenda elementos={ESTADOS.map((e) => ({ nombre: e.nombre, color: e.color }))} />}
              >
                <GraficoMensual mensual={datos.mensual} onTooltip={setTooltip} />
              </Panel>

              <Panel titulo="Distribución por estado" subtitulo={`${datos.resumen.total} tickets`}>
                <Dona resumen={datos.resumen} onTooltip={setTooltip} />
              </Panel>
            </div>

            {/* ---------- Áreas ---------- */}
            {datos.areas.length > 0 && (
              <Panel titulo="Desempeño por área" subtitulo="Volumen, avance y tiempo promedio de resolución" className="mt-6">
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  {datos.areas.map((a, i) => {
                    const atendidos = a.resueltos + a.cerrados;
                    const tasa = pct(atendidos, a.total);
                    return (
                      <div key={a.idArea ?? `sin-${i}`} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-900">{a.area}</p>
                            <p className="text-xs text-slate-500">{a.porcentaje}% del volumen</p>
                          </div>
                          <p className="text-2xl font-bold tabular-nums text-slate-900">{a.total}</p>
                        </div>
                        <div className="mt-4 flex h-2 overflow-hidden rounded-full bg-slate-200">
                          <span style={{ width: `${pct(atendidos, a.total)}%`, backgroundColor: '#1baf7a' }} />
                          <span style={{ width: `${pct(a.abiertos, a.total)}%`, backgroundColor: '#2a78d6' }} />
                        </div>
                        <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                          <Dato etiqueta="Abiertos" valor={a.abiertos} />
                          <Dato etiqueta="Atendidos" valor={atendidos} />
                          <Dato etiqueta="Sin asignar" valor={a.sinAsignar} alerta={a.sinAsignar > 0} />
                        </dl>
                        <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-3 text-xs">
                          <span className="text-slate-500">Resolución {tasa}%</span>
                          <span className="font-semibold text-slate-700">⏱ {formatearDuracion(a.promedioResolucionMinutos)}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Panel>
            )}

            {/* ---------- Categorías + prioridades ---------- */}
            <div className="mt-6 grid gap-6 xl:grid-cols-3">
              <Panel
                titulo="Categorías más solicitadas"
                subtitulo="Dónde se concentra la demanda"
                className="xl:col-span-2"
                accion={
                  datos.categorias.length > 8 ? (
                    <button
                      type="button"
                      onClick={() => setVerTodasCategorias((v) => !v)}
                      className="shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold text-[#1d4ed8] hover:bg-blue-50"
                    >
                      {verTodasCategorias ? 'Ver menos' : `Ver las ${datos.categorias.length}`}
                    </button>
                  ) : undefined
                }
              >
                {datos.categorias.length === 0 ? (
                  <Vacio texto="No hay tickets en este período." />
                ) : (
                  <ul className="space-y-3">
                    {(verTodasCategorias ? datos.categorias : datos.categorias.slice(0, 8)).map((c, i) => (
                      <li key={`${c.idCategoria}-${i}`}>
                        <div className="flex items-baseline justify-between gap-3 text-sm">
                          <p className="min-w-0 truncate">
                            <span className="mr-2 inline-block w-5 text-right text-xs font-semibold tabular-nums text-slate-400">{i + 1}</span>
                            <span className="font-medium text-slate-800">{c.categoria ?? 'Sin categoría'}</span>
                            {(c.area || c.categoriaPadre) && (
                              <span className="ml-2 text-xs text-slate-400">
                                {[c.area, c.categoriaPadre].filter(Boolean).join(' › ')}
                              </span>
                            )}
                          </p>
                          <p className="shrink-0 tabular-nums">
                            <span className="font-semibold text-slate-900">{c.total}</span>
                            <span className="ml-1.5 text-xs text-slate-400">{Math.round(c.porcentaje)}%</span>
                          </p>
                        </div>
                        <div className="ml-7 mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${(c.total / calc.maxCategoria) * 100}%`, backgroundColor: '#3987e5' }}
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>

              <Panel titulo="Prioridades" subtitulo="Tickets por nivel de prioridad">
                {datos.prioridades.length === 0 ? (
                  <Vacio texto="Sin datos de prioridad." />
                ) : (
                  <ul className="space-y-4">
                    {[...datos.prioridades]
                      .sort((a, b) => b.nivel - a.nivel)
                      .map((p, i, lista) => {
                        /* La prioridad de mayor nivel con el tono más oscuro. */
                        const color = RAMPA[RAMPA.length - 1 - Math.round((i / Math.max(1, lista.length - 1)) * (RAMPA.length - 1))];
                        return (
                          <li key={p.idPrioridad ?? `p-${i}`}>
                            <div className="flex items-center justify-between text-sm">
                              <span className="flex items-center gap-2 font-medium text-slate-800">
                                <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: color }} />
                                {p.prioridad ?? 'Por definir'}
                              </span>
                              <span className="tabular-nums">
                                <span className="font-semibold text-slate-900">{p.total}</span>
                                <span className="ml-1.5 text-xs text-slate-400">{Math.round(p.porcentaje)}%</span>
                              </span>
                            </div>
                            <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${(p.total / calc.maxPrioridad) * 100}%`,
                                  backgroundColor: color,
                                }}
                              />
                            </div>
                          </li>
                        );
                      })}
                  </ul>
                )}
              </Panel>
            </div>

            {/* ---------- Agentes ---------- */}
            <Panel
              titulo="Desempeño del equipo"
              subtitulo="Tickets asignados a cada agente y su avance"
              className="mt-6"
              accion={<Leyenda elementos={[{ nombre: 'Atendidos', color: '#1baf7a' }, { nombre: 'En curso', color: '#2a78d6' }]} />}
            >
              {calc.tecnicos.length === 0 ? (
                <Vacio texto="Aún no hay tickets asignados en este período." />
              ) : (
                <div className="-mx-4 overflow-x-auto sm:-mx-6">
                  <table className="w-full min-w-[640px] text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                        <th className="px-4 py-2.5 font-semibold sm:px-6">Agente</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Asignados</th>
                        <th className="px-3 py-2.5 text-right font-semibold">En curso</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Atendidos</th>
                        <th className="w-[34%] px-4 py-2.5 font-semibold sm:px-6">Avance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {calc.tecnicos.map((t, i) => (
                        <tr key={t.idTecnico} className="hover:bg-slate-50">
                          <td className="px-4 py-3 sm:px-6">
                            <div className="flex items-center gap-3">
                              <span className="w-4 text-xs font-semibold tabular-nums text-slate-400">{i + 1}</span>
                              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#1d4ed8] to-[#3987e5] text-[11px] font-semibold text-white">
                                {iniciales(t.tecnico)}
                              </span>
                              <span className="font-medium text-slate-800">{t.tecnico}</span>
                            </div>
                          </td>
                          <td className="px-3 py-3 text-right font-semibold tabular-nums text-slate-900">{t.totalAsignados}</td>
                          <td className="px-3 py-3 text-right tabular-nums text-slate-600">{t.abiertos}</td>
                          <td className="px-3 py-3 text-right tabular-nums text-slate-600">{t.atendidos}</td>
                          <td className="px-4 py-3 sm:px-6">
                            <div className="flex items-center gap-3">
                              <div className="flex h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                                <span style={{ width: `${pct(t.atendidos, t.totalAsignados)}%`, backgroundColor: '#1baf7a' }} />
                                <span style={{ width: `${pct(t.abiertos, t.totalAsignados)}%`, backgroundColor: '#2a78d6' }} />
                              </div>
                              <span className="w-10 text-right text-xs font-semibold tabular-nums text-slate-700">{t.tasa}%</span>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>

            {/* ---------- Tiempos ---------- */}
            <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <TarjetaTiempo
                titulo="Resolución más rápida"
                valor={formatearDuracion(datos.tiempos.menorTiempoResolucionMinutos)}
                ticket={datos.tiempos.ticketMasRapido}
                color="#1baf7a"
                onAbrir={(id) => router.push(`/tickets/${id}`)}
              />
              <TarjetaTiempo
                titulo="Resolución más lenta"
                valor={formatearDuracion(datos.tiempos.mayorTiempoResolucionMinutos)}
                ticket={datos.tiempos.ticketMasLento}
                color="#eb6834"
                onAbrir={(id) => router.push(`/tickets/${id}`)}
              />
              <TarjetaTiempo
                titulo="Tickets con resolución"
                valor={String(datos.tiempos.ticketsConResolucion)}
                detalle={`${pct(datos.tiempos.ticketsConResolucion, datos.tiempos.totalTickets)}% de los tickets del período`}
                color="#2a78d6"
              />
              <TarjetaTiempo
                titulo="Tickets cerrados"
                valor={String(datos.tiempos.ticketsCerrados)}
                detalle={`cierre promedio: ${formatearDuracion(datos.tiempos.promedioCierreMinutos)}`}
                color="#008300"
              />
            </div>

            {/* ---------- Lista de tickets (destino de los cuadros) ---------- */}
            <ListaTicketsAnalitica tickets={tickets} vista={vista} onCambiarVista={setVista} rango={rango} />
          </>
        )}
      </section>
    </AppShell>
  );
}

/* ------------------------------------------------------------------ */
/* Componentes                                                         */
/* ------------------------------------------------------------------ */

function Panel({
  titulo,
  subtitulo,
  accion,
  children,
  className = '',
}: {
  titulo: string;
  subtitulo?: string;
  accion?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-6 ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">{titulo}</h2>
          {subtitulo && <p className="mt-0.5 text-xs text-slate-500">{subtitulo}</p>}
        </div>
        {accion}
      </div>
      <div className="mt-5">{children}</div>
    </div>
  );
}

function Kpi({
  titulo,
  valor,
  detalle,
  icono,
  acento,
  progreso,
  alerta = false,
  resaltar = false,
  onClick,
}: {
  onClick?: () => void;
  titulo: string;
  valor: number | string;
  detalle?: string;
  icono: string;
  acento: string;
  progreso?: number;
  alerta?: boolean;
  resaltar?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title="Ver estos tickets"
      className={`group relative overflow-hidden rounded-2xl border p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg ${
        resaltar ? 'border-red-300 bg-red-50 ring-2 ring-red-200' : 'border-slate-200/80 bg-white'
      }`}
    >
      <span className="absolute inset-x-0 top-0 h-1" style={{ backgroundColor: acento }} />
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-slate-500">{titulo}</p>
        <span
          className="flex h-9 w-9 items-center justify-center rounded-xl"
          style={{ color: acento, backgroundColor: `${acento}1a` }}
        >
          <Icono nombre={icono} />
        </span>
      </div>
      <p className={`mt-3 text-3xl font-bold tracking-tight tabular-nums ${alerta ? 'text-[#dc2626]' : 'text-slate-900'}`}>{valor}</p>
      {progreso !== undefined ? (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full" style={{ width: `${Math.min(100, progreso)}%`, backgroundColor: acento }} />
        </div>
      ) : (
        detalle && <p className="mt-1 text-xs text-slate-500">{detalle}</p>
      )}
      <span className="absolute bottom-2 right-3 text-[11px] font-semibold text-[#1d4ed8] opacity-0 transition group-hover:opacity-100">Ver →</span>
    </button>
  );
}

function Dato({ etiqueta, valor, alerta = false }: { etiqueta: string; valor: number; alerta?: boolean }) {
  return (
    <div>
      <dd className={`text-base font-semibold tabular-nums ${alerta ? 'text-[#dc2626]' : 'text-slate-900'}`}>{valor}</dd>
      <dt className="text-[11px] text-slate-500">{etiqueta}</dt>
    </div>
  );
}

function Leyenda({ elementos }: { elementos: { nombre: string; color: string }[] }) {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1">
      {elementos.map((e) => (
        <span key={e.nombre} className="flex items-center gap-1.5 text-xs text-slate-500">
          <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: e.color }} />
          {e.nombre}
        </span>
      ))}
    </div>
  );
}

function Vacio({ texto }: { texto: string }) {
  return <p className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500">{texto}</p>;
}

type FijarTooltip = (t: { x: number; y: number; contenido: ReactNode } | null) => void;

/* Barras apiladas por mes y estado */
function GraficoMensual({ mensual, onTooltip }: { mensual: MensualAnalitica[]; onTooltip: FijarTooltip }) {
  const meses = mensual.slice(-12);

  if (meses.length === 0) return <Vacio texto="No hay tickets en este período." />;

  const W = 720;
  const H = 260;
  const M = { izq: 34, der: 8, sup: 10, inf: 28 };
  const ancho = W - M.izq - M.der;
  const alto = H - M.sup - M.inf;
  const max = Math.max(1, ...meses.map((m) => m.total));
  const paso = Math.max(1, Math.ceil(max / 4));
  const tope = paso * 4;
  const banda = ancho / meses.length;
  const barra = Math.min(46, banda * 0.62);
  const y = (v: number) => M.sup + alto - (v / tope) * alto;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Tickets por mes">
      {[0, 1, 2, 3, 4].map((k) => (
        <g key={k}>
          <line
            x1={M.izq}
            x2={W - M.der}
            y1={y(k * paso)}
            y2={y(k * paso)}
            strokeWidth={1}
            style={{ stroke: k === 0 ? 'var(--grafico-eje)' : 'var(--grafico-rejilla)' }}
          />
          <text x={M.izq - 6} y={y(k * paso) + 3} textAnchor="end" fontSize={10} style={{ fill: 'var(--grafico-texto)' }}>
            {k * paso}
          </text>
        </g>
      ))}

      {meses.map((m, i) => {
        const x = M.izq + i * banda + (banda - barra) / 2;
        let acumulado = 0;
        return (
          <g
            key={m.periodo}
            onMouseMove={(e) =>
              onTooltip({
                x: e.clientX,
                y: e.clientY,
                contenido: (
                  <div>
                    <p className="mb-1 font-semibold capitalize">
                      {m.nombreMes} {m.anio} · {m.total}
                    </p>
                    {ESTADOS.filter((e2) => Number(m[e2.clave]) > 0).map((e2) => (
                      <p key={e2.clave} className="flex items-center justify-between gap-4">
                        <span className="flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: e2.color }} />
                          {e2.nombre}
                        </span>
                        <span className="tabular-nums">{m[e2.clave]}</span>
                      </p>
                    ))}
                  </div>
                ),
              })
            }
            onMouseLeave={() => onTooltip(null)}
          >
            <rect x={M.izq + i * banda} y={M.sup} width={banda} height={alto} fill="transparent" />
            {ESTADOS.map((e2, j) => {
              const v = Number(m[e2.clave]) || 0;
              if (!v) return null;
              const y1 = y(acumulado + v);
              const h = y(acumulado) - y1;
              acumulado += v;
              const esUltimo = ESTADOS.slice(j + 1).every((r) => !Number(m[r.clave]));
              return (
                <rect
                  key={e2.clave}
                  x={x}
                  y={y1}
                  width={barra}
                  height={Math.max(0, h - (esUltimo ? 0 : 1.5))}
                  rx={esUltimo ? 4 : 0}
                  fill={e2.color}
                />
              );
            })}
            <text
              x={M.izq + i * banda + banda / 2}
              y={H - 8}
              textAnchor="middle"
              fontSize={10}
              className="capitalize"
              style={{ fill: 'var(--grafico-texto)' }}
            >
              {m.nombreMes.slice(0, 3)}
              {meses.length > 1 && meses[0].anio !== meses[meses.length - 1].anio && i % 3 === 0 ? ` ${String(m.anio).slice(2)}` : ''}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/* Dona de estados */
function Dona({ resumen, onTooltip }: { resumen: Resumen; onTooltip: FijarTooltip }) {
  const total = ESTADOS.reduce((a, e) => a + (Number(resumen[e.clave]) || 0), 0);
  const R = 70;
  const C = 2 * Math.PI * R;
  let desplazamiento = 0;

  return (
    <div className="flex flex-col items-center gap-5">
      <svg viewBox="0 0 180 180" className="h-44 w-44" role="img" aria-label="Distribución por estado">
        <circle cx="90" cy="90" r={R} fill="none" strokeWidth={18} style={{ stroke: 'var(--grafico-pista)' }} />
        {total > 0 &&
          ESTADOS.map((e) => {
            const v = Number(resumen[e.clave]) || 0;
            if (!v) return null;
            const largo = (v / total) * C;
            const segmento = (
              <circle
                key={e.clave}
                cx="90"
                cy="90"
                r={R}
                fill="none"
                stroke={e.color}
                strokeWidth={18}
                strokeDasharray={`${Math.max(0, largo - 2)} ${C}`}
                strokeDashoffset={-desplazamiento}
                transform="rotate(-90 90 90)"
                className="cursor-pointer"
                onMouseMove={(ev) =>
                  onTooltip({
                    x: ev.clientX,
                    y: ev.clientY,
                    contenido: (
                      <span>
                        {e.nombre}: <b>{v}</b> ({pct(v, total)}%)
                      </span>
                    ),
                  })
                }
                onMouseLeave={() => onTooltip(null)}
              />
            );
            desplazamiento += largo;
            return segmento;
          })}
        <text x="90" y="88" textAnchor="middle" fontSize="28" fontWeight="700" style={{ fill: 'var(--grafico-titulo)' }}>
          {total}
        </text>
        <text x="90" y="108" textAnchor="middle" fontSize="11" style={{ fill: 'var(--grafico-texto)' }}>
          tickets
        </text>
      </svg>

      <ul className="grid w-full grid-cols-2 gap-x-4 gap-y-2">
        {ESTADOS.map((e) => {
          const v = Number(resumen[e.clave]) || 0;
          return (
            <li key={e.clave} className="flex items-center justify-between gap-2 text-sm">
              <span className="flex min-w-0 items-center gap-2 text-slate-600">
                <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: e.color }} />
                <span className="truncate">{e.nombre}</span>
              </span>
              <span className="font-semibold tabular-nums text-slate-900">{v}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function TarjetaTiempo({
  titulo,
  valor,
  detalle,
  ticket,
  color,
  onAbrir,
}: {
  titulo: string;
  valor: string;
  detalle?: string;
  ticket?: TicketTiempo | null;
  color: string;
  onAbrir?: (idTicket: number) => void;
}) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
      <p className="flex items-center gap-2 text-sm font-medium text-slate-500">
        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
        {titulo}
      </p>
      <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-slate-900">{valor}</p>
      {ticket ? (
        <button
          type="button"
          onClick={() => onAbrir?.(ticket.idTicket)}
          className="mt-2 block w-full truncate text-left text-xs text-slate-500 hover:text-[#1d4ed8]"
          title={ticket.titulo}
        >
          <span className="font-semibold text-[#1d4ed8]">{ticket.codigo}</span> · {ticket.titulo}
        </button>
      ) : (
        <p className="mt-2 text-xs text-slate-500">{detalle ?? 'Sin tickets resueltos en el período'}</p>
      )}
    </div>
  );
}

function Icono({ nombre }: { nombre: string }) {
  const p = {
    width: 18,
    height: 18,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };
  switch (nombre) {
    case 'bandeja':
      return (
        <svg {...p}>
          <path d="M22 12h-6l-2 3h-4l-2-3H2" />
          <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
        </svg>
      );
    case 'reloj':
      return (
        <svg {...p}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
      );
    case 'check':
      return (
        <svg {...p}>
          <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
          <path d="m22 4-10 10.01-3-3" />
        </svg>
      );
    case 'meta':
      return (
        <svg {...p}>
          <circle cx="12" cy="12" r="9" />
          <circle cx="12" cy="12" r="5" />
          <circle cx="12" cy="12" r="1" />
        </svg>
      );
    case 'usuario':
      return (
        <svg {...p}>
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
          <circle cx="12" cy="7" r="4" />
        </svg>
      );
    case 'rayo':
      return (
        <svg {...p}>
          <path d="M13 2 3 14h9l-1 8 10-12h-9z" />
        </svg>
      );
    case 'calendario':
      return (
        <svg {...p} width={16} height={16}>
          <rect x="3" y="4" width="18" height="18" rx="2" />
          <path d="M16 2v4M8 2v4M3 10h18" />
        </svg>
      );
    case 'descarga':
      return (
        <svg {...p} width={16} height={16}>
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <path d="m7 10 5 5 5-5" />
          <path d="M12 15V3" />
        </svg>
      );
    default:
      return null;
  }
}
