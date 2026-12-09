/*
 * Tickets urgentes y vencidos.
 *
 * - Vencido: superó 3 horas hábiles de atención sin resolverse (sin contar
 *   el tiempo en estados de espera). El servidor lo marca con fechaEscalado
 *   y le pone prioridad Urgente.
 * - En espera: está en un estado de espera (inicioPausa); no cuenta como
 *   atrasado mientras tanto.
 */
interface TicketUrgencia {
  idEstado: number;
  fechaEscalado?: string | null;
  inicioPausa?: string | null;
  prioridad?: { nombre: string } | null;
}

export const esAbiertoTicket = (idEstado: number) => idEstado !== 5 && idEstado !== 6;

export function enEspera(t: TicketUrgencia) {
  return !!t.inicioPausa && esAbiertoTicket(t.idEstado);
}

export function esVencido(t: TicketUrgencia) {
  return !!t.fechaEscalado && !t.inicioPausa && esAbiertoTicket(t.idEstado);
}

export function esUrgente(t: TicketUrgencia) {
  return esAbiertoTicket(t.idEstado) && (esVencido(t) || t.prioridad?.nombre?.trim().toLowerCase() === 'urgente');
}

/* Insignia de prioridad: rojo si es urgente. */
export function clasePrioridad(t: TicketUrgencia) {
  return esUrgente(t)
    ? 'bg-red-600 text-white'
    : 'bg-slate-100 text-slate-600';
}

/* Fondo de fila para tickets urgentes. */
export function claseFilaUrgente(t: TicketUrgencia) {
  return esUrgente(t) ? 'bg-red-50/70 border-l-4 border-l-red-600' : '';
}
