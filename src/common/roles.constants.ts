/*
 * Identificadores y nombres de los roles
 * registrados en la tabla `roles`.
 */
export const ID_ROL = {
  SOLICITANTE: 1,
  TECNICO: 2,
  SUPERVISOR: 6,
  ADMINISTRADOR: 7,
} as const;

export const ROL = {
  SOLICITANTE: 'Solicitante',
  TECNICO: 'Técnico',
  SUPERVISOR: 'Supervisor',
  ADMINISTRADOR: 'Administrador',
} as const;

/*
 * Agentes: usuarios con acceso a la consola
 * de soporte. Pueden ver todos los tickets,
 * tomarlos, asignarlos y resolverlos.
 */
export const IDS_ROLES_AGENTE: number[] = [
  ID_ROL.TECNICO,
  ID_ROL.SUPERVISOR,
  ID_ROL.ADMINISTRADOR,
];

export const ROLES_AGENTE: string[] = [
  ROL.TECNICO,
  ROL.SUPERVISOR,
  ROL.ADMINISTRADOR,
];

export function esAgente(rol: string | null | undefined): boolean {
  return !!rol && ROLES_AGENTE.includes(rol);
}

/*
 * Identificadores de la tabla `estados`.
 */
export const ESTADO = {
  NUEVO: 1,
  EN_REVISION: 2,
  EN_ATENCION: 3,
  PENDIENTE: 4,
  RESUELTO: 5,
  CERRADO: 6,
} as const;

export const NOMBRE_ESTADO: Record<number, string> = {
  1: 'Nuevo',
  2: 'En revisión',
  3: 'En atención',
  4: 'Pendiente',
  5: 'Resuelto',
  6: 'Cerrado',
};

/*
 * Estados en los que el ticket sigue abierto
 * y puede ser trabajado por un agente.
 */
export const ESTADOS_ABIERTOS: number[] = [
  ESTADO.NUEVO,
  ESTADO.EN_REVISION,
  ESTADO.EN_ATENCION,
  ESTADO.PENDIENTE,
];

/* Días en Resuelto tras los cuales el ticket se cierra solo. */
export const DIAS_CIERRE_AUTOMATICO = 2;
