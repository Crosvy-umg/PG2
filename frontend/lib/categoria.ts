/*
 * Texto "Área › Categoría › Subcategoría" de un ticket.
 */
export interface TicketClasificado {
  area?: { nombre: string } | null;
  categoria?: {
    nombre: string;
    padre?: { nombre: string } | null;
  } | null;
}

export function rutaCategoria(
  ticket: TicketClasificado,
  incluirArea = true,
): string {
  const partes = [
    incluirArea ? ticket.area?.nombre : null,
    ticket.categoria?.padre?.nombre,
    ticket.categoria?.nombre,
  ].filter(Boolean);

  return partes.length ? partes.join(' › ') : 'Sin categoría';
}
