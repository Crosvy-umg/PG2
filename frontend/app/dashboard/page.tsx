'use client';

import {
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';

import { useRouter } from 'next/navigation';

import AppShell from '../../components/AppShell';

interface Perfil {
  sub: number;
  usuario: string;
  idRol: number;
  rol: string;
  iat?: number;
  exp?: number;
}

interface Ticket {
  idTicket: number;
  codigo: string;
  titulo: string;
  idEstado: number;
  idTecnico: number | null;
  fechaCreacion: string;
  fechaActualizacion: string;
  fechaResolucion: string | null;
  fechaCierre: string | null;
  correoSolicitante?: string | null;
  origen?: string;
  solicitante?: { id: number; usuario: string } | null;
  tecnico?: { id: number; usuario: string } | null;
  categoria?: { idCategoria: number; nombre: string } | null;
  prioridad?: { idPrioridad: number; nombre: string } | null;
  estado?: { idEstado: number; nombre: string };
}

type Bandeja =
  | 'sinAsignar'
  | 'mios'
  | 'atrasados'
  | 'porConfirmar'
  | 'abiertos';

/*
 * Colores por estado: paleta categórica validada
 * (orden fijo, nunca se recicla).
 */
const ESTADOS: { id: number; nombre: string; color: string }[] = [
  { id: 1, nombre: 'Nuevo', color: '#2a78d6' },
  { id: 2, nombre: 'En revisión', color: '#eb6834' },
  { id: 3, nombre: 'En atención', color: '#1baf7a' },
  { id: 4, nombre: 'Pendiente', color: '#eda100' },
  { id: 5, nombre: 'Resuelto', color: '#e87ba4' },
  { id: 6, nombre: 'Cerrado', color: '#008300' },
];

const COLOR_CREADOS = '#2a78d6';
const COLOR_RESUELTOS = '#eb6834';
const COLOR_BARRA = '#2a78d6';

const ABIERTOS = [1, 2, 3, 4];
const HORAS_ATRASO = 72;
const MS_HORA = 60 * 60 * 1000;

function horasDesde(fecha: string, ahora: number) {
  return (ahora - new Date(fecha).getTime()) / MS_HORA;
}

function textoAntiguedad(horas: number) {
  if (horas < 1) return `${Math.max(1, Math.round(horas * 60))} min`;
  if (horas < 24) return `${Math.round(horas)} h`;
  const dias = Math.floor(horas / 24);
  return `${dias} ${dias === 1 ? 'día' : 'días'}`;
}

function textoDuracion(horas: number | null) {
  if (horas === null) return '—';
  if (horas < 24) return `${horas.toFixed(1)} h`;
  return `${(horas / 24).toFixed(1)} días`;
}

function claveDia(fecha: Date) {
  return `${fecha.getFullYear()}-${fecha.getMonth()}-${fecha.getDate()}`;
}

function nombreSolicitante(ticket: Ticket) {
  return (
    ticket.solicitante?.usuario ??
    ticket.correoSolicitante ??
    'Sin solicitante'
  );
}

/* ------------------------------------------------------------------ */
/* Tooltip compartido                                                  */
/* ------------------------------------------------------------------ */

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
      className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 shadow-lg"
      style={{ left: datos.x, top: datos.y - 10 }}
    >
      {datos.contenido}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Tarjetas                                                            */
/* ------------------------------------------------------------------ */

function TarjetaIndicador({
  titulo,
  valor,
  detalle,
  acento,
  activa,
  onClick,
}: {
  titulo: string;
  valor: string | number;
  detalle?: string;
  acento: string;
  activa?: boolean;
  onClick?: () => void;
}) {
  const Contenedor = onClick ? 'button' : 'div';

  return (
    <Contenedor
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`rounded-xl border bg-white p-5 text-left shadow-sm transition ${
        onClick ? 'hover:border-[#1F4697] hover:shadow-md' : ''
      } ${activa ? 'border-[#1F4697] ring-2 ring-blue-100' : 'border-slate-200'}`}
    >
      <div
        className="mb-3 h-1 w-10 rounded-full"
        style={{ backgroundColor: acento }}
      />
      <p className="text-sm font-medium text-[#61605E]">{titulo}</p>
      <p className="mt-1 text-3xl font-bold text-slate-900">{valor}</p>
      {detalle && (
        <p className="mt-1 text-xs text-[#61605E]">{detalle}</p>
      )}
    </Contenedor>
  );
}

function Panel({
  titulo,
  subtitulo,
  children,
  className = '',
}: {
  titulo: string;
  subtitulo?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-xl border border-slate-200 bg-white p-6 shadow-sm ${className}`}
    >
      <h2 className="text-lg font-bold text-[#1F4697]">{titulo}</h2>
      {subtitulo && (
        <p className="mt-0.5 text-sm text-[#61605E]">{subtitulo}</p>
      )}
      <div className="mt-5">{children}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Gráficas                                                            */
/* ------------------------------------------------------------------ */

function DistribucionEstados({
  tickets,
  mostrarTooltip,
}: {
  tickets: Ticket[];
  mostrarTooltip: (t: EstadoTooltip | null) => void;
}) {
  const total = tickets.length;

  const conteos = ESTADOS.map((estado) => ({
    ...estado,
    cantidad: tickets.filter((t) => t.idEstado === estado.id).length,
  }));

  if (total === 0) {
    return <p className="text-sm text-[#61605E]">Aún no hay tickets.</p>;
  }

  return (
    <div>
      <div
        className="flex h-6 w-full gap-[2px] overflow-hidden rounded"
        role="img"
        aria-label={conteos
          .map((c) => `${c.nombre}: ${c.cantidad}`)
          .join(', ')}
      >
        {conteos
          .filter((c) => c.cantidad > 0)
          .map((c) => (
            <div
              key={c.id}
              className="h-full cursor-default transition-opacity hover:opacity-80"
              style={{
                width: `${(c.cantidad / total) * 100}%`,
                backgroundColor: c.color,
              }}
              onMouseMove={(e) =>
                mostrarTooltip({
                  x: e.clientX,
                  y: e.clientY,
                  contenido: (
                    <>
                      <span className="font-semibold">{c.nombre}</span>
                      <br />
                      {c.cantidad} tickets ·{' '}
                      {Math.round((c.cantidad / total) * 100)}%
                    </>
                  ),
                })
              }
              onMouseLeave={() => mostrarTooltip(null)}
            />
          ))}
      </div>

      <ul className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-3">
        {conteos.map((c) => (
          <li key={c.id} className="flex items-center gap-2 text-sm">
            <span
              className="h-3 w-3 shrink-0 rounded-sm"
              style={{ backgroundColor: c.color }}
            />
            <span className="text-slate-700">{c.nombre}</span>
            <span className="ml-auto font-semibold text-slate-900">
              {c.cantidad}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function TendenciaDiaria({
  tickets,
  ahora,
  mostrarTooltip,
}: {
  tickets: Ticket[];
  ahora: number;
  mostrarTooltip: (t: EstadoTooltip | null) => void;
}) {
  const DIAS = 14;

  const dias = useMemo(() => {
    const lista: {
      clave: string;
      etiqueta: string;
      etiquetaLarga: string;
      creados: number;
      resueltos: number;
    }[] = [];

    const hoy = new Date(ahora);
    hoy.setHours(0, 0, 0, 0);

    for (let i = DIAS - 1; i >= 0; i--) {
      const d = new Date(hoy);
      d.setDate(hoy.getDate() - i);
      lista.push({
        clave: claveDia(d),
        etiqueta: d.toLocaleDateString('es-GT', {
          day: '2-digit',
          month: '2-digit',
        }),
        etiquetaLarga: d.toLocaleDateString('es-GT', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
        }),
        creados: 0,
        resueltos: 0,
      });
    }

    const indice = new Map(lista.map((d, i) => [d.clave, i]));

    for (const t of tickets) {
      const ic = indice.get(claveDia(new Date(t.fechaCreacion)));
      if (ic !== undefined) lista[ic].creados++;

      if (t.fechaResolucion) {
        const ir = indice.get(claveDia(new Date(t.fechaResolucion)));
        if (ir !== undefined) lista[ir].resueltos++;
      }
    }

    return lista;
  }, [tickets, ahora]);

  const maximo = Math.max(1, ...dias.flatMap((d) => [d.creados, d.resueltos]));
  const alto = 160;
  const totalCreados = dias.reduce((s, d) => s + d.creados, 0);
  const totalResueltos = dias.reduce((s, d) => s + d.resueltos, 0);

  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-5 text-sm">
        <span className="flex items-center gap-2">
          <span
            className="h-3 w-3 rounded-sm"
            style={{ backgroundColor: COLOR_CREADOS }}
          />
          <span className="text-slate-700">Creados</span>
          <span className="font-semibold text-slate-900">{totalCreados}</span>
        </span>
        <span className="flex items-center gap-2">
          <span
            className="h-3 w-3 rounded-sm"
            style={{ backgroundColor: COLOR_RESUELTOS }}
          />
          <span className="text-slate-700">Resueltos</span>
          <span className="font-semibold text-slate-900">
            {totalResueltos}
          </span>
        </span>
      </div>

      <div className="relative" style={{ height: alto + 24 }}>
        {/* Línea base y guía de máximo */}
        <div
          className="absolute inset-x-0 border-t border-dashed border-slate-200"
          style={{ top: 0 }}
        />
        <span className="absolute -top-2 right-0 bg-white pl-1 text-[10px] text-slate-400">
          {maximo}
        </span>
        <div
          className="absolute inset-x-0 border-t border-slate-300"
          style={{ top: alto }}
        />

        <div className="absolute inset-x-0 top-0 flex" style={{ height: alto }}>
          {dias.map((d) => (
            <div
              key={d.clave}
              className="flex h-full flex-1 cursor-default items-end justify-center gap-[2px] rounded-t px-[2px] hover:bg-slate-50"
              onMouseMove={(e) =>
                mostrarTooltip({
                  x: e.clientX,
                  y: e.clientY,
                  contenido: (
                    <>
                      <span className="font-semibold capitalize">
                        {d.etiquetaLarga}
                      </span>
                      <br />
                      Creados: {d.creados}
                      <br />
                      Resueltos: {d.resueltos}
                    </>
                  ),
                })
              }
              onMouseLeave={() => mostrarTooltip(null)}
            >
              <div
                className="w-full max-w-[14px] rounded-t"
                style={{
                  height: `${(d.creados / maximo) * 100}%`,
                  backgroundColor: COLOR_CREADOS,
                  minHeight: d.creados ? 2 : 0,
                }}
              />
              <div
                className="w-full max-w-[14px] rounded-t"
                style={{
                  height: `${(d.resueltos / maximo) * 100}%`,
                  backgroundColor: COLOR_RESUELTOS,
                  minHeight: d.resueltos ? 2 : 0,
                }}
              />
            </div>
          ))}
        </div>

        <div className="absolute inset-x-0 flex" style={{ top: alto + 6 }}>
          {dias.map((d, i) => (
            <span
              key={d.clave}
              className="flex-1 text-center text-[10px] text-slate-500"
            >
              {i % 2 === DIAS % 2 ? '' : d.etiqueta}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

function BarrasHorizontales({
  filas,
  vacio,
  unidad,
  onSeleccionar,
}: {
  filas: { etiqueta: string; valor: number; destacado?: boolean }[];
  vacio: string;
  unidad: string;
  onSeleccionar?: (etiqueta: string) => void;
}) {
  if (filas.length === 0) {
    return <p className="text-sm text-[#61605E]">{vacio}</p>;
  }

  const maximo = Math.max(1, ...filas.map((f) => f.valor));

  return (
    <ul className="space-y-3">
      {filas.map((fila) => (
        <li key={fila.etiqueta}>
          <button
            type="button"
            disabled={!onSeleccionar}
            onClick={() => onSeleccionar?.(fila.etiqueta)}
            title={`${fila.etiqueta}: ${fila.valor} ${unidad}`}
            className="group grid w-full grid-cols-[minmax(0,9rem)_1fr_2.5rem] items-center gap-3 text-left text-sm disabled:cursor-default"
          >
            <span
              className={`truncate ${
                fila.destacado
                  ? 'font-semibold text-[#EC2328]'
                  : 'text-slate-700'
              }`}
            >
              {fila.etiqueta}
            </span>
            <span className="h-3 w-full rounded-r bg-slate-100">
              <span
                className="block h-full rounded-r transition-opacity group-hover:opacity-80"
                style={{
                  width: `${(fila.valor / maximo) * 100}%`,
                  backgroundColor: COLOR_BARRA,
                  minWidth: fila.valor ? 4 : 0,
                }}
              />
            </span>
            <span className="text-right font-semibold text-slate-900">
              {fila.valor}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function InsigniaEstado({ idEstado, nombre }: { idEstado: number; nombre?: string }) {
  const estado = ESTADOS.find((e) => e.id === idEstado);

  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-medium text-slate-700">
      <span
        className="h-2 w-2 rounded-full"
        style={{ backgroundColor: estado?.color ?? '#94a3b8' }}
      />
      {nombre ?? estado?.nombre ?? `Estado ${idEstado}`}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Página                                                              */
/* ------------------------------------------------------------------ */

export default function DashboardPage() {
  const router = useRouter();

  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [cargando, setCargando] = useState(true);
  const [actualizando, setActualizando] = useState(false);
  const [ultimaActualizacion, setUltimaActualizacion] = useState<number>(
    () => Date.now(),
  );
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [bandeja, setBandeja] = useState<Bandeja>('sinAsignar');
  const [filtroAgente, setFiltroAgente] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState('');
  const [tomando, setTomando] = useState<number | null>(null);
  const [tooltip, setTooltip] = useState<EstadoTooltip | null>(null);

  const esAgente = !!perfil && [2, 6, 7].includes(Number(perfil.idRol));
  const esAdministrativo = !!perfil && [6, 7].includes(Number(perfil.idRol));
  const esAdministrador = !!perfil && Number(perfil.idRol) === 7;

  const cargar = useCallback(
    async (silencioso = false) => {
      const token = localStorage.getItem('access_token');

      if (!token) {
        router.replace('/');
        return;
      }

      if (silencioso) setActualizando(true);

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

        const perfilNormalizado: Perfil =
          data.usuario && typeof data.usuario === 'object'
            ? data.usuario
            : data;

        setPerfil(perfilNormalizado);

        const agente = [2, 6, 7].includes(Number(perfilNormalizado.idRol));

        const respuestaTickets = await fetch(
          `${process.env.NEXT_PUBLIC_API_URL}/tickets${
            agente ? '' : '/mis-tickets'
          }`,
          { headers: { Authorization: `Bearer ${token}` } },
        );

        if (respuestaTickets.status === 401) {
          localStorage.removeItem('access_token');
          router.replace('/');
          return;
        }

        if (!respuestaTickets.ok) {
          setError('No fue posible cargar los tickets.');
          return;
        }

        setTickets(await respuestaTickets.json());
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

  /* Actualización automática cada minuto. */
  useEffect(() => {
    const intervalo = setInterval(() => cargar(true), 60 * 1000);
    return () => clearInterval(intervalo);
  }, [cargar]);

  const ahora = ultimaActualizacion;

  const datos = useMemo(() => {
    const abiertos = tickets.filter((t) => ABIERTOS.includes(t.idEstado));
    const sinAsignar = abiertos.filter((t) => t.idTecnico === null);
    const mios = abiertos.filter((t) => t.idTecnico === perfil?.sub);
    const atrasados = abiertos.filter(
      (t) => horasDesde(t.fechaCreacion, ahora) > HORAS_ATRASO,
    );
    const porConfirmar = tickets.filter((t) => t.idEstado === 5);

    const hace7 = ahora - 7 * 24 * MS_HORA;
    const resueltos7 = tickets.filter(
      (t) => t.fechaResolucion && new Date(t.fechaResolucion).getTime() >= hace7,
    );
    const creados7 = tickets.filter(
      (t) => new Date(t.fechaCreacion).getTime() >= hace7,
    );

    const hace30 = ahora - 30 * 24 * MS_HORA;
    const tiempos = tickets
      .filter(
        (t) =>
          t.fechaResolucion &&
          new Date(t.fechaResolucion).getTime() >= hace30,
      )
      .map(
        (t) =>
          (new Date(t.fechaResolucion as string).getTime() -
            new Date(t.fechaCreacion).getTime()) /
          MS_HORA,
      )
      .filter((h) => h >= 0);

    const promedioResolucion = tiempos.length
      ? tiempos.reduce((s, h) => s + h, 0) / tiempos.length
      : null;

    /* Carga por responsable (tickets abiertos). */
    const porAgente = new Map<string, number>();
    for (const t of abiertos) {
      const nombre = t.tecnico?.usuario ?? 'Sin asignar';
      porAgente.set(nombre, (porAgente.get(nombre) ?? 0) + 1);
    }
    const cargaAgentes = [...porAgente.entries()]
      .map(([etiqueta, valor]) => ({
        etiqueta,
        valor,
        destacado: etiqueta === 'Sin asignar',
      }))
      .sort((a, b) =>
        a.destacado ? -1 : b.destacado ? 1 : b.valor - a.valor,
      );

    /* Abiertos por área. */
    const porArea = new Map<string, number>();
    for (const t of abiertos) {
      const nombre = t.categoria?.nombre ?? 'Sin área';
      porArea.set(nombre, (porArea.get(nombre) ?? 0) + 1);
    }
    const areasOrdenadas = [...porArea.entries()]
      .map(([etiqueta, valor]) => ({ etiqueta, valor }))
      .sort((a, b) => b.valor - a.valor);
    const areas =
      areasOrdenadas.length > 8
        ? [
            ...areasOrdenadas.slice(0, 7),
            {
              etiqueta: 'Otras áreas',
              valor: areasOrdenadas
                .slice(7)
                .reduce((s, a) => s + a.valor, 0),
            },
          ]
        : areasOrdenadas;

    return {
      abiertos,
      sinAsignar,
      mios,
      atrasados,
      porConfirmar,
      resueltos7,
      creados7,
      promedioResolucion,
      cargaAgentes,
      areas,
    };
  }, [tickets, perfil, ahora]);

  const listaBandeja = useMemo(() => {
    const base: Record<Bandeja, Ticket[]> = {
      sinAsignar: datos.sinAsignar,
      mios: datos.mios,
      atrasados: datos.atrasados,
      porConfirmar: datos.porConfirmar,
      abiertos: datos.abiertos,
    };

    let lista = base[bandeja];

    if (filtroAgente) {
      lista = lista.filter(
        (t) => (t.tecnico?.usuario ?? 'Sin asignar') === filtroAgente,
      );
    }

    const texto = busqueda.trim().toLowerCase();

    if (texto) {
      lista = lista.filter((t) =>
        [
          t.codigo,
          t.titulo,
          nombreSolicitante(t),
          t.categoria?.nombre,
          t.tecnico?.usuario,
        ]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(texto)),
      );
    }

    /* Más antiguos primero: lo que más espera, arriba. */
    return [...lista].sort(
      (a, b) =>
        new Date(a.fechaCreacion).getTime() -
        new Date(b.fechaCreacion).getTime(),
    );
  }, [datos, bandeja, filtroAgente, busqueda]);

  function seleccionarBandeja(nueva: Bandeja) {
    setBandeja(nueva);
    setFiltroAgente(null);
    document
      .getElementById('bandeja')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function tomarTicket(ticket: Ticket) {
    const token = localStorage.getItem('access_token');
    if (!token) return;

    setTomando(ticket.idTicket);
    setAviso('');
    setError('');

    try {
      const respuesta = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/tickets/${ticket.idTicket}/asignarme`,
        { method: 'PATCH', headers: { Authorization: `Bearer ${token}` } },
      );

      if (!respuesta.ok) {
        const data = await respuesta.json().catch(() => null);
        setError(
          Array.isArray(data?.message)
            ? data.message.join(', ')
            : data?.message ?? 'No fue posible tomar el ticket.',
        );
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
      <main className="flex min-h-screen items-center justify-center bg-[#F5F6F8]">
        <p className="text-[#61605E]">Cargando...</p>
      </main>
    );
  }

  if (!perfil) {
    return null;
  }

  const pestanas: { id: Bandeja; nombre: string; cantidad: number }[] = [
    { id: 'sinAsignar', nombre: 'Sin asignar', cantidad: datos.sinAsignar.length },
    { id: 'mios', nombre: 'Mis tickets', cantidad: datos.mios.length },
    { id: 'atrasados', nombre: 'Atrasados (+3 días)', cantidad: datos.atrasados.length },
    { id: 'porConfirmar', nombre: 'Por confirmar', cantidad: datos.porConfirmar.length },
    { id: 'abiertos', nombre: 'Todos abiertos', cantidad: datos.abiertos.length },
  ];

  const horaActualizacion = new Date(ultimaActualizacion).toLocaleTimeString(
    'es-GT',
    { hour: '2-digit', minute: '2-digit' },
  );

  /* ---------------------------------------------------------------- */
  /* Vista del solicitante                                            */
  /* ---------------------------------------------------------------- */

  if (!esAgente) {
    return (
      <AppShell perfil={perfil}>
        <section className="mx-auto max-w-7xl px-6 py-8 lg:px-8">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="mb-1 text-sm font-semibold text-[#EC2328]">
                Panel principal
              </p>
              <h1 className="text-3xl font-bold text-[#1F4697]">
                Hola, {perfil.usuario}
              </h1>
              <p className="mt-2 text-[#61605E]">
                Seguimiento de sus solicitudes de soporte.
              </p>
            </div>
            <button
              type="button"
              onClick={() => router.push('/tickets/nuevo')}
              className="rounded-lg bg-[#EC2328] px-6 py-3 font-semibold text-white transition hover:bg-red-700"
            >
              Crear nuevo ticket
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <TarjetaIndicador
              titulo="En proceso"
              valor={datos.abiertos.length}
              detalle="Tickets que el equipo está atendiendo"
              acento="#1F4697"
            />
            <TarjetaIndicador
              titulo="Esperan su confirmación"
              valor={datos.porConfirmar.length}
              detalle="Revise la solución y confirme o reabra"
              acento="#EC2328"
            />
            <TarjetaIndicador
              titulo="Cerrados"
              valor={tickets.filter((t) => t.idEstado === 6).length}
              acento="#61605E"
            />
          </div>

          <Panel titulo="Mis tickets" className="mt-8">
            {tickets.length === 0 ? (
              <p className="text-sm text-[#61605E]">
                Aún no ha creado tickets.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {tickets.slice(0, 10).map((t) => (
                  <li key={t.idTicket}>
                    <button
                      type="button"
                      onClick={() => router.push(`/tickets/${t.idTicket}`)}
                      className="flex w-full flex-wrap items-center gap-3 py-3 text-left hover:bg-slate-50"
                    >
                      <span className="w-20 font-semibold text-[#1F4697]">
                        {t.codigo}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-slate-800">
                        {t.titulo}
                      </span>
                      <InsigniaEstado idEstado={t.idEstado} nombre={t.estado?.nombre} />
                      <span className="w-32 text-right text-xs text-[#61605E]">
                        {t.tecnico?.usuario ?? 'Sin asignar'}
                      </span>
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

  /* ---------------------------------------------------------------- */
  /* Vista de agentes                                                 */
  /* ---------------------------------------------------------------- */

  return (
    <AppShell perfil={perfil}>
      <Tooltip datos={tooltip} />

      <section className="mx-auto max-w-7xl px-6 py-8 lg:px-8">
        {/* Encabezado */}
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-1 text-sm font-semibold text-[#EC2328]">
              Panel de seguimiento
            </p>
            <h1 className="text-3xl font-bold text-[#1F4697]">
              Hola, {perfil.usuario}
            </h1>
            <p className="mt-2 text-sm text-[#61605E]">
              Actualizado a las {horaActualizacion} · se actualiza cada minuto
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => cargar(true)}
              disabled={actualizando}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
            >
              {actualizando ? 'Actualizando...' : 'Actualizar'}
            </button>
            <button
              type="button"
              onClick={() => router.push('/tickets/todos')}
              className="rounded-lg border border-[#1F4697] bg-white px-4 py-2.5 text-sm font-semibold text-[#1F4697] transition hover:bg-blue-50"
            >
              Todos los tickets
            </button>
            <button
              type="button"
              onClick={() => router.push('/tickets/nuevo')}
              className="rounded-lg bg-[#EC2328] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700"
            >
              Crear ticket
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-6 rounded-lg border border-red-100 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
            {error}
          </div>
        )}

        {aviso && (
          <div className="mb-6 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-800">
            {aviso}
          </div>
        )}

        {/* Indicadores */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <TarjetaIndicador
            titulo="Abiertos"
            valor={datos.abiertos.length}
            detalle="Nuevos, en revisión, en atención y pendientes"
            acento="#1F4697"
            activa={bandeja === 'abiertos'}
            onClick={() => seleccionarBandeja('abiertos')}
          />
          <TarjetaIndicador
            titulo="Sin asignar"
            valor={datos.sinAsignar.length}
            detalle="Esperan que alguien los tome"
            acento="#EC2328"
            activa={bandeja === 'sinAsignar'}
            onClick={() => seleccionarBandeja('sinAsignar')}
          />
          <TarjetaIndicador
            titulo="Mis tickets"
            valor={datos.mios.length}
            detalle="Abiertos a mi cargo"
            acento="#1F4697"
            activa={bandeja === 'mios'}
            onClick={() => seleccionarBandeja('mios')}
          />
          <TarjetaIndicador
            titulo="Atrasados"
            valor={datos.atrasados.length}
            detalle="Abiertos hace más de 3 días"
            acento="#EC2328"
            activa={bandeja === 'atrasados'}
            onClick={() => seleccionarBandeja('atrasados')}
          />
          <TarjetaIndicador
            titulo="Por confirmar"
            valor={datos.porConfirmar.length}
            detalle="Resueltos, esperan al solicitante"
            acento="#61605E"
            activa={bandeja === 'porConfirmar'}
            onClick={() => seleccionarBandeja('porConfirmar')}
          />
          <TarjetaIndicador
            titulo="Tiempo de resolución"
            valor={textoDuracion(datos.promedioResolucion)}
            detalle={`Promedio 30 días · ${datos.resueltos7.length} resueltos / ${datos.creados7.length} creados en 7 días`}
            acento="#61605E"
          />
        </div>

        {/* Gráficas */}
        <div className="mt-8 grid gap-6 lg:grid-cols-5">
          <Panel
            titulo="Creados vs. resueltos"
            subtitulo="Últimos 14 días"
            className="lg:col-span-3"
          >
            <TendenciaDiaria
              tickets={tickets}
              ahora={ahora}
              mostrarTooltip={setTooltip}
            />
          </Panel>

          <Panel
            titulo="Tickets por estado"
            subtitulo={`${tickets.length} tickets en total`}
            className="lg:col-span-2"
          >
            <DistribucionEstados
              tickets={tickets}
              mostrarTooltip={setTooltip}
            />
          </Panel>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <Panel
            titulo="Carga por responsable"
            subtitulo="Tickets abiertos · clic para filtrar la bandeja"
          >
            <BarrasHorizontales
              filas={datos.cargaAgentes}
              vacio="No hay tickets abiertos."
              unidad="abiertos"
              onSeleccionar={(agente) => {
                setBandeja('abiertos');
                setFiltroAgente(agente);
                document
                  .getElementById('bandeja')
                  ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
            />
          </Panel>

          <Panel titulo="Abiertos por área" subtitulo="Dónde se concentra el trabajo">
            <BarrasHorizontales
              filas={datos.areas}
              vacio="No hay tickets abiertos."
              unidad="abiertos"
            />
          </Panel>
        </div>

        {/* Bandeja */}
        <div
          id="bandeja"
          className="mt-8 scroll-mt-24 rounded-xl border border-slate-200 bg-white shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-6 pt-5">
            <div className="flex flex-wrap gap-1">
              {pestanas.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setBandeja(p.id);
                    setFiltroAgente(null);
                  }}
                  className={`-mb-px border-b-2 px-3 pb-3 text-sm font-semibold transition ${
                    bandeja === p.id
                      ? 'border-[#1F4697] text-[#1F4697]'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {p.nombre}
                  <span
                    className={`ml-2 rounded-full px-2 py-0.5 text-xs ${
                      bandeja === p.id
                        ? 'bg-[#1F4697] text-white'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {p.cantidad}
                  </span>
                </button>
              ))}
            </div>

            <input
              type="search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar código, asunto, solicitante..."
              className="mb-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#1F4697] focus:ring-2 focus:ring-blue-100 sm:w-72"
            />
          </div>

          {filtroAgente && (
            <div className="flex items-center gap-2 border-b border-slate-100 bg-blue-50 px-6 py-2 text-sm text-[#1F4697]">
              Responsable: <strong>{filtroAgente}</strong>
              <button
                type="button"
                onClick={() => setFiltroAgente(null)}
                className="ml-2 text-xs font-semibold underline"
              >
                Quitar filtro
              </button>
            </div>
          )}

          {listaBandeja.length === 0 ? (
            <p className="px-6 py-10 text-center text-sm text-[#61605E]">
              No hay tickets en esta bandeja.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-6 py-3 font-semibold">Ticket</th>
                    <th className="px-4 py-3 font-semibold">Solicitante</th>
                    <th className="px-4 py-3 font-semibold">Área</th>
                    <th className="px-4 py-3 font-semibold">Estado</th>
                    <th className="px-4 py-3 font-semibold">Prioridad</th>
                    <th className="px-4 py-3 font-semibold">Responsable</th>
                    <th className="px-4 py-3 text-right font-semibold">Antigüedad</th>
                    <th className="px-6 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {listaBandeja.map((t) => {
                    const horas = horasDesde(t.fechaCreacion, ahora);
                    const atrasado =
                      ABIERTOS.includes(t.idEstado) && horas > HORAS_ATRASO;

                    return (
                      <tr
                        key={t.idTicket}
                        onClick={() => router.push(`/tickets/${t.idTicket}`)}
                        className="cursor-pointer transition hover:bg-slate-50"
                      >
                        <td className="max-w-xs px-6 py-3">
                          <p className="font-semibold text-[#1F4697]">
                            {t.codigo}
                            {t.origen === 'Portal público' && (
                              <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                                Portal
                              </span>
                            )}
                          </p>
                          <p className="truncate text-slate-800">{t.titulo}</p>
                        </td>
                        <td className="max-w-[12rem] truncate px-4 py-3 text-slate-700">
                          {nombreSolicitante(t)}
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {t.categoria?.nombre ?? '—'}
                        </td>
                        <td className="px-4 py-3">
                          <InsigniaEstado idEstado={t.idEstado} nombre={t.estado?.nombre} />
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {t.prioridad?.nombre ?? (
                            <span className="text-slate-400">Sin definir</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {t.tecnico?.usuario ?? (
                            <span className="font-medium text-[#EC2328]">
                              Sin asignar
                            </span>
                          )}
                        </td>
                        <td
                          className={`whitespace-nowrap px-4 py-3 text-right ${
                            atrasado
                              ? 'font-semibold text-[#EC2328]'
                              : 'text-slate-600'
                          }`}
                          title={new Date(t.fechaCreacion).toLocaleString('es-GT')}
                        >
                          {atrasado && '⚠ '}
                          {textoAntiguedad(horas)}
                        </td>
                        <td className="px-6 py-3 text-right">
                          {ABIERTOS.includes(t.idEstado) &&
                            t.idTecnico !== perfil.sub && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  tomarTicket(t);
                                }}
                                disabled={tomando === t.idTicket}
                                className="whitespace-nowrap rounded-lg bg-[#1F4697] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-900 disabled:bg-slate-400"
                              >
                                {tomando === t.idTicket ? 'Tomando...' : 'Tomar'}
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

        {/* Accesos rápidos */}
        <div className="mt-8 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => router.push('/tickets/gestion')}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Asignación de tickets
          </button>
          {esAdministrativo && (
            <button
              type="button"
              onClick={() => router.push('/analitica')}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Analítica e informes
            </button>
          )}
          {esAdministrador && (
            <button
              type="button"
              onClick={() => router.push('/usuarios')}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Administrar usuarios
            </button>
          )}
        </div>
      </section>
    </AppShell>
  );
}
