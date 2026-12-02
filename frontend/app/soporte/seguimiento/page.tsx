'use client';

import Image from 'next/image';
import BotonTema from '../../../components/BotonTema';
import Link from 'next/link';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';

import SolucionesSugeridas from '../../../components/SolucionesSugeridas';

interface TicketPublico {
  codigo: string;
  asunto: string;
  descripcion: string;
  correo: string | null;
  area: string | null;
  categoria?: string | null;
  idArea?: number | null;
  idCategoria?: number | null;
  estado: string;
  idEstado: number;
  prioridad: string | null;
  responsable: string | null;
  resolucion: string | null;
  fechaCreacion: string;
  fechaActualizacion: string;
  fechaResolucion: string | null;
  fechaCierre: string | null;
  adjuntos: { nombre: string; tamano: number; fecha: string }[];
  historial: { accion: string; fecha: string }[];
}

function formatearFecha(fecha: string | null) {
  if (!fecha) return '—';
  return new Date(fecha).toLocaleString('es-GT', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function claseEstado(idEstado: number) {
  switch (idEstado) {
    case 1:
      return 'bg-blue-100 text-blue-800';
    case 2:
    case 3:
      return 'bg-amber-100 text-amber-800';
    case 4:
      return 'bg-orange-100 text-orange-800';
    case 5:
      return 'bg-green-100 text-green-800';
    default:
      return 'bg-slate-200 text-slate-700';
  }
}

function Seguimiento() {
  const parametros = useSearchParams();
  const codigo = parametros.get('codigo') ?? '';
  const token = parametros.get('token') ?? '';

  const [ticket, setTicket] = useState<TicketPublico | null>(null);
  const [cargando, setCargando] = useState(true);
  const [mensaje, setMensaje] = useState('');
  const [exito, setExito] = useState('');
  const [procesando, setProcesando] = useState(false);
  const [mostrarReabrir, setMostrarReabrir] = useState(false);
  const [motivo, setMotivo] = useState('');

  const cargar = useCallback(async () => {
    if (!codigo || !token) {
      setMensaje(
        'El enlace no es válido. Use el enlace que recibió en su correo.',
      );
      setCargando(false);
      return;
    }

    try {
      const respuesta = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/publico/tickets/${encodeURIComponent(
          codigo,
        )}?token=${encodeURIComponent(token)}`,
      );

      if (!respuesta.ok) {
        setMensaje('No encontramos el ticket. Verifique el enlace de su correo.');
        return;
      }

      setTicket(await respuesta.json());
    } catch {
      setMensaje('No fue posible conectar con el servidor.');
    } finally {
      setCargando(false);
    }
  }, [codigo, token]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  async function accion(ruta: 'confirmar' | 'reabrir') {
    setMensaje('');
    setExito('');

    if (ruta === 'reabrir' && !motivo.trim()) {
      setMensaje('Indique por qué el problema continúa.');
      return;
    }

    setProcesando(true);

    try {
      const respuesta = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/publico/tickets/${encodeURIComponent(
          codigo,
        )}/${ruta}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(
            ruta === 'reabrir' ? { token, motivo: motivo.trim() } : { token },
          ),
        },
      );

      const data = await respuesta.json().catch(() => null);

      if (!respuesta.ok) {
        setMensaje(
          Array.isArray(data?.message)
            ? data.message.join('. ')
            : data?.message ?? 'No fue posible completar la acción.',
        );
        return;
      }

      setTicket(data);
      setMostrarReabrir(false);
      setMotivo('');
      setExito(
        ruta === 'confirmar'
          ? 'Gracias. Confirmó la solución y el ticket fue cerrado.'
          : 'El ticket fue reabierto. El equipo de soporte lo revisará nuevamente.',
      );
    } catch {
      setMensaje('No fue posible conectar con el servidor.');
    } finally {
      setProcesando(false);
    }
  }

  if (cargando) {
    return <p className="mt-10 text-center text-[#61605E]">Cargando...</p>;
  }

  if (!ticket) {
    return (
      <div className="mt-8 rounded-xl border border-red-100 bg-white p-6 text-center shadow-sm">
        <p className="font-medium text-red-700">{mensaje}</p>
        <Link
          href="/soporte"
          className="mt-4 inline-block font-semibold text-[#1F4697] hover:underline"
        >
          Crear un nuevo ticket
        </Link>
      </div>
    );
  }

  return (
    <div className="mt-6 space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-[#EC2328]">{ticket.codigo}</p>
            <h1 className="mt-1 text-2xl font-bold text-[#1F4697]">
              {ticket.asunto}
            </h1>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-sm font-semibold ${claseEstado(
              ticket.idEstado,
            )}`}
          >
            {ticket.estado}
          </span>
        </div>

        <dl className="mt-6 grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-[#61605E]">Área</dt>
            <dd className="font-semibold text-slate-900">
              {[ticket.area, ticket.categoria].filter(Boolean).join(' › ') || '—'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#61605E]">Responsable</dt>
            <dd className="font-semibold text-slate-900">
              {ticket.responsable ?? 'Pendiente de asignar'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#61605E]">Creado</dt>
            <dd className="font-semibold text-slate-900">
              {formatearFecha(ticket.fechaCreacion)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#61605E]">Última actualización</dt>
            <dd className="font-semibold text-slate-900">
              {formatearFecha(ticket.fechaActualizacion)}
            </dd>
          </div>
        </dl>

        <div className="mt-6">
          <p className="text-xs text-[#61605E]">Descripción</p>
          <p className="mt-1 whitespace-pre-line text-sm leading-6 text-slate-800">
            {ticket.descripcion}
          </p>
        </div>

        {ticket.adjuntos.length > 0 && (
          <div className="mt-6">
            <p className="text-xs text-[#61605E]">Archivos enviados</p>
            <ul className="mt-1 list-inside list-disc text-sm text-slate-800">
              {ticket.adjuntos.map((a, i) => (
                <li key={`${a.nombre}-${i}`}>{a.nombre}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {[1, 2, 3, 4].includes(ticket.idEstado) && (
        <SolucionesSugeridas
          publico
          idArea={ticket.idArea}
          idCategoria={ticket.idCategoria}
          titulo="Mientras atendemos su ticket"
          subtitulo="Estos documentos podrían ayudarle a resolverlo de inmediato."
        />
      )}

      {ticket.resolucion && (
        <div className="rounded-xl border border-green-200 bg-green-50 p-6">
          <h2 className="font-bold text-green-900">Solución registrada</h2>
          <p className="mt-2 whitespace-pre-line text-sm leading-6 text-green-900">
            {ticket.resolucion}
          </p>

          {ticket.idEstado === 5 && (
            <div className="mt-5">
              <p className="text-sm text-green-900">
                ¿Se solucionó su problema?
              </p>
              <p className="mt-1 text-xs text-green-800">
                Si no responde en 2 días, el ticket se cerrará automáticamente.
              </p>

              <div className="mt-3 flex flex-col gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={() => accion('confirmar')}
                  disabled={procesando}
                  className="rounded-lg bg-green-600 px-4 py-3 font-semibold text-white transition hover:bg-green-700 disabled:opacity-60"
                >
                  Sí, cerrar ticket
                </button>
                <button
                  type="button"
                  onClick={() => setMostrarReabrir(!mostrarReabrir)}
                  disabled={procesando}
                  className="rounded-lg border border-red-300 bg-white px-4 py-3 font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-60"
                >
                  No, el problema continúa
                </button>
              </div>

              {mostrarReabrir && (
                <div className="mt-4">
                  <textarea
                    rows={3}
                    value={motivo}
                    onChange={(e) => setMotivo(e.target.value)}
                    maxLength={1000}
                    placeholder="Explique qué sigue fallando..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm text-slate-900 outline-none focus:border-[#1F4697] focus:ring-2 focus:ring-blue-100"
                  />
                  <button
                    type="button"
                    onClick={() => accion('reabrir')}
                    disabled={procesando}
                    className="mt-3 rounded-lg bg-[#EC2328] px-4 py-3 font-semibold text-white transition hover:bg-red-700 disabled:opacity-60"
                  >
                    {procesando ? 'Enviando...' : 'Reabrir ticket'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {(mensaje || exito) && (
        <div
          className={`rounded-lg px-4 py-3 text-sm font-medium ${
            exito
              ? 'border border-green-200 bg-green-50 text-green-800'
              : 'border border-red-100 bg-red-50 text-red-700'
          }`}
        >
          {exito || mensaje}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <h2 className="font-bold text-[#1F4697]">Historial</h2>
        <ol className="mt-4 space-y-3 border-l-2 border-slate-200 pl-4">
          {ticket.historial.map((h, i) => (
            <li key={i} className="text-sm">
              <p className="font-semibold text-slate-900">{h.accion}</p>
              <p className="text-xs text-[#61605E]">{formatearFecha(h.fecha)}</p>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

export default function SeguimientoPublicoPage() {
  return (
    <main className="min-h-screen bg-slate-100">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4">
          <Image
            src="/Tickets/images/logo-master.png"
            alt="Grupo Master"
            width={170}
            height={36}
            className="h-9 w-auto object-contain"
            priority
          />
          <div className="flex items-center gap-3">
            <Link
              href="/soporte"
              className="text-sm font-semibold text-[#1F4697] hover:underline"
            >
              Nuevo ticket
            </Link>
            <BotonTema />
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-3xl px-4 py-8">
        <p className="text-sm font-semibold text-[#EC2328]">
          Seguimiento de ticket
        </p>
        <Suspense
          fallback={
            <p className="mt-10 text-center text-[#61605E]">Cargando...</p>
          }
        >
          <Seguimiento />
        </Suspense>
      </section>
    </main>
  );
}
