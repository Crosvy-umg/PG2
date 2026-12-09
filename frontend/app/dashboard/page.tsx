'use client';

import {
  MouseEvent as EventoMouse,
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { useRouter } from 'next/navigation';

import AppShell from '../../components/AppShell';

import { rutaCategoria } from '../../lib/categoria';
import { nombreSesion, nombreVisible } from '../../lib/nombreVisible';
import { claseFilaUrgente, clasePrioridad, enEspera, esAbiertoTicket, esVencido } from '../../lib/urgencia';

/* ================================================================== */
/* Tipos                                                              */
/* ================================================================== */

interface Perfil {
  sub: number;
  usuario: string;
  idRol: number;
  rol: string;
}

interface Ticket {
  idTicket: number;
  codigo: string;
  titulo: string;
  idEstado: number;
  idTecnico: number | null;
  idArea?: number;
  fechaCreacion: string;
  fechaActualizacion: string;
  fechaResolucion: string | null;
  fechaCierre: string | null;
  correoSolicitante?: string | null;
  origen?: string;
  solicitante?: { id: number; usuario: string } | null;
  tecnico?: { id: number; usuario: string } | null;
  area?: { idArea: number; nombre: string } | null;
  categoria?: {
    idCategoria: number;
    nombre: string;
    padre?: { nombre: string } | null;
  } | null;
  prioridad?: { idPrioridad: number; nombre: string } | null;
  estado?: { idEstado: number; nombre: string };
  fechaEscalado?: string | null;
  inicioPausa?: string | null;
}

type Bandeja = 'vencidos' | 'sinAsignar' | 'mios' | 'atrasados' | 'porConfirmar' | 'abiertos';

/* ================================================================== */
/* Constantes y utilidades                                            */
/* ================================================================== */

/* Paleta categórica validada (orden fijo). */
const ESTADOS = [
  { id: 1, nombre: 'Nuevo', color: '#2a78d6' },
  { id: 2, nombre: 'En revisión', color: '#eb6834' },
  { id: 3, nombre: 'En atención', color: '#1baf7a' },
  { id: 4, nombre: 'Pendiente', color: '#eda100' },
  { id: 7, nombre: 'Esperando usuario', color: '#7c3aed' },
  { id: 8, nombre: 'Esperando proveedor', color: '#0891b2' },
  { id: 5, nombre: 'Resuelto', color: '#e87ba4' },
  { id: 6, nombre: 'Cerrado', color: '#008300' },
];

const COLOR_CREADOS = '#2a78d6';
const COLOR_RESUELTOS = '#eb6834';

/* Rampa secuencial azul para antigüedad (claro → oscuro). */
const RAMPA_ANTIGUEDAD = ['#86b6ef', '#3987e5', '#1c5cab', '#1e3a8a'];

/* Abiertos: todo menos Resuelto (5) y Cerrado (6), incluidos los estados nuevos. */
const ABIERTOS = { includes: (idEstado: number) => esAbiertoTicket(idEstado) };
const MS_HORA = 60 * 60 * 1000;
const MS_DIA = 24 * MS_HORA;

const horasDesde = (fecha: string, ahora: number) =>
  (ahora - new Date(fecha).getTime()) / MS_HORA;

function textoAntiguedad(horas: number) {
  if (horas < 1) return `${Math.max(1, Math.round(horas * 60))} min`;
  if (horas < 24) return `${Math.round(horas)} h`;
  const dias = Math.floor(horas / 24);
  return `${dias} ${dias === 1 ? 'día' : 'días'}`;
}

function textoDuracion(horas: number | null) {
  if (horas === null) return '—';
  if (horas < 1) return `${Math.round(horas * 60)} min`;
  if (horas < 24) return `${horas.toFixed(1)} h`;
  return `${(horas / 24).toFixed(1)} d`;
}

const inicioDia = (t: number) => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

const nombreSolicitante = (t: Ticket) =>
  nombreVisible(t.solicitante) ?? t.correoSolicitante ?? 'Sin solicitante';

function iniciales(nombre: string) {
  const limpio = nombre.split('@')[0].replace(/[._-]+/g, ' ').trim();
  const partes = limpio.split(/\s+/).filter(Boolean);
  return ((partes[0]?.[0] ?? '') + (partes[1]?.[0] ?? partes[0]?.[1] ?? ''))
    .toUpperCase();
}

/* ================================================================== */
/* Piezas visuales                                                    */
/* ================================================================== */

interface EstadoTooltip {
  x: number;
  y: number;
  contenido: ReactNode;
}

function Tooltip({ datos }: { datos: EstadoTooltip | null }) {
  if (!datos) return null;
  return (
    <div
      role="tooltip"
      className="pointer-events-none fixed z-50 min-w-32 -translate-x-1/2 -translate-y-full rounded-lg bg-slate-900/95 px-3 py-2 text-xs text-white shadow-xl"
      style={{ left: datos.x, top: datos.y - 12 }}
    >
      {datos.contenido}
    </div>
  );
}

function Avatar({ nombre, tamano = 28 }: { nombre: string; tamano?: number }) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#1d4ed8] to-[#3987e5] font-semibold text-white"
      style={{ width: tamano, height: tamano, fontSize: tamano * 0.38 }}
      title={nombre}
    >
      {iniciales(nombre)}
    </span>
  );
}

function Icono({ nombre }: { nombre: string }) {
  const p = {
    width: 18,
    height: 18,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.9,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };
  switch (nombre) {
    case 'bandeja':
      return (
        <svg {...p}>
          <path d="M3 13h5l1.5 3h5L16 13h5" />
          <path d="M5 5h14l2 8v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-5z" />
        </svg>
      );
    case 'usuario':
      return (
        <svg {...p}>
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21a8 8 0 0 1 16 0" />
        </svg>
      );
    case 'alerta':
      return (
        <svg {...p}>
          <path d="M12 3 2 20h20z" />
          <path d="M12 10v4M12 17h.01" />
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
          <circle cx="12" cy="12" r="9" />
          <path d="m8 12 3 3 5-6" />
        </svg>
      );
    case 'sinasignar':
      return (
        <svg {...p}>
          <circle cx="10" cy="8" r="4" />
          <path d="M2 21a8 8 0 0 1 13-6.2M17 17h5" />
        </svg>
      );
    default:
      return null;
  }
}

/* Mini gráfica de línea (sin ejes) para las tarjetas. */
function Sparkline({ valores, color }: { valores: number[]; color: string }) {
  const max = Math.max(1, ...valores);
  const ancho = 100;
  const alto = 28;
  const paso = ancho / Math.max(1, valores.length - 1);
  const puntos = valores
    .map((v, i) => `${(i * paso).toFixed(1)},${(alto - (v / max) * (alto - 4) - 2).toFixed(1)}`)
    .join(' ');

  return (
    <svg
      viewBox={`0 0 ${ancho} ${alto}`}
      preserveAspectRatio="none"
      className="h-7 w-full"
      aria-hidden
    >
      <polyline
        points={puntos}
        fill="none"
        stroke={color}
        strokeWidth={2}
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

function TarjetaKpi({
  titulo,
  valor,
  icono,
  tono,
  detalle,
  serie,
  variacion,
  activa,
  onClick,
  alerta = false,
}: {
  alerta?: boolean;
  titulo: string;
  valor: string | number;
  icono: string;
  tono: 'azul' | 'rojo' | 'ambar' | 'verde' | 'gris';
  detalle?: string;
  serie?: number[];
  variacion?: { texto: string; bueno: boolean } | null;
  activa?: boolean;
  onClick?: () => void;
}) {
  const tonos = {
    azul: { fondo: 'bg-blue-50', texto: 'text-[#1d4ed8]', linea: '#1d4ed8' },
    rojo: { fondo: 'bg-red-50', texto: 'text-[#dc2626]', linea: '#dc2626' },
    ambar: { fondo: 'bg-amber-50', texto: 'text-amber-700', linea: '#c98500' },
    verde: { fondo: 'bg-emerald-50', texto: 'text-emerald-700', linea: '#0b8a5f' },
    gris: { fondo: 'bg-slate-100', texto: 'text-slate-600', linea: '#64748b' },
  }[tono];

  const Contenedor = onClick ? 'button' : 'div';

  return (
    <Contenedor
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`group relative flex flex-col overflow-hidden rounded-2xl border bg-white p-5 text-left transition ${
        onClick ? 'hover:-translate-y-0.5 hover:shadow-lg' : ''
      } ${
        alerta
          ? `border-red-300 bg-red-50 ${activa ? 'shadow-lg ring-2 ring-red-500' : 'shadow-sm ring-1 ring-red-200'}`
          : activa
            ? 'border-[#1d4ed8] shadow-lg ring-1 ring-[#1d4ed8]'
            : 'border-slate-200/80 shadow-sm'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${tonos.fondo} ${tonos.texto}`}>
          <Icono nombre={icono} />
        </span>
        {variacion && (
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
              variacion.bueno
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-red-50 text-red-700'
            }`}
          >
            {variacion.texto}
          </span>
        )}
      </div>
      <p className={`mt-4 text-[13px] font-medium ${alerta ? 'text-red-700' : 'text-slate-500'}`}>{titulo}</p>
      <p className={`mt-0.5 text-3xl font-bold tracking-tight tabular-nums ${alerta ? 'text-red-700' : 'text-slate-900'}`}>
        {valor}
      </p>
      {detalle && <p className={`mt-1 text-xs ${alerta ? 'text-red-600' : 'text-slate-500'}`}>{detalle}</p>}
      {serie && serie.length > 1 && (
        <div className="mt-3 -mb-1">
          <Sparkline valores={serie} color={tonos.linea} />
        </div>
      )}
    </Contenedor>
  );
}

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
      <div className="flex items-start justify-between gap-4">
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

function Leyenda({ items }: { items: { color: string; nombre: string; valor?: number | string }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs">
      {items.map((i) => (
        <li key={i.nombre} className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: i.color }} />
          <span className="text-slate-600">{i.nombre}</span>
          {i.valor !== undefined && (
            <span className="font-semibold text-slate-900 tabular-nums">{i.valor}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

/* ---------------- Tendencia (líneas con área) ---------------- */

function GraficaTendencia({
  dias,
}: {
  dias: { etiqueta: string; etiquetaLarga: string; creados: number; resueltos: number }[];
}) {
  const contenedor = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);

  const W = 600;
  const H = 200;
  const M = { izq: 28, der: 8, sup: 10, inf: 24 };
  const ancho = W - M.izq - M.der;
  const alto = H - M.sup - M.inf;

  const maxBruto = Math.max(1, ...dias.flatMap((d) => [d.creados, d.resueltos]));
  const paso = Math.max(1, Math.ceil(maxBruto / 4));
  const max = paso * 4;
  const x = (i: number) => M.izq + (i * ancho) / Math.max(1, dias.length - 1);
  const y = (v: number) => M.sup + alto - (v / max) * alto;

  const linea = (clave: 'creados' | 'resueltos') =>
    dias.map((d, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(d[clave]).toFixed(1)}`).join(' ');
  const area = (clave: 'creados' | 'resueltos') =>
    `${linea(clave)} L${x(dias.length - 1).toFixed(1)},${y(0)} L${x(0).toFixed(1)},${y(0)} Z`;

  function mover(e: EventoMouse<HTMLDivElement>) {
    const r = contenedor.current?.getBoundingClientRect();
    if (!r) return;
    const px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.round(((px - M.izq) / ancho) * (dias.length - 1));
    setHover(Math.min(dias.length - 1, Math.max(0, i)));
  }

  const d = hover !== null ? dias[hover] : null;

  return (
    <div className="relative" ref={contenedor} onMouseMove={mover} onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-56 w-full" role="img" aria-label="Tickets creados y resueltos por día">
        <defs>
          <linearGradient id="gradCreados" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={COLOR_CREADOS} stopOpacity="0.22" />
            <stop offset="100%" stopColor={COLOR_CREADOS} stopOpacity="0" />
          </linearGradient>
          <linearGradient id="gradResueltos" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={COLOR_RESUELTOS} stopOpacity="0.16" />
            <stop offset="100%" stopColor={COLOR_RESUELTOS} stopOpacity="0" />
          </linearGradient>
        </defs>

        {[0, 1, 2, 3, 4].map((k) => (
          <g key={k}>
            <line x1={M.izq} x2={W - M.der} y1={y(k * paso)} y2={y(k * paso)} strokeWidth={1} style={{ stroke: k === 0 ? 'var(--grafico-eje)' : 'var(--grafico-rejilla)' }} />
            <text x={M.izq - 6} y={y(k * paso) + 3} textAnchor="end" fontSize={10} style={{ fill: 'var(--grafico-texto)' }}>
              {k * paso}
            </text>
          </g>
        ))}

        {dias.map((dia, i) =>
          i % 5 === (dias.length - 1) % 5 ? (
            <text key={i} x={x(i)} y={H - 6} textAnchor="middle" fontSize={10} style={{ fill: 'var(--grafico-texto)' }}>
              {dia.etiqueta}
            </text>
          ) : null,
        )}

        <path d={area('creados')} fill="url(#gradCreados)" />
        <path d={area('resueltos')} fill="url(#gradResueltos)" />
        <path d={linea('creados')} fill="none" stroke={COLOR_CREADOS} strokeWidth={2} strokeLinejoin="round" />
        <path d={linea('resueltos')} fill="none" stroke={COLOR_RESUELTOS} strokeWidth={2} strokeLinejoin="round" />

        {hover !== null && d && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={M.sup} y2={y(0)} strokeDasharray="3 3" style={{ stroke: 'var(--grafico-texto)' }} />
            <circle cx={x(hover)} cy={y(d.creados)} r={4.5} fill={COLOR_CREADOS} strokeWidth={2} style={{ stroke: 'var(--grafico-fondo)' }} />
            <circle cx={x(hover)} cy={y(d.resueltos)} r={4.5} fill={COLOR_RESUELTOS} strokeWidth={2} style={{ stroke: 'var(--grafico-fondo)' }} />
          </g>
        )}
      </svg>

      {hover !== null && d && (
        <div
          className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-lg bg-slate-900/95 px-3 py-2 text-xs text-white shadow-xl"
          style={{ left: `${(x(hover) / W) * 100}%` }}
        >
          <p className="font-semibold capitalize">{d.etiquetaLarga}</p>
          <p className="mt-1 flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: COLOR_CREADOS }} />
            Creados <span className="ml-auto pl-3 font-semibold tabular-nums">{d.creados}</span>
          </p>
          <p className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: COLOR_RESUELTOS }} />
            Resueltos <span className="ml-auto pl-3 font-semibold tabular-nums">{d.resueltos}</span>
          </p>
        </div>
      )}
    </div>
  );
}

/* ---------------- Dona de estados ---------------- */

function DonaEstados({
  tickets,
  mostrarTooltip,
}: {
  tickets: Ticket[];
  mostrarTooltip: (t: EstadoTooltip | null) => void;
}) {
  const total = tickets.length;
  const conteos = ESTADOS.map((e) => ({
    ...e,
    cantidad: tickets.filter((t) => t.idEstado === e.id).length,
  }));

  const R = 70;
  const C = 2 * Math.PI * R;
  const visibles = conteos.filter((c) => c.cantidad > 0);
  const hueco = visibles.length > 1 ? 3 : 0;
  let acumulado = 0;

  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row lg:flex-col xl:flex-row">
      <div className="relative h-44 w-44 shrink-0">
        <svg viewBox="0 0 180 180" className="h-full w-full -rotate-90" role="img" aria-label="Tickets por estado">
          <circle cx="90" cy="90" r={R} fill="none" strokeWidth={18} style={{ stroke: 'var(--grafico-pista)' }} />
          {total > 0 &&
            visibles.map((c) => {
              const largo = (c.cantidad / total) * C;
              const segmento = (
                <circle
                  key={c.id}
                  cx="90"
                  cy="90"
                  r={R}
                  fill="none"
                  stroke={c.color}
                  strokeWidth={18}
                  strokeDasharray={`${Math.max(0, largo - hueco)} ${C}`}
                  strokeDashoffset={-acumulado}
                  className="cursor-default transition-opacity hover:opacity-80"
                  onMouseMove={(e) =>
                    mostrarTooltip({
                      x: e.clientX,
                      y: e.clientY,
                      contenido: (
                        <>
                          <span className="font-semibold">{c.nombre}</span>
                          <br />
                          {c.cantidad} tickets · {Math.round((c.cantidad / total) * 100)}%
                        </>
                      ),
                    })
                  }
                  onMouseLeave={() => mostrarTooltip(null)}
                />
              );
              acumulado += largo;
              return segmento;
            })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-3xl font-bold text-slate-900 tabular-nums">{total}</span>
          <span className="text-xs text-slate-500">tickets</span>
        </div>
      </div>

      <ul className="w-full space-y-2 text-sm">
        {conteos.map((c) => (
          <li key={c.id} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: c.color }} />
            <span className="text-slate-600">{c.nombre}</span>
            <span className="ml-auto font-semibold text-slate-900 tabular-nums">{c.cantidad}</span>
            <span className="w-10 text-right text-xs text-slate-400 tabular-nums">
              {total ? Math.round((c.cantidad / total) * 100) : 0}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------------- Antigüedad de abiertos ---------------- */

function Antiguedad({
  abiertos,
  ahora,
  mostrarTooltip,
}: {
  abiertos: Ticket[];
  ahora: number;
  mostrarTooltip: (t: EstadoTooltip | null) => void;
}) {
  const tramos = [
    { nombre: 'Menos de 24 h', min: 0, max: 24 },
    { nombre: '1 a 3 días', min: 24, max: 72 },
    { nombre: '3 a 7 días', min: 72, max: 168 },
    { nombre: 'Más de 7 días', min: 168, max: Infinity },
  ].map((t, i) => ({
    ...t,
    color: RAMPA_ANTIGUEDAD[i],
    cantidad: abiertos.filter((a) => {
      const h = horasDesde(a.fechaCreacion, ahora);
      return h >= t.min && h < t.max;
    }).length,
  }));

  const total = abiertos.length;

  return (
    <div>
      <div className="flex h-3 w-full gap-[2px] overflow-hidden rounded-full bg-slate-100">
        {total > 0 &&
          tramos
            .filter((t) => t.cantidad > 0)
            .map((t) => (
              <div
                key={t.nombre}
                className="h-full"
                style={{ width: `${(t.cantidad / total) * 100}%`, backgroundColor: t.color }}
                onMouseMove={(e) =>
                  mostrarTooltip({
                    x: e.clientX,
                    y: e.clientY,
                    contenido: (
                      <>
                        <span className="font-semibold">{t.nombre}</span>
                        <br />
                        {t.cantidad} abiertos
                      </>
                    ),
                  })
                }
                onMouseLeave={() => mostrarTooltip(null)}
              />
            ))}
      </div>
      <ul className="mt-4 grid grid-cols-2 gap-3">
        {tramos.map((t) => (
          <li key={t.nombre} className="rounded-xl bg-slate-50 px-3 py-2.5">
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: t.color }} />
              {t.nombre}
            </div>
            <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">{t.cantidad}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function InsigniaEstado({ idEstado, nombre }: { idEstado: number; nombre?: string }) {
  const e = ESTADOS.find((x) => x.id === idEstado);
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 ring-1 ring-inset ring-slate-200">
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: e?.color ?? '#94a3b8' }} />
      {nombre ?? e?.nombre ?? `Estado ${idEstado}`}
    </span>
  );
}

/* ================================================================== */
/* Página                                                             */
/* ================================================================== */

export default function DashboardPage() {
  const router = useRouter();

  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [todos, setTodos] = useState<Ticket[]>([]);
  const [cargando, setCargando] = useState(true);
  const [actualizando, setActualizando] = useState(false);
  const [ultimaActualizacion, setUltimaActualizacion] = useState(() => Date.now());
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [bandeja, setBandeja] = useState<Bandeja>('vencidos');
  const [filtroAgente, setFiltroAgente] = useState<string | null>(null);
  const [filtroArea, setFiltroArea] = useState<number | null>(null);
  const [busqueda, setBusqueda] = useState('');
  const [tomando, setTomando] = useState<number | null>(null);
  const [tooltip, setTooltip] = useState<EstadoTooltip | null>(null);

  const esAgente = !!perfil && [2, 6, 7].includes(Number(perfil.idRol));
  const esAdministrativo = !!perfil && [6, 7].includes(Number(perfil.idRol));

  const cargar = useCallback(
    async (silencioso = false) => {
      const token = localStorage.getItem('access_token');
      if (!token) {
        router.replace('/');
        return;
      }
      if (silencioso) setActualizando(true);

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
        const p: Perfil = data.usuario && typeof data.usuario === 'object' ? data.usuario : data;
        setPerfil(p);

        const agente = [2, 6, 7].includes(Number(p.idRol));
        const rt = await fetch(
          `${process.env.NEXT_PUBLIC_API_URL}/tickets${agente ? '' : '/mis-tickets'}`,
          { headers: { Authorization: `Bearer ${token}` } },
        );
        if (rt.status === 401) {
          localStorage.removeItem('access_token');
          router.replace('/');
          return;
        }
        if (!rt.ok) {
          setError('No fue posible cargar los tickets.');
          return;
        }
        setTodos(await rt.json());
        setUltimaActualizacion(Date.now());
        setError('');
      } catch {
        setError('No fue posible conectar con el servidor.');
      } finally {
        setCargando(false);
        setActualizando(false);
      }
    },
    [router],
  );

  useEffect(() => {
    cargar();
  }, [cargar]);

  useEffect(() => {
    const intervalo = setInterval(() => cargar(true), 60 * 1000);
    return () => clearInterval(intervalo);
  }, [cargar]);

  const ahora = ultimaActualizacion;

  /* Áreas disponibles (de los tickets). */
  const areas = useMemo(() => {
    const mapa = new Map<number, { idArea: number; nombre: string; abiertos: number }>();
    for (const t of todos) {
      const id = t.area?.idArea ?? t.idArea;
      if (!id) continue;
      const a = mapa.get(id) ?? { idArea: id, nombre: t.area?.nombre ?? `Área ${id}`, abiertos: 0 };
      if (ABIERTOS.includes(t.idEstado)) a.abiertos++;
      mapa.set(id, a);
    }
    return [...mapa.values()].sort((a, b) => a.idArea - b.idArea);
  }, [todos]);

  const tickets = useMemo(
    () =>
      filtroArea
        ? todos.filter((t) => (t.area?.idArea ?? t.idArea) === filtroArea)
        : todos,
    [todos, filtroArea],
  );

  const datos = useMemo(() => {
    const abiertos = tickets.filter((t) => ABIERTOS.includes(t.idEstado));
    const sinAsignar = abiertos.filter((t) => t.idTecnico === null);
    const mios = abiertos.filter((t) => t.idTecnico === perfil?.sub);
    /* Más de 3 horas: superó 3 horas hábiles (sin contar estados de espera). */
    const vencidos = abiertos.filter((t) => esVencido(t));
    /* Atrasado: lleva más de 1 día abierto y no está en espera. */
    const esAtrasado = (t: Ticket) => !enEspera(t) && ahora - new Date(t.fechaCreacion).getTime() > MS_DIA;
    const atrasados = abiertos.filter(esAtrasado);
    const porConfirmar = tickets.filter((t) => t.idEstado === 5);

    /* Serie diaria de 30 días. */
    const hoy = inicioDia(ahora);
    const dias = Array.from({ length: 30 }, (_, i) => {
      const inicio = hoy - (29 - i) * MS_DIA;
      const fecha = new Date(inicio);
      return {
        inicio,
        etiqueta: fecha.toLocaleDateString('es-GT', { day: '2-digit', month: 'short' }),
        etiquetaLarga: fecha.toLocaleDateString('es-GT', { weekday: 'long', day: 'numeric', month: 'long' }),
        creados: 0,
        resueltos: 0,
      };
    });
    for (const t of tickets) {
      const ic = Math.floor((inicioDia(new Date(t.fechaCreacion).getTime()) - dias[0].inicio) / MS_DIA);
      if (ic >= 0 && ic < 30) dias[ic].creados++;
      if (t.fechaResolucion) {
        const ir = Math.floor((inicioDia(new Date(t.fechaResolucion).getTime()) - dias[0].inicio) / MS_DIA);
        if (ir >= 0 && ir < 30) dias[ir].resueltos++;
      }
    }

    const ultimos = (n: number, clave: 'creados' | 'resueltos', desfase = 0) =>
      dias.slice(30 - n - desfase, 30 - desfase).reduce((s, d) => s + d[clave], 0);

    const creados7 = ultimos(7, 'creados');
    const creadosPrev = ultimos(7, 'creados', 7);
    const resueltos7 = ultimos(7, 'resueltos');
    const resueltosPrev = ultimos(7, 'resueltos', 7);

    const variacion = (actual: number, previo: number, masEsBueno: boolean) => {
      if (previo === 0 && actual === 0) return null;
      if (previo === 0) return { texto: 'nuevo', bueno: masEsBueno };
      const pct = Math.round(((actual - previo) / previo) * 100);
      return {
        texto: `${pct > 0 ? '▲' : pct < 0 ? '▼' : ''} ${Math.abs(pct)}% vs. sem. ant.`,
        bueno: masEsBueno ? pct >= 0 : pct <= 0,
      };
    };


    /* Carga por responsable con desglose por estado. */
    const agentes = new Map<string, { nombre: string; porEstado: Record<number, number>; total: number }>();
    for (const t of abiertos) {
      const nombre = nombreVisible(t.tecnico) ?? 'Sin asignar';
      const a = agentes.get(nombre) ?? { nombre, porEstado: {}, total: 0 };
      a.porEstado[t.idEstado] = (a.porEstado[t.idEstado] ?? 0) + 1;
      a.total++;
      agentes.set(nombre, a);
    }
    const carga = [...agentes.values()].sort((a, b) =>
      a.nombre === 'Sin asignar' ? -1 : b.nombre === 'Sin asignar' ? 1 : b.total - a.total,
    );

    /* Resumen por área (sobre todos los tickets, no filtrado). */
    const porArea = areas.map((ar) => {
      const delArea = todos.filter((t) => (t.area?.idArea ?? t.idArea) === ar.idArea);
      const ab = delArea.filter((t) => ABIERTOS.includes(t.idEstado));
      const res30 = delArea.filter(
        (t) => t.fechaResolucion && new Date(t.fechaResolucion).getTime() >= ahora - 30 * MS_DIA,
      );
      const horas = res30
        .map((t) => (new Date(t.fechaResolucion as string).getTime() - new Date(t.fechaCreacion).getTime()) / MS_HORA)
        .filter((h) => h >= 0);
      const cerradosOResueltos = delArea.filter((t) => t.idEstado >= 5).length;
      return {
        ...ar,
        total: delArea.length,
        abiertos: ab.length,
        sinAsignar: ab.filter((t) => t.idTecnico === null).length,
        atrasados: ab.filter(esAtrasado).length,
        promedio: horas.length ? horas.reduce((s, h) => s + h, 0) / horas.length : null,
        avance: delArea.length ? cerradosOResueltos / delArea.length : 0,
      };
    });

    /* Actividad reciente. */
    const recientes = [...tickets]
      .sort((a, b) => new Date(b.fechaActualizacion).getTime() - new Date(a.fechaActualizacion).getTime())
      .slice(0, 6);

    return {
      vencidos,
      abiertos,
      sinAsignar,
      mios,
      atrasados,
      porConfirmar,
      dias,
      creados7,
      resueltos7,
      varCreados: variacion(creados7, creadosPrev, false),
      varResueltos: variacion(resueltos7, resueltosPrev, true),
      serieCreados: dias.slice(-14).map((d) => d.creados),
      serieResueltos: dias.slice(-14).map((d) => d.resueltos),
      carga,
      porArea,
      recientes,
    };
  }, [tickets, todos, areas, perfil, ahora]);

  const listaBandeja = useMemo(() => {
    const base: Record<Bandeja, Ticket[]> = {
      vencidos: datos.vencidos,
      sinAsignar: datos.sinAsignar,
      mios: datos.mios,
      atrasados: datos.atrasados,
      porConfirmar: datos.porConfirmar,
      abiertos: datos.abiertos,
    };
    let lista = base[bandeja];
    if (filtroAgente) lista = lista.filter((t) => (nombreVisible(t.tecnico) ?? 'Sin asignar') === filtroAgente);
    const texto = busqueda.trim().toLowerCase();
    if (texto) {
      lista = lista.filter((t) =>
        [t.codigo, t.titulo, nombreSolicitante(t), rutaCategoria(t), nombreVisible(t.tecnico)]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(texto)),
      );
    }
    return [...lista].sort((a, b) => new Date(a.fechaCreacion).getTime() - new Date(b.fechaCreacion).getTime());
  }, [datos, bandeja, filtroAgente, busqueda]);

  function irABandeja(nueva: Bandeja, agente: string | null = null) {
    setBandeja(nueva);
    setFiltroAgente(agente);
    document.getElementById('bandeja')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function tomarTicket(ticket: Ticket) {
    const token = localStorage.getItem('access_token');
    if (!token) return;
    setTomando(ticket.idTicket);
    setAviso('');
    setError('');
    try {
      const r = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/tickets/${ticket.idTicket}/asignarme`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!r.ok) {
        const data = await r.json().catch(() => null);
        setError(Array.isArray(data?.message) ? data.message.join(', ') : data?.message ?? 'No fue posible tomar el ticket.');
        return;
      }
      setAviso(`Ahora usted es responsable de ${ticket.codigo}.`);
      await cargar(true);
    } catch {
      setError('No fue posible conectar con el servidor.');
    } finally {
      setTomando(null);
    }
  }

  if (cargando) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f4f6f9]">
        <div className="flex items-center gap-3 text-slate-500">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-slate-300 border-t-[#1d4ed8]" />
          Cargando panel...
        </div>
      </main>
    );
  }

  if (!perfil) return null;

  const hora = new Date(ultimaActualizacion).toLocaleTimeString('es-GT', { hour: '2-digit', minute: '2-digit' });
  const fechaHoy = new Date(ahora).toLocaleDateString('es-GT', { weekday: 'long', day: 'numeric', month: 'long' });
  const saludo = (() => {
    const h = new Date(ahora).getHours();
    return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
  })();

  /* -------------------- Vista del solicitante -------------------- */

  if (!esAgente) {
    return (
      <AppShell perfil={perfil}>
        <section className="mx-auto max-w-6xl px-4 py-5 sm:px-6 sm:py-8 lg:px-8">
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#1d4ed8] via-[#1e40af] to-[#1e3a8a] px-5 py-6 sm:rounded-3xl sm:px-8 sm:py-8 text-white shadow-lg">
            <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/5" />
            <p className="text-sm capitalize text-blue-100">{fechaHoy}</p>
            <h1 className="mt-1 text-2xl font-bold sm:text-3xl">{saludo}, {nombreSesion() ?? perfil.usuario}</h1>
            <p className="mt-2 text-blue-100">Aquí puede seguir el avance de sus solicitudes.</p>
            <button
              type="button"
              onClick={() => router.push('/tickets/nuevo')}
              className="mt-6 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-[#1d4ed8] shadow transition hover:bg-blue-50"
            >
              + Crear nuevo ticket
            </button>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            <TarjetaKpi titulo="En proceso" valor={datos.abiertos.length} icono="bandeja" tono="azul" detalle="El equipo los está atendiendo" />
            <TarjetaKpi titulo="Esperan su confirmación" valor={datos.porConfirmar.length} icono="check" tono="rojo" detalle="Revise la solución y confirme" />
            <TarjetaKpi titulo="Cerrados" valor={tickets.filter((t) => t.idEstado === 6).length} icono="reloj" tono="gris" />
          </div>

          <Panel titulo="Mis tickets" subtitulo="Los más recientes primero" className="mt-6">
            {tickets.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">Aún no ha creado tickets.</p>
            ) : (
              <ul className="-mx-2 divide-y divide-slate-100">
                {tickets.slice(0, 10).map((t) => (
                  <li key={t.idTicket}>
                    <button
                      type="button"
                      onClick={() => router.push(`/tickets/${t.idTicket}`)}
                      className="flex w-full flex-wrap items-center gap-4 rounded-lg px-2 py-3 text-left transition hover:bg-slate-50"
                    >
                      <span className="w-20 font-semibold text-[#1d4ed8]">{t.codigo}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium text-slate-900">{t.titulo}</span>
                        <span className="block truncate text-xs text-slate-500">{rutaCategoria(t)}</span>
                      </span>
                      <InsigniaEstado idEstado={t.idEstado} nombre={t.estado?.nombre} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </section>
      </AppShell>
    );
  }

  /* -------------------- Vista de agentes -------------------- */

  const pestanas: { id: Bandeja; nombre: string; cantidad: number }[] = [
    { id: 'vencidos', nombre: 'Más de 3 horas', cantidad: datos.vencidos.length },
    { id: 'sinAsignar', nombre: 'Sin asignar', cantidad: datos.sinAsignar.length },
    { id: 'mios', nombre: 'Mis tickets', cantidad: datos.mios.length },
    { id: 'atrasados', nombre: 'Atrasados', cantidad: datos.atrasados.length },
    { id: 'porConfirmar', nombre: 'Por confirmar', cantidad: datos.porConfirmar.length },
    { id: 'abiertos', nombre: 'Todos abiertos', cantidad: datos.abiertos.length },
  ];

  const maxCarga = Math.max(1, ...datos.carga.map((c) => c.total));

  return (
    <AppShell perfil={perfil}>
      <Tooltip datos={tooltip} />

      <section className="mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-8 lg:px-8">
        {/* ---------- Encabezado ---------- */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#1d4ed8] via-[#1e40af] to-[#1e3a8a] px-5 py-6 sm:rounded-3xl sm:px-8 sm:py-7 text-white shadow-lg">
          <div className="absolute -right-20 -top-24 h-72 w-72 rounded-full bg-white/5" />
          <div className="absolute -bottom-28 right-40 h-56 w-56 rounded-full bg-white/5" />

          <div className="relative flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="text-sm capitalize text-blue-100">{fechaHoy}</p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
                {saludo}, {nombreSesion() ?? perfil.usuario}
              </h1>
              <p className="mt-2 flex items-center gap-2 text-sm text-blue-100">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-300 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                </span>
                En vivo · actualizado {hora}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => cargar(true)}
                disabled={actualizando}
                className="rounded-xl bg-white/10 px-4 py-2.5 text-sm font-semibold text-white ring-1 ring-white/20 backdrop-blur transition hover:bg-white/20 disabled:opacity-60"
              >
                {actualizando ? 'Actualizando…' : 'Actualizar'}
              </button>
              <button
                type="button"
                onClick={() => router.push('/tickets/todos')}
                className="rounded-xl bg-white/10 px-4 py-2.5 text-sm font-semibold text-white ring-1 ring-white/20 backdrop-blur transition hover:bg-white/20"
              >
                Todos los tickets
              </button>
              <button
                type="button"
                onClick={() => router.push('/tickets/nuevo')}
                className="rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#1d4ed8] shadow transition hover:bg-blue-50"
              >
                + Crear ticket
              </button>
            </div>
          </div>

          {/* Filtro por área */}
          {areas.length > 0 && (
            <div className="relative -mx-5 mt-6 flex gap-2 overflow-x-auto px-5 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
              {[{ idArea: 0, nombre: 'Todas las áreas', abiertos: todos.filter((t) => ABIERTOS.includes(t.idEstado)).length }, ...areas].map((a) => {
                const activa = (filtroArea ?? 0) === a.idArea;
                return (
                  <button
                    key={a.idArea}
                    type="button"
                    onClick={() => {
                      setFiltroArea(a.idArea || null);
                      setFiltroAgente(null);
                    }}
                    className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                      activa ? 'bg-white text-[#1d4ed8] shadow' : 'bg-white/10 text-white ring-1 ring-white/20 hover:bg-white/20'
                    }`}
                  >
                    {a.nombre}
                    <span className={`ml-1.5 tabular-nums ${activa ? 'text-slate-400' : 'text-blue-200'}`}>{a.abiertos}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {(error || aviso) && (
          <div
            className={`mt-6 rounded-xl px-4 py-3 text-sm font-medium ${
              error ? 'border border-red-100 bg-red-50 text-red-700' : 'border border-emerald-200 bg-emerald-50 text-emerald-800'
            }`}
          >
            {error || aviso}
          </div>
        )}

        {/* ---------- Indicadores ---------- */}
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <TarjetaKpi
            titulo="Más de 3 horas"
            valor={datos.vencidos.length}
            icono="alerta"
            tono="rojo"
            alerta
            detalle="Abiertos con más de 3 horas hábiles"
            activa={bandeja === 'vencidos'}
            onClick={() => irABandeja('vencidos')}
          />
          <TarjetaKpi
            titulo="Abiertos"
            valor={datos.abiertos.length}
            icono="bandeja"
            tono="azul"
            detalle={`Sin resolver · ${datos.creados7} creados en 7 días`}
            serie={datos.serieCreados}
            variacion={datos.varCreados}
            activa={bandeja === 'abiertos'}
            onClick={() => irABandeja('abiertos')}
          />
          <TarjetaKpi
            titulo="Atrasados"
            valor={datos.atrasados.length}
            icono="reloj"
            tono="ambar"
            detalle="Abiertos hace más de 1 día"
            activa={bandeja === 'atrasados'}
            onClick={() => irABandeja('atrasados')}
          />
          <TarjetaKpi
            titulo="Mis tickets"
            valor={datos.mios.length}
            icono="usuario"
            tono="azul"
            detalle="Abiertos a mi cargo"
            activa={bandeja === 'mios'}
            onClick={() => irABandeja('mios')}
          />
          <TarjetaKpi
            titulo="Sin asignar"
            valor={datos.sinAsignar.length}
            icono="sinasignar"
            tono="rojo"
            detalle="Esperan que alguien los tome"
            activa={bandeja === 'sinAsignar'}
            onClick={() => irABandeja('sinAsignar')}
          />
          <TarjetaKpi
            titulo="Resueltos (7 días)"
            valor={datos.resueltos7}
            icono="check"
            tono="verde"
            detalle={`${datos.porConfirmar.length} esperan confirmación`}
            serie={datos.serieResueltos}
            variacion={datos.varResueltos}
            activa={bandeja === 'porConfirmar'}
            onClick={() => irABandeja('porConfirmar')}
          />
        </div>

        {/* ---------- Tendencia + estados ---------- */}
        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <Panel
            titulo="Flujo de tickets"
            subtitulo="Creados vs. resueltos · últimos 30 días"
            className="lg:col-span-2"
            accion={
              <Leyenda
                items={[
                  { color: COLOR_CREADOS, nombre: 'Creados', valor: datos.dias.reduce((s, d) => s + d.creados, 0) },
                  { color: COLOR_RESUELTOS, nombre: 'Resueltos', valor: datos.dias.reduce((s, d) => s + d.resueltos, 0) },
                ]}
              />
            }
          >
            <GraficaTendencia dias={datos.dias} />
          </Panel>

          <Panel titulo="Tickets por estado" subtitulo={filtroArea ? 'Área seleccionada' : 'Todas las áreas'}>
            <DonaEstados tickets={tickets} mostrarTooltip={setTooltip} />
          </Panel>
        </div>

        {/* ---------- Áreas ---------- */}
        {!filtroArea && datos.porArea.length > 0 && (
          <div className="mt-6">
            <h2 className="mb-3 text-base font-semibold text-slate-900">Rendimiento por área</h2>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {datos.porArea.map((a) => (
                <button
                  key={a.idArea}
                  type="button"
                  onClick={() => setFiltroArea(a.idArea)}
                  className="group rounded-2xl border border-slate-200/80 bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg"
                >
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-slate-900">{a.nombre}</p>
                    <span className="text-xs font-semibold text-[#1d4ed8] opacity-0 transition group-hover:opacity-100">Ver →</span>
                  </div>
                  <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                    <div>
                      <p className="text-2xl font-bold text-slate-900 tabular-nums">{a.abiertos}</p>
                      <p className="text-[11px] text-slate-500">abiertos</p>
                    </div>
                    <div>
                      <p className={`text-2xl font-bold tabular-nums ${a.sinAsignar ? 'text-[#dc2626]' : 'text-slate-900'}`}>{a.sinAsignar}</p>
                      <p className="text-[11px] text-slate-500">sin asignar</p>
                    </div>
                    <div>
                      <p className={`text-2xl font-bold tabular-nums ${a.atrasados ? 'text-amber-600' : 'text-slate-900'}`}>{a.atrasados}</p>
                      <p className="text-[11px] text-slate-500">atrasados</p>
                    </div>
                  </div>
                  <div className="mt-4">
                    <div className="flex justify-between text-[11px] text-slate-500">
                      <span>Resueltos o cerrados</span>
                      <span className="font-semibold text-slate-700 tabular-nums">{Math.round(a.avance * 100)}%</span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-[#1d4ed8]" style={{ width: `${a.avance * 100}%` }} />
                    </div>
                    <p className="mt-2 text-[11px] text-slate-500">
                      Resolución promedio: <span className="font-semibold text-slate-700">{textoDuracion(a.promedio)}</span> · {a.total} tickets
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ---------- Carga, antigüedad, actividad ---------- */}
        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <Panel
            titulo="Carga por responsable"
            subtitulo="Tickets abiertos por estado · clic para filtrar"
            accion={<Leyenda items={ESTADOS.filter((e) => e.id !== 5 && e.id !== 6).map((e) => ({ color: e.color, nombre: e.nombre }))} />}
            className="lg:col-span-2"
          >
            {datos.carga.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">No hay tickets abiertos.</p>
            ) : (
              <ul className="space-y-3">
                {datos.carga.map((a) => (
                  <li key={a.nombre}>
                    <button
                      type="button"
                      onClick={() => irABandeja('abiertos', a.nombre)}
                      className="grid w-full grid-cols-[minmax(0,7.5rem)_1fr_2rem] sm:grid-cols-[minmax(0,11rem)_1fr_2rem] items-center gap-3 rounded-lg px-1 py-0.5 text-left text-sm transition hover:bg-slate-50"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        {a.nombre === 'Sin asignar' ? (
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-dashed border-red-300 text-red-400">?</span>
                        ) : (
                          <Avatar nombre={a.nombre} />
                        )}
                        <span className={`truncate ${a.nombre === 'Sin asignar' ? 'font-semibold text-[#dc2626]' : 'text-slate-700'}`}>{a.nombre}</span>
                      </span>
                      <span className="flex h-3 gap-[2px]" style={{ width: `${(a.total / maxCarga) * 100}%` }}>
                        {ESTADOS.filter((e) => e.id !== 5 && e.id !== 6).map((e) =>
                          a.porEstado[e.id] ? (
                            <span
                              key={e.id}
                              className="h-full first:rounded-l last:rounded-r"
                              style={{ flexGrow: a.porEstado[e.id], backgroundColor: e.color }}
                              onMouseMove={(ev) =>
                                setTooltip({
                                  x: ev.clientX,
                                  y: ev.clientY,
                                  contenido: (
                                    <>
                                      <span className="font-semibold">{a.nombre}</span>
                                      <br />
                                      {e.nombre}: {a.porEstado[e.id]}
                                    </>
                                  ),
                                })
                              }
                              onMouseLeave={() => setTooltip(null)}
                            />
                          ) : null,
                        )}
                      </span>
                      <span className="text-right font-semibold text-slate-900 tabular-nums">{a.total}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel titulo="Antigüedad de abiertos" subtitulo="Tiempo desde que se creó el ticket">
            <Antiguedad abiertos={datos.abiertos} ahora={ahora} mostrarTooltip={setTooltip} />
          </Panel>
        </div>

        {/* ---------- Bandeja + actividad ---------- */}
        <div className="mt-6 grid gap-6 xl:grid-cols-4">
          <div id="bandeja" className="scroll-mt-24 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm xl:col-span-3">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 pt-4 sm:px-6 sm:pt-5">
              <div className="-mx-4 flex w-[calc(100%+2rem)] gap-1 overflow-x-auto px-4 sm:mx-0 sm:w-auto sm:flex-wrap sm:px-0">
                {pestanas.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setBandeja(p.id);
                      setFiltroAgente(null);
                    }}
                    className={`-mb-px shrink-0 whitespace-nowrap border-b-2 px-3 pb-3 text-sm font-semibold transition ${
                      bandeja === p.id ? 'border-[#1d4ed8] text-[#1d4ed8]' : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {p.nombre}
                    <span
                      className={`ml-2 rounded-full px-2 py-0.5 text-xs tabular-nums ${
                        bandeja === p.id ? 'bg-[#1d4ed8] text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {p.cantidad}
                    </span>
                  </button>
                ))}
              </div>
              <div className="relative mb-3 w-full sm:w-72">
                <svg className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-3.5-3.5" />
                </svg>
                <input
                  type="search"
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  placeholder="Buscar ticket, solicitante, área…"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm outline-none transition focus:border-[#1d4ed8] focus:bg-white focus:ring-2 focus:ring-blue-100"
                />
              </div>
            </div>

            {filtroAgente && (
              <div className="flex items-center gap-2 border-b border-slate-100 bg-blue-50 px-6 py-2 text-sm text-[#1d4ed8]">
                Responsable: <strong>{filtroAgente}</strong>
                <button type="button" onClick={() => setFiltroAgente(null)} className="ml-2 text-xs font-semibold underline">
                  Quitar filtro
                </button>
              </div>
            )}

            {listaBandeja.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <p className="text-sm font-medium text-slate-700">Todo al día</p>
                <p className="mt-1 text-xs text-slate-500">No hay tickets en esta bandeja.</p>
              </div>
            ) : (
              <div className="max-h-[560px] overflow-auto">
                <table className="w-full min-w-[720px] text-sm">
                  <thead className="sticky top-0 z-[1] bg-slate-50/95 text-left text-[11px] uppercase tracking-wider text-slate-500 backdrop-blur">
                    <tr>
                      <th className="px-6 py-3 font-semibold">Ticket</th>
                      <th className="px-4 py-3 font-semibold">Solicitante</th>
                      <th className="px-4 py-3 font-semibold">Estado</th>
                      <th className="px-4 py-3 font-semibold">Responsable</th>
                      <th className="px-4 py-3 text-right font-semibold">Espera</th>
                      <th className="px-6 py-3" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {listaBandeja.map((t) => {
                      const horas = horasDesde(t.fechaCreacion, ahora);
                      const atrasado = esVencido(t);
                      return (
                        <tr key={t.idTicket} onClick={() => router.push(`/tickets/${t.idTicket}`)} className={`cursor-pointer transition hover:bg-slate-50/80 ${claseFilaUrgente(t)}`}>
                          <td className="max-w-sm px-6 py-3">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-[#1d4ed8]">{t.codigo}</span>
                              {t.prioridad && (
                                <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${clasePrioridad(t)}`}>{t.prioridad.nombre}</span>
                              )}
                              {t.origen === 'Portal público' && (
                                <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-[#1d4ed8]">Portal</span>
                              )}
                            </div>
                            <p className="truncate font-medium text-slate-900">{t.titulo}</p>
                            <p className="truncate text-xs text-slate-500">{rutaCategoria(t)}</p>
                          </td>
                          <td className="max-w-[12rem] truncate px-4 py-3 text-slate-600">{nombreSolicitante(t)}</td>
                          <td className="px-4 py-3">
                            <InsigniaEstado idEstado={t.idEstado} nombre={t.estado?.nombre} />
                          </td>
                          <td className="px-4 py-3">
                            {t.tecnico ? (
                              <span className="flex items-center gap-2 text-slate-700">
                                <Avatar nombre={nombreVisible(t.tecnico) ?? ''} tamano={24} />
                                <span className="truncate">{nombreVisible(t.tecnico)}</span>
                              </span>
                            ) : (
                              <span className="text-xs font-semibold text-[#dc2626]">Sin asignar</span>
                            )}
                          </td>
                          <td
                            className={`whitespace-nowrap px-4 py-3 text-right tabular-nums ${atrasado ? 'font-semibold text-red-700' : 'text-slate-500'}`}
                            title={new Date(t.fechaCreacion).toLocaleString('es-GT')}
                          >
                            {atrasado && (
                              <span className="mr-1 inline-block rounded bg-red-600 px-1 text-[10px] font-semibold uppercase text-white">Vencido</span>
                            )}
                            {textoAntiguedad(horas)}
                          </td>
                          <td className="px-6 py-3 text-right">
                            {ABIERTOS.includes(t.idEstado) && t.idTecnico !== perfil.sub && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  tomarTicket(t);
                                }}
                                disabled={tomando === t.idTicket}
                                className="whitespace-nowrap rounded-lg bg-[#1d4ed8] px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-900 disabled:bg-slate-400"
                              >
                                {tomando === t.idTicket ? 'Tomando…' : 'Tomar'}
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <Panel titulo="Actividad reciente" subtitulo="Últimos tickets con cambios">
            {datos.recientes.length === 0 ? (
              <p className="text-sm text-slate-500">Sin actividad.</p>
            ) : (
              <ol className="relative space-y-4 border-l border-slate-200 pl-5">
                {datos.recientes.map((t) => {
                  const e = ESTADOS.find((x) => x.id === t.idEstado);
                  return (
                    <li key={t.idTicket} className="relative">
                      <span
                        className="absolute -left-[26px] top-1 h-3 w-3 rounded-full ring-4 ring-white"
                        style={{ backgroundColor: e?.color ?? '#94a3b8' }}
                      />
                      <button type="button" onClick={() => router.push(`/tickets/${t.idTicket}`)} className="text-left">
                        <p className="text-sm font-medium text-slate-900 hover:text-[#1d4ed8]">
                          {t.codigo} · {t.estado?.nombre ?? e?.nombre}
                        </p>
                        <p className="line-clamp-1 text-xs text-slate-500">{t.titulo}</p>
                        <p className="mt-0.5 text-[11px] text-slate-400">hace {textoAntiguedad(horasDesde(t.fechaActualizacion, ahora))}</p>
                      </button>
                    </li>
                  );
                })}
              </ol>
            )}
          </Panel>
        </div>

        {esAdministrativo && (
          <div className="mt-6 flex justify-end">
            <button
              type="button"
              onClick={() => router.push('/analitica')}
              className="text-sm font-semibold text-[#1d4ed8] hover:underline"
            >
              Ver analítica e informes →
            </button>
          </div>
        )}
      </section>
    </AppShell>
  );
}
