'use client';

import { useEffect, useState } from 'react';

interface Agente {
  id: number;
  usuario: string;
  idRol: number;
}

interface Prioridad {
  idPrioridad: number;
  nombre: string;
  activo?: boolean;
}

interface PanelAsignacionProps {
  idTicket: number;
  idUsuario: number;
  idTecnicoActual: number | null;
  idPrioridadActual: number | null;
  idEstadoActual: number;
  onActualizado: (mensaje: string) => void | Promise<void>;
  onError: (mensaje: string) => void;
}

const NOMBRE_ROL: Record<number, string> = {
  2: 'Técnico',
  6: 'Supervisor',
  7: 'Administrador',
};

async function leerError(respuesta: Response, porDefecto: string) {
  const data = await respuesta.json().catch(() => null);

  if (data?.message) {
    return Array.isArray(data.message)
      ? data.message.join(', ')
      : data.message;
  }

  return porDefecto;
}

/*
 * Permite a cualquier agente tomar el ticket
 * o asignarlo / reasignarlo a otro agente.
 */
export default function PanelAsignacion({
  idTicket,
  idUsuario,
  idTecnicoActual,
  idPrioridadActual,
  idEstadoActual,
  onActualizado,
  onError,
}: PanelAsignacionProps) {
  const [agentes, setAgentes] = useState<Agente[]>([]);
  const [prioridades, setPrioridades] = useState<Prioridad[]>([]);
  const [idAgente, setIdAgente] = useState<string>(
    idTecnicoActual ? String(idTecnicoActual) : '',
  );
  const [idPrioridad, setIdPrioridad] = useState<string>(
    idPrioridadActual ? String(idPrioridadActual) : '',
  );
  const [procesando, setProcesando] = useState(false);

  useEffect(() => {
    setIdAgente(idTecnicoActual ? String(idTecnicoActual) : '');
    setIdPrioridad(idPrioridadActual ? String(idPrioridadActual) : '');
  }, [idTecnicoActual, idPrioridadActual]);

  useEffect(() => {
    const token = localStorage.getItem('access_token');

    if (!token) return;

    const headers = { Authorization: `Bearer ${token}` };

    Promise.all([
      fetch(`${process.env.NEXT_PUBLIC_API_URL}/usuarios/tecnicos`, {
        headers,
      }).then((r) => (r.ok ? r.json() : [])),
      fetch(`${process.env.NEXT_PUBLIC_API_URL}/prioridades/activas`, {
        headers,
      }).then((r) => (r.ok ? r.json() : [])),
    ])
      .then(([listaAgentes, listaPrioridades]) => {
        setAgentes(Array.isArray(listaAgentes) ? listaAgentes : []);
        setPrioridades(
          Array.isArray(listaPrioridades)
            ? listaPrioridades.filter(
                (p: Prioridad) => p.activo !== false,
              )
            : [],
        );
      })
      .catch(() => undefined);
  }, []);

  async function tomarTicket() {
    const token = localStorage.getItem('access_token');
    if (!token) return;

    setProcesando(true);

    try {
      const respuesta = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/tickets/${idTicket}/asignarme`,
        {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${token}` },
        },
      );

      if (!respuesta.ok) {
        onError(await leerError(respuesta, 'No fue posible tomar el ticket.'));
        return;
      }

      await onActualizado('Ahora usted es responsable de este ticket.');
    } catch {
      onError('No fue posible conectar con el servidor.');
    } finally {
      setProcesando(false);
    }
  }

  async function asignar() {
    const token = localStorage.getItem('access_token');
    if (!token) return;

    if (!idAgente || !idPrioridad) {
      onError('Seleccione el responsable y la prioridad.');
      return;
    }

    setProcesando(true);

    try {
      const respuesta = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/tickets/${idTicket}/atencion`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            idTecnico: Number(idAgente),
            idPrioridad: Number(idPrioridad),
            idEstado: [1, 2].includes(idEstadoActual) ? 3 : idEstadoActual,
          }),
        },
      );

      if (!respuesta.ok) {
        onError(
          await leerError(respuesta, 'No fue posible asignar el ticket.'),
        );
        return;
      }

      await onActualizado('Asignación actualizada correctamente.');
    } catch {
      onError('No fue posible conectar con el servidor.');
    } finally {
      setProcesando(false);
    }
  }

  const esMio = idTecnicoActual === idUsuario;

  const sinCambios =
    String(idTecnicoActual ?? '') === idAgente &&
    String(idPrioridadActual ?? '') === idPrioridad;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
      <div className="mb-4 h-1 w-10 rounded-full bg-[#EC2328]" />

      <h2 className="text-lg font-bold text-[#1F4697]">Asignación</h2>

      <p className="mt-1 text-sm text-[#61605E]">
        {idTecnicoActual
          ? esMio
            ? 'Usted es el responsable de este ticket.'
            : 'Puede tomar el ticket o reasignarlo a otro agente.'
          : 'El ticket no tiene responsable.'}
      </p>

      {!esMio && (
        <button
          type="button"
          onClick={tomarTicket}
          disabled={procesando}
          className="mt-4 w-full rounded-lg bg-[#EC2328] px-4 py-3 font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-slate-400"
        >
          {procesando ? 'Procesando...' : 'Tomar ticket'}
        </button>
      )}

      <label
        htmlFor="agente"
        className="mb-2 mt-5 block text-sm font-semibold text-slate-700"
      >
        Responsable
      </label>

      <select
        id="agente"
        value={idAgente}
        onChange={(e) => setIdAgente(e.target.value)}
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none transition focus:border-[#1F4697] focus:ring-2 focus:ring-blue-100"
      >
        <option value="">Seleccione un agente</option>
        {agentes.map((agente) => (
          <option key={agente.id} value={agente.id}>
            {agente.usuario}
            {NOMBRE_ROL[agente.idRol] ? ` (${NOMBRE_ROL[agente.idRol]})` : ''}
          </option>
        ))}
      </select>

      <label
        htmlFor="prioridadAsignacion"
        className="mb-2 mt-4 block text-sm font-semibold text-slate-700"
      >
        Prioridad
      </label>

      <select
        id="prioridadAsignacion"
        value={idPrioridad}
        onChange={(e) => setIdPrioridad(e.target.value)}
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none transition focus:border-[#1F4697] focus:ring-2 focus:ring-blue-100"
      >
        <option value="">Seleccione una prioridad</option>
        {prioridades.map((prioridad) => (
          <option key={prioridad.idPrioridad} value={prioridad.idPrioridad}>
            {prioridad.nombre}
          </option>
        ))}
      </select>

      <button
        type="button"
        onClick={asignar}
        disabled={procesando || !idAgente || !idPrioridad || sinCambios}
        className="mt-4 w-full rounded-lg bg-[#1F4697] px-4 py-3 font-semibold text-white transition hover:bg-blue-900 disabled:cursor-not-allowed disabled:bg-slate-400"
      >
        {procesando ? 'Guardando...' : 'Guardar asignación'}
      </button>
    </div>
  );
}
