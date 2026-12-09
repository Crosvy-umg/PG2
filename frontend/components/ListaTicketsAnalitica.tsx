'use client';

import { useEffect, useMemo, useState } from 'react';

import { useRouter } from 'next/navigation';

import Paginacion, { paginar } from './Paginacion';
import { rutaCategoria } from '../lib/categoria';
import { nombreVisible } from '../lib/nombreVisible';
import { claseFilaUrgente, clasePrioridad, esAbiertoTicket, esVencido } from '../lib/urgencia';

export interface TicketLista {
  idTicket: number;
  codigo: string;
  titulo: string;
  idEstado: number;
  idTecnico: number | null;
  fechaCreacion: string;
  fechaEscalado?: string | null;
  inicioPausa?: string | null;
  estado?: { nombre: string; color?: string | null } | null;
  prioridad?: { nombre: string } | null;
  tecnico?: { usuario?: string | null; nombre?: string | null } | null;
  area?: { nombre: string } | null;
  categoria?: { nombre: string; padre?: { nombre: string } | null } | null;
}

export type VistaAnalitica = 'vencidos' | 'sinResolver' | 'abiertos' | 'sinAsignar' | 'atendidos';

/* Pestañas: las de "período" respetan las fechas elegidas en Analítica. */
const VISTAS: { id: VistaAnalitica; nombre: string; conPeriodo: boolean }[] = [
  { id: 'vencidos', nombre: 'Más de 3 horas', conPeriodo: false },
  { id: 'sinResolver', nombre: 'Sin resolver', conPeriodo: false },
  { id: 'abiertos', nombre: 'Abiertos del período', conPeriodo: true },
  { id: 'sinAsignar', nombre: 'Sin asignar', conPeriodo: false },
  { id: 'atendidos', nombre: 'Atendidos del período', conPeriodo: true },
];

function fechaLocal(iso: string) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function ListaTicketsAnalitica({
  tickets,
  vista,
  onCambiarVista,
  rango,
}: {
  tickets: TicketLista[];
  vista: VistaAnalitica;
  onCambiarVista: (v: VistaAnalitica) => void;
  rango: { desde?: string; hasta?: string };
}) {
  const router = useRouter();
  const [pagina, setPagina] = useState(1);

  const listas = useMemo(() => {
    const enPeriodo = (t: TicketLista) => {
      const dia = fechaLocal(t.fechaCreacion);
      return (!rango.desde || dia >= rango.desde) && (!rango.hasta || dia <= rango.hasta);
    };
    const abiertos = tickets.filter((t) => esAbiertoTicket(t.idEstado));
    const r: Record<VistaAnalitica, TicketLista[]> = {
      vencidos: abiertos.filter((t) => esVencido(t)),
      sinResolver: abiertos,
      abiertos: abiertos.filter(enPeriodo),
      sinAsignar: abiertos.filter((t) => t.idTecnico === null),
      atendidos: tickets.filter((t) => !esAbiertoTicket(t.idEstado) && enPeriodo(t)),
    };
    /* Los más antiguos primero, salvo los atendidos (más recientes primero). */
    for (const k of Object.keys(r) as VistaAnalitica[]) {
      r[k] = [...r[k]].sort((a, b) => {
        const d = new Date(a.fechaCreacion).getTime() - new Date(b.fechaCreacion).getTime();
        return k === 'atendidos' ? -d : d;
      });
    }
    return r;
  }, [tickets, rango]);

  useEffect(() => setPagina(1), [vista, rango]);

  const pag = paginar(listas[vista], pagina);

  return (
    <div id="lista-tickets" className="mt-6 scroll-mt-6 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
      <div className="border-b border-slate-100 px-5 pt-4">
        <h2 className="text-base font-semibold text-slate-900">Tickets</h2>
        <p className="text-xs text-slate-500">Haga clic en un cuadro de arriba o en una pestaña para filtrar.</p>
        <div className="-mb-px mt-3 flex gap-1 overflow-x-auto">
          {VISTAS.map((v) => {
            const activa = v.id === vista;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => onCambiarVista(v.id)}
                className={`shrink-0 border-b-2 px-3 py-2 text-sm font-semibold transition ${
                  activa ? 'border-[#1d4ed8] text-[#1d4ed8]' : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {v.nombre}
                <span className={`ml-1.5 rounded-full px-1.5 text-xs tabular-nums ${activa ? 'bg-blue-50' : 'bg-slate-100'}`}>
                  {listas[v.id].length}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {pag.items.length === 0 ? (
        <p className="px-5 py-10 text-center text-sm text-slate-500">No hay tickets en esta vista.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-3">Ticket</th>
                <th className="px-4 py-3">Área / categoría</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3">Prioridad</th>
                <th className="px-4 py-3">Responsable</th>
                <th className="px-4 py-3 text-right">Creado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pag.items.map((t) => (
                <tr
                  key={t.idTicket}
                  onClick={() => router.push(`/tickets/${t.idTicket}`)}
                  className={`cursor-pointer transition hover:bg-slate-50/80 ${claseFilaUrgente(t)}`}
                >
                  <td className="max-w-xs px-5 py-3">
                    <p className="font-semibold text-[#1d4ed8]">{t.codigo}</p>
                    <p className="truncate text-slate-700">{t.titulo}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {rutaCategoria(t)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 ring-1 ring-inset ring-slate-200">
                      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: t.estado?.color ?? '#94a3b8' }} />
                      {t.estado?.nombre ?? `Estado ${t.idEstado}`}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <span className={`rounded px-2 py-0.5 text-xs font-semibold ${clasePrioridad(t)}`}>
                      {t.prioridad?.nombre ?? '—'}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                    {nombreVisible(t.tecnico) ?? <span className="font-semibold text-[#dc2626]">Sin asignar</span>}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right text-slate-500 tabular-nums">
                    {new Date(t.fechaCreacion).toLocaleString('es-GT', {
                      day: '2-digit',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="px-5 pb-4">
        <Paginacion paginaActual={pag.paginaActual} totalPaginas={pag.totalPaginas} onCambiar={setPagina} />
      </div>
    </div>
  );
}
