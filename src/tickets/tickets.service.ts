import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';

import { In, IsNull, LessThanOrEqual, Repository } from 'typeorm';

import { randomBytes } from 'crypto';

import { Ticket } from './entities/ticket.entity';

import { CreateTicketDto } from './dto/create-ticket.dto';

import { CreateTicketPublicoDto } from './dto/create-ticket-publico.dto';

import { UpdateAtencionTicketDto } from './dto/update-atencion-ticket.dto';

import { UpdateEstadoTicketDto } from './dto/update-estado-ticket.dto';

import { ReabrirTicketDto } from './dto/reabrir-ticket.dto';

import { Prioridad } from '../prioridades/entities/prioridad.entity';

import { Categoria } from '../categorias/entities/categoria.entity';

import { User } from '../users/entities/user.entity';

import { BitacoraService } from '../bitacora/bitacora.service';

import { NotificacionesService } from '../notificaciones/notificaciones.service';

import { AdjuntosTicketService } from './adjuntos-ticket.service';

import { CategoriasService } from '../categorias/categorias.service';

import { ReclasificarTicketDto } from './dto/reclasificar-ticket.dto';

import {
  ORIGEN_PLATAFORMA,
  ORIGEN_PORTAL,
  TicketsNotificadorService,
} from './tickets-notificador.service';

import {
  DIAS_CIERRE_AUTOMATICO,
  ESTADO,
  ESTADOS_ABIERTOS,
  IDS_ROLES_AGENTE,
  NOMBRE_ESTADO,
  ROL,
  esAgente,
} from '../common/roles.constants';

@Injectable()
export class TicketsService {
  constructor(
    @InjectRepository(Ticket)
    private readonly ticketRepository: Repository<Ticket>,

    @InjectRepository(Prioridad)
    private readonly prioridadRepository: Repository<Prioridad>,

    @InjectRepository(Categoria)
    private readonly categoriaRepository: Repository<Categoria>,

    @InjectRepository(User)
    private readonly userRepository: Repository<User>,

    private readonly bitacoraService: BitacoraService,

    private readonly notificacionesService: NotificacionesService,

    private readonly adjuntosTicketService: AdjuntosTicketService,

    private readonly notificador: TicketsNotificadorService,

    private readonly categoriasService: CategoriasService,
  ) {}

  /*
   * Relaciones adicionales para mostrar la ruta
   * completa de la categoría (padre › categoría).
   */
  private readonly relaciones = {
    categoria: { padre: true },
  };

  /* ------------------------------------------------------------------
   * Utilidades
   * ------------------------------------------------------------------ */

  private nombreEstado(idEstado: number): string {
    return NOMBRE_ESTADO[idEstado] ?? `ID ${idEstado}`;
  }

  private async obtenerTicket(idTicket: number): Promise<Ticket> {
    const ticket = await this.ticketRepository.findOne({
      where: { idTicket },
      relations: this.relaciones,
    });

    if (!ticket) {
      throw new NotFoundException('El ticket no existe');
    }

    return ticket;
  }

  private async obtenerAgenteActivo(idUsuario: number): Promise<User> {
    const agente = await this.userRepository.findOne({
      where: { id: idUsuario },
    });

    if (!agente) {
      throw new BadRequestException('El agente seleccionado no existe');
    }

    if (!agente.activo) {
      throw new BadRequestException('El agente seleccionado está inactivo');
    }

    if (!agente.idRol || !IDS_ROLES_AGENTE.includes(agente.idRol)) {
      throw new BadRequestException(
        'El usuario seleccionado no es Técnico, Supervisor ni Administrador',
      );
    }

    return agente;
  }

  private async validarCategoria(idCategoria: number) {
    return this.categoriasService.validarParaTicket(idCategoria);
  }

  /*
   * Guarda el ticket y le asigna el código TK-#### a partir
   * de su id autoincremental (evita códigos duplicados cuando
   * se crean dos tickets al mismo tiempo).
   */
  private async guardarConCodigo(datos: Partial<Ticket>): Promise<Ticket> {
    const codigoTemporal = `TMP-${randomBytes(8).toString('hex')}`;

    let guardado: Ticket;

    try {
      guardado = await this.ticketRepository.save(
        this.ticketRepository.create({
          ...datos,
          codigo: codigoTemporal,
        }),
      );
    } catch {
      throw new BadRequestException(
        'No fue posible registrar el ticket. Verifique los datos relacionados.',
      );
    }

    const codigo = `TK-${String(guardado.idTicket).padStart(4, '0')}`;

    await this.ticketRepository.update(guardado.idTicket, { codigo });

    guardado.codigo = codigo;

    return guardado;
  }

  /*
   * Notificación interna (campana) a todos los agentes activos
   * cuando entra un ticket nuevo.
   */
  private async notificarAgentesNuevoTicket(ticket: Ticket) {
    const agentes = await this.userRepository.find({
      where: {
        idRol: In(IDS_ROLES_AGENTE),
        activo: true,
      },
    });

    await Promise.all(
      agentes.map((agente) =>
        this.notificacionesService.crear(
          agente.id,
          'Nuevo ticket registrado',
          `Se creó el ticket ${ticket.codigo}: ${ticket.titulo}.`,
          ticket.idTicket,
        ),
      ),
    );
  }

  private async notificarInterno(
    idUsuario: number | null | undefined,
    idActor: number | null,
    titulo: string,
    mensaje: string,
    idTicket: number,
  ) {
    if (!idUsuario || idUsuario === idActor) {
      return;
    }

    await this.notificacionesService.crear(
      idUsuario,
      titulo,
      mensaje,
      idTicket,
    );
  }

  /* ------------------------------------------------------------------
   * Creación
   * ------------------------------------------------------------------ */

  /*
   * Ticket creado por un usuario autenticado (cualquier rol).
   */
  async create(createTicketDto: CreateTicketDto, idSolicitante: number) {
    const categoria = await this.validarCategoria(createTicketDto.idCategoria);

    const ticketGuardado = await this.guardarConCodigo({
      titulo: createTicketDto.titulo,
      descripcion: createTicketDto.descripcion,
      impacto: createTicketDto.impacto ?? 'No aplica',
      urgencia: createTicketDto.urgencia,
      idSolicitante,
      correoSolicitante: null,
      origen: ORIGEN_PLATAFORMA,
      tokenPublico: null,
      idTecnico: null,
      idCategoria: createTicketDto.idCategoria,
      idArea: categoria.idArea,
      idPrioridad: null,
      idEstado: ESTADO.NUEVO,
      fechaCierre: null,
      resolucion: null,
      fechaResolucion: null,
    });

    await this.bitacoraService.registrar(
      ticketGuardado.idTicket,
      idSolicitante,
      'Ticket creado',
      `Se creó el ticket ${ticketGuardado.codigo} en estado Nuevo.`,
    );

    await this.notificarAgentesNuevoTicket(ticketGuardado);

    await this.notificador.ticketCreado(ticketGuardado.idTicket);

    return this.obtenerTicket(ticketGuardado.idTicket);
  }

  /*
   * Ticket creado desde el portal público, sin cuenta.
   */
  async crearDesdePortal(
    dto: CreateTicketPublicoDto,
    archivos: Express.Multer.File[] = [],
  ) {
    const categoria = await this.validarCategoria(dto.idCategoria);

    const correo = dto.correo.trim().toLowerCase();
    const tokenPublico = randomBytes(24).toString('hex');

    const ticketGuardado = await this.guardarConCodigo({
      titulo: dto.asunto.trim(),
      descripcion: dto.descripcion.trim(),
      impacto: 'Por definir',
      urgencia: 'Por definir',
      idSolicitante: null,
      correoSolicitante: correo,
      origen: ORIGEN_PORTAL,
      tokenPublico,
      idTecnico: null,
      idCategoria: dto.idCategoria,
      idArea: categoria.idArea,
      idPrioridad: null,
      idEstado: ESTADO.NUEVO,
      fechaCierre: null,
      resolucion: null,
      fechaResolucion: null,
    });

    await this.bitacoraService.registrar(
      ticketGuardado.idTicket,
      null,
      'Ticket creado',
      `Se creó el ticket ${ticketGuardado.codigo} desde el portal público por ${correo}.`,
    );

    if (archivos.length > 0) {
      await this.adjuntosTicketService.registrarArchivos(
        ticketGuardado.idTicket,
        archivos,
        null,
      );
    }

    await this.notificarAgentesNuevoTicket(ticketGuardado);

    await this.notificador.ticketCreado(ticketGuardado.idTicket);

    return {
      codigo: ticketGuardado.codigo,
      correo,
      enlaceSeguimiento: this.notificador.urlSeguimiento(
        ticketGuardado.codigo,
        tokenPublico,
      ),
      mensaje: `Su ticket ${ticketGuardado.codigo} fue registrado. Le enviamos la confirmación a ${correo}.`,
    };
  }

  /* ------------------------------------------------------------------
   * Consultas
   * ------------------------------------------------------------------ */

  async findAll() {
    return this.ticketRepository.find({
      relations: this.relaciones,
      order: { idTicket: 'DESC' },
    });
  }

  async findBySolicitante(idSolicitante: number) {
    return this.ticketRepository.find({
      where: { idSolicitante },
      relations: this.relaciones,
      order: { idTicket: 'DESC' },
    });
  }

  async findOne(idTicket: number, idUsuario: number, rol: string) {
    const ticket = await this.obtenerTicket(idTicket);

    if (esAgente(rol)) {
      return ticket;
    }

    if (rol === ROL.SOLICITANTE && ticket.idSolicitante === idUsuario) {
      return ticket;
    }

    throw new ForbiddenException(
      'No tiene permisos para consultar este ticket',
    );
  }

  async findByTecnico(idTecnico: number) {
    return this.ticketRepository.find({
      where: { idTecnico },
      relations: this.relaciones,
      order: { idTicket: 'DESC' },
    });
  }

  /*
   * Tickets sin responsable y aún abiertos.
   */
  async findDisponibles() {
    return this.ticketRepository.find({
      where: {
        idTecnico: IsNull(),
        idEstado: In(ESTADOS_ABIERTOS),
      },
      relations: this.relaciones,
      order: { idTicket: 'DESC' },
    });
  }

  async findBitacora(idTicket: number, idUsuario: number, rol: string) {
    await this.findOne(idTicket, idUsuario, rol);

    return this.bitacoraService.findByTicket(idTicket);
  }

  /* ------------------------------------------------------------------
   * Asignación
   * ------------------------------------------------------------------ */

  /*
   * Cualquier agente puede tomar un ticket abierto, esté libre
   * o asignado a otra persona. La actualización es condicional
   * para que dos agentes no lo tomen al mismo tiempo.
   */
  async asignarmeTicket(idTicket: number, idAgente: number) {
    const agente = await this.obtenerAgenteActivo(idAgente);
    const ticket = await this.obtenerTicket(idTicket);

    if (!ESTADOS_ABIERTOS.includes(ticket.idEstado)) {
      throw new BadRequestException(
        'Solo se pueden tomar tickets abiertos (no resueltos ni cerrados)',
      );
    }

    if (ticket.idTecnico === idAgente) {
      throw new BadRequestException('El ticket ya está asignado a usted');
    }

    const anterior = ticket.tecnico?.usuario ?? null;
    const idAnterior = ticket.idTecnico;

    const nuevoEstado = [ESTADO.NUEVO, ESTADO.EN_REVISION].includes(
      ticket.idEstado as 1 | 2,
    )
      ? ESTADO.EN_ATENCION
      : ticket.idEstado;

    const consulta = this.ticketRepository
      .createQueryBuilder()
      .update(Ticket)
      .set({ idTecnico: idAgente, idEstado: nuevoEstado })
      .where('idTicket = :idTicket', { idTicket })
      .andWhere('idEstado = :estadoActual', {
        estadoActual: ticket.idEstado,
      });

    if (idAnterior === null) {
      consulta.andWhere('idTecnico IS NULL');
    } else {
      consulta.andWhere('idTecnico = :idAnterior', { idAnterior });
    }

    const resultado = await consulta.execute();

    if (!resultado.affected) {
      throw new BadRequestException(
        'El ticket cambió mientras lo tomaba. Actualice la página e intente de nuevo.',
      );
    }

    await this.bitacoraService.registrar(
      idTicket,
      idAgente,
      'Ticket autoasignado',
      anterior
        ? `${agente.nombre || agente.usuario} tomó el ticket (antes asignado a ${anterior}). Estado: ${this.nombreEstado(nuevoEstado)}.`
        : `${agente.nombre || agente.usuario} se autoasignó el ticket. Estado: ${this.nombreEstado(nuevoEstado)}.`,
    );

    await this.notificarInterno(
      idAnterior,
      idAgente,
      'Ticket reasignado',
      `${agente.nombre || agente.usuario} tomó el ticket ${ticket.codigo}: ${ticket.titulo}.`,
      idTicket,
    );

    await this.notificarInterno(
      ticket.idSolicitante,
      idAgente,
      'Ticket asignado',
      `Su ticket ${ticket.codigo} fue asignado a ${agente.nombre || agente.usuario}.`,
      idTicket,
    );

    await this.notificador.ticketAsignado(idTicket, idAgente);

    return this.obtenerTicket(idTicket);
  }

  /*
   * Asignar o reasignar responsable, prioridad y estado.
   * Disponible para cualquier agente.
   */
  async gestionarAtencion(
    idTicket: number,
    dto: UpdateAtencionTicketDto,
    idUsuario: number,
  ) {
    const ticket = await this.obtenerTicket(idTicket);

    if (!ESTADOS_ABIERTOS.includes(ticket.idEstado)) {
      throw new BadRequestException(
        'Un ticket Resuelto o Cerrado no puede reasignarse. Reábralo primero.',
      );
    }

    if (
      ![ESTADO.EN_REVISION, ESTADO.EN_ATENCION, ESTADO.PENDIENTE].includes(
        dto.idEstado as 2 | 3 | 4,
      )
    ) {
      throw new BadRequestException(
        'Desde la asignación solo se puede colocar el ticket En revisión, En atención o Pendiente',
      );
    }

    const agente = await this.obtenerAgenteActivo(dto.idTecnico);

    const prioridad = await this.prioridadRepository.findOne({
      where: { idPrioridad: dto.idPrioridad },
    });

    if (!prioridad) {
      throw new BadRequestException('La prioridad seleccionada no existe');
    }

    if (!prioridad.activo) {
      throw new BadRequestException('La prioridad seleccionada está inactiva');
    }

    const cambioResponsable = ticket.idTecnico !== dto.idTecnico;
    const idAnterior = ticket.idTecnico;

    await this.ticketRepository.update(idTicket, {
      idTecnico: dto.idTecnico,
      idPrioridad: dto.idPrioridad,
      idEstado: dto.idEstado,
    });

    await this.bitacoraService.registrar(
      idTicket,
      idUsuario,
      cambioResponsable ? 'Ticket asignado' : 'Atención actualizada',
      `Responsable: ${agente.nombre || agente.usuario}. Prioridad: ${prioridad.nombre}. Estado: ${this.nombreEstado(dto.idEstado)}.`,
    );

    if (cambioResponsable) {
      await this.notificarInterno(
        dto.idTecnico,
        idUsuario,
        'Nuevo ticket asignado',
        `Se le asignó el ticket ${ticket.codigo}: ${ticket.titulo}. Prioridad: ${prioridad.nombre}.`,
        idTicket,
      );

      await this.notificarInterno(
        idAnterior,
        idUsuario,
        'Ticket reasignado',
        `El ticket ${ticket.codigo} fue reasignado a ${agente.nombre || agente.usuario}.`,
        idTicket,
      );

      await this.notificarInterno(
        ticket.idSolicitante,
        idUsuario,
        'Ticket asignado',
        `Su ticket ${ticket.codigo} fue asignado a ${agente.nombre || agente.usuario}.`,
        idTicket,
      );

      await this.notificador.ticketAsignado(idTicket, idUsuario);
    }

    return this.obtenerTicket(idTicket);
  }

  /* ------------------------------------------------------------------
   * Estados
   * ------------------------------------------------------------------ */

  /*
   * Cambio de estado por cualquier agente.
   *
   * Abierto (Nuevo, En revisión, En atención, Pendiente)
   *   -> En revisión, En atención, Pendiente, Resuelto
   * Resuelto -> Cerrado | En atención (reabrir)
   * Cerrado  -> En atención (reabrir)
   */
  async actualizarEstado(
    idTicket: number,
    idUsuario: number,
    dto: UpdateEstadoTicketDto,
  ) {
    const ticket = await this.obtenerTicket(idTicket);
    const actor = await this.obtenerAgenteActivo(idUsuario);

    const estadoActual = ticket.idEstado;
    const estadoNuevo = dto.idEstado;

    if (!NOMBRE_ESTADO[estadoNuevo]) {
      throw new BadRequestException('El estado indicado no es válido');
    }

    if (estadoActual === estadoNuevo) {
      throw new BadRequestException('El ticket ya se encuentra en ese estado');
    }

    const transiciones: Record<number, number[]> = {
      [ESTADO.NUEVO]: [2, 3, 4, 5],
      [ESTADO.EN_REVISION]: [3, 4, 5],
      [ESTADO.EN_ATENCION]: [2, 4, 5],
      [ESTADO.PENDIENTE]: [2, 3, 5],
      [ESTADO.RESUELTO]: [3, 6],
      [ESTADO.CERRADO]: [3],
    };

    if (!(transiciones[estadoActual] ?? []).includes(estadoNuevo)) {
      throw new BadRequestException(
        `No se permite cambiar de ${this.nombreEstado(estadoActual)} a ${this.nombreEstado(estadoNuevo)}`,
      );
    }

    /* Resolver */
    if (estadoNuevo === ESTADO.RESUELTO) {
      const resolucion = dto.resolucion?.trim() ?? '';

      if (!resolucion) {
        throw new BadRequestException(
          'Debe registrar la solución antes de marcar el ticket como Resuelto',
        );
      }

      const idTecnico = ticket.idTecnico ?? idUsuario;

      await this.ticketRepository.update(idTicket, {
        idEstado: ESTADO.RESUELTO,
        idTecnico,
        resolucion,
        fechaResolucion: new Date(),
        fechaCierre: null,
      });

      await this.bitacoraService.registrar(
        idTicket,
        idUsuario,
        'Ticket resuelto',
        `${actor.nombre || actor.usuario} cambió el estado de ${this.nombreEstado(estadoActual)} a Resuelto. Solución: ${resolucion}`,
      );

      await this.notificarInterno(
        ticket.idSolicitante,
        idUsuario,
        'Solución pendiente de confirmación',
        `El ticket ${ticket.codigo}: ${ticket.titulo} fue marcado como Resuelto. Revise la solución para confirmarla o reabrir el ticket. Si no responde en ${DIAS_CIERRE_AUTOMATICO} días, se cerrará automáticamente.`,
        idTicket,
      );

      await this.notificarInterno(
        ticket.idTecnico,
        idUsuario,
        'Ticket resuelto',
        `${actor.nombre || actor.usuario} resolvió el ticket ${ticket.codigo}.`,
        idTicket,
      );

      await this.notificador.ticketResuelto(idTicket, idUsuario);

      return this.obtenerTicket(idTicket);
    }

    /* Cerrar */
    if (estadoNuevo === ESTADO.CERRADO) {
      await this.ticketRepository.update(idTicket, {
        idEstado: ESTADO.CERRADO,
        fechaCierre: new Date(),
      });

      await this.bitacoraService.registrar(
        idTicket,
        idUsuario,
        'Ticket cerrado',
        `${actor.nombre || actor.usuario} cerró el ticket.`,
      );

      await this.notificarInterno(
        ticket.idSolicitante,
        idUsuario,
        'Ticket cerrado',
        `El ticket ${ticket.codigo}: ${ticket.titulo} fue cerrado.`,
        idTicket,
      );

      await this.notificarInterno(
        ticket.idTecnico,
        idUsuario,
        'Ticket cerrado',
        `${actor.nombre || actor.usuario} cerró el ticket ${ticket.codigo}.`,
        idTicket,
      );

      await this.notificador.ticketCerrado(idTicket, idUsuario);

      return this.obtenerTicket(idTicket);
    }

    /* Reabrir */
    if (
      estadoActual === ESTADO.RESUELTO ||
      estadoActual === ESTADO.CERRADO
    ) {
      const motivo = dto.motivo?.trim() || null;

      await this.reabrir(ticket, idUsuario, actor.usuario, motivo);

      return this.obtenerTicket(idTicket);
    }

    /* Cambio entre estados abiertos */
    await this.ticketRepository.update(idTicket, { idEstado: estadoNuevo });

    await this.bitacoraService.registrar(
      idTicket,
      idUsuario,
      'Estado actualizado',
      `${actor.nombre || actor.usuario} cambió el estado de ${this.nombreEstado(estadoActual)} a ${this.nombreEstado(estadoNuevo)}.`,
    );

    await this.notificarInterno(
      ticket.idSolicitante,
      idUsuario,
      'Estado de ticket actualizado',
      `El ticket ${ticket.codigo}: ${ticket.titulo} cambió de ${this.nombreEstado(estadoActual)} a ${this.nombreEstado(estadoNuevo)}.`,
      idTicket,
    );

    return this.obtenerTicket(idTicket);
  }

  private async reabrir(
    ticket: Ticket,
    idActor: number | null,
    nombreActor: string,
    motivo: string | null,
  ) {
    const resolucionAnterior =
      ticket.resolucion?.trim() || 'Sin solución registrada';

    await this.ticketRepository.update(ticket.idTicket, {
      idEstado: ESTADO.EN_ATENCION,
      resolucion: null,
      fechaResolucion: null,
      fechaCierre: null,
    });

    await this.bitacoraService.registrar(
      ticket.idTicket,
      idActor,
      'Ticket reabierto',
      `${nombreActor} reabrió el ticket (estaba ${this.nombreEstado(ticket.idEstado)}).${
        motivo ? ` Motivo: ${motivo}.` : ''
      } Solución anterior: ${resolucionAnterior}`,
    );

    await this.notificarInterno(
      ticket.idTecnico,
      idActor,
      'El ticket requiere nueva atención',
      `El ticket ${ticket.codigo}: ${ticket.titulo} fue reabierto.${
        motivo ? ` Motivo: ${motivo}` : ''
      }`,
      ticket.idTicket,
    );

    await this.notificarInterno(
      ticket.idSolicitante,
      idActor,
      'Ticket reabierto',
      `El ticket ${ticket.codigo}: ${ticket.titulo} fue reabierto y regresó a atención.`,
      ticket.idTicket,
    );

    await this.notificador.ticketReabierto(ticket.idTicket, idActor, motivo);
  }

  /*
   * Cierra los tickets que llevan DIAS_CIERRE_AUTOMATICO días en
   * Resuelto sin que el solicitante confirme ni reabra.
   * Devuelve cuántos se cerraron.
   */
  async cerrarResueltosVencidos(): Promise<number> {
    const limite = new Date(
      Date.now() - DIAS_CIERRE_AUTOMATICO * 24 * 60 * 60 * 1000,
    );

    const vencidos = await this.ticketRepository.find({
      where: {
        idEstado: ESTADO.RESUELTO,
        fechaResolucion: LessThanOrEqual(limite),
      },
      order: { idTicket: 'ASC' },
    });

    let cerrados = 0;

    for (const ticket of vencidos) {
      /* Solo si sigue en Resuelto (evita cerrar uno reabierto en el momento). */
      const resultado = await this.ticketRepository.update(
        { idTicket: ticket.idTicket, idEstado: ESTADO.RESUELTO },
        { idEstado: ESTADO.CERRADO, fechaCierre: new Date() },
      );

      if (!resultado.affected) continue;
      cerrados++;

      await this.bitacoraService.registrar(
        ticket.idTicket,
        null,
        'Cierre automático',
        `El ticket se cerró automáticamente porque el solicitante no confirmó ni reabrió la solución en ${DIAS_CIERRE_AUTOMATICO} días.`,
      );

      await this.notificarInterno(
        ticket.idSolicitante,
        null,
        'Ticket cerrado automáticamente',
        `El ticket ${ticket.codigo}: ${ticket.titulo} se cerró automáticamente después de ${DIAS_CIERRE_AUTOMATICO} días en estado Resuelto.`,
        ticket.idTicket,
      );

      await this.notificarInterno(
        ticket.idTecnico,
        null,
        'Ticket cerrado automáticamente',
        `El ticket ${ticket.codigo} se cerró automáticamente: el solicitante no respondió en ${DIAS_CIERRE_AUTOMATICO} días.`,
        ticket.idTicket,
      );

      await this.notificador.ticketCerrado(ticket.idTicket, null);
    }

    return cerrados;
  }

  private async cerrarPorSolicitante(
    ticket: Ticket,
    idSolicitante: number | null,
    nombre: string,
  ) {
    if (ticket.idEstado !== ESTADO.RESUELTO) {
      throw new BadRequestException(
        'El ticket debe encontrarse en estado Resuelto para confirmar la solución',
      );
    }

    await this.ticketRepository.update(ticket.idTicket, {
      idEstado: ESTADO.CERRADO,
      fechaCierre: new Date(),
    });

    await this.bitacoraService.registrar(
      ticket.idTicket,
      idSolicitante,
      'Solución confirmada',
      `${nombre} confirmó que la solución fue satisfactoria. El ticket pasó de Resuelto a Cerrado.`,
    );

    await this.notificarInterno(
      ticket.idTecnico,
      idSolicitante,
      'Ticket cerrado por el solicitante',
      `El solicitante confirmó la solución del ticket ${ticket.codigo}: ${ticket.titulo}. El ticket fue cerrado.`,
      ticket.idTicket,
    );

    await this.notificador.ticketCerrado(ticket.idTicket, idSolicitante);
  }

  /*
   * Solicitante con cuenta confirma la solución: Resuelto -> Cerrado
   */
  async confirmarResolucion(idTicket: number, idSolicitante: number) {
    const ticket = await this.obtenerTicket(idTicket);

    if (ticket.idSolicitante !== idSolicitante) {
      throw new ForbiddenException(
        'No tiene permisos para confirmar la solución de este ticket',
      );
    }

    await this.cerrarPorSolicitante(ticket, idSolicitante, 'El solicitante');

    return this.obtenerTicket(idTicket);
  }

  /*
   * Solicitante con cuenta indica que el problema continúa:
   * Resuelto -> En atención
   */
  async reabrirTicket(
    idTicket: number,
    idSolicitante: number,
    reabrirTicketDto: ReabrirTicketDto,
  ) {
    const ticket = await this.obtenerTicket(idTicket);

    if (ticket.idSolicitante !== idSolicitante) {
      throw new ForbiddenException('No tiene permisos para reabrir este ticket');
    }

    if (ticket.idEstado !== ESTADO.RESUELTO) {
      throw new BadRequestException(
        'Solo un ticket en estado Resuelto puede regresar a atención',
      );
    }

    const motivo = reabrirTicketDto.motivo.trim();

    if (!motivo) {
      throw new BadRequestException(
        'Debe indicar el motivo por el cual el problema continúa',
      );
    }

    await this.reabrir(ticket, idSolicitante, 'El solicitante', motivo);

    return this.obtenerTicket(idTicket);
  }

  /* ------------------------------------------------------------------
   * Clasificación
   * ------------------------------------------------------------------ */

  rutaCategoria(ticket: Ticket): string {
    const padre = ticket.categoria?.padre?.nombre;
    const nombre = ticket.categoria?.nombre ?? '';
    return padre ? `${padre} › ${nombre}` : nombre;
  }

  /*
   * Cualquier agente puede mover el ticket a otra
   * área o categoría.
   */
  async reclasificar(
    idTicket: number,
    dto: ReclasificarTicketDto,
    idUsuario: number,
  ) {
    const ticket = await this.obtenerTicket(idTicket);
    const categoria = await this.validarCategoria(dto.idCategoria);

    if (ticket.idCategoria === categoria.idCategoria) {
      throw new BadRequestException(
        'El ticket ya se encuentra en esa categoría',
      );
    }

    const anterior = `${ticket.area?.nombre ?? 'Sin área'} › ${this.rutaCategoria(ticket)}`;

    await this.ticketRepository.update(idTicket, {
      idCategoria: categoria.idCategoria,
      idArea: categoria.idArea,
    });

    const actualizado = await this.obtenerTicket(idTicket);
    const nuevo = `${actualizado.area?.nombre ?? ''} › ${this.rutaCategoria(actualizado)}`;

    await this.bitacoraService.registrar(
      idTicket,
      idUsuario,
      'Ticket reclasificado',
      `Se movió de ${anterior} a ${nuevo}.`,
    );

    await this.notificarInterno(
      actualizado.idTecnico,
      idUsuario,
      'Ticket reclasificado',
      `El ticket ${actualizado.codigo} se movió a ${nuevo}.`,
      idTicket,
    );

    return actualizado;
  }

  /* ------------------------------------------------------------------
   * Portal público (seguimiento con token)
   * ------------------------------------------------------------------ */

  private async obtenerTicketPublico(
    codigo: string,
    token: string,
  ): Promise<Ticket> {
    if (!codigo || !token) {
      throw new NotFoundException('Ticket no encontrado');
    }

    const fila = await this.ticketRepository.findOne({
      where: { codigo, tokenPublico: token },
      select: { idTicket: true },
    });

    if (!fila) {
      throw new NotFoundException('Ticket no encontrado');
    }

    return this.obtenerTicket(fila.idTicket);
  }

  async consultarPublico(codigo: string, token: string) {
    const ticket = await this.obtenerTicketPublico(codigo, token);

    const bitacora = await this.bitacoraService.findByTicket(ticket.idTicket);

    const adjuntos = await this.adjuntosTicketService.listarSinValidar(
      ticket.idTicket,
    );

    return {
      codigo: ticket.codigo,
      asunto: ticket.titulo,
      descripcion: ticket.descripcion,
      correo: ticket.correoSolicitante,
      area: ticket.area?.nombre ?? null,
      categoria: this.rutaCategoria(ticket),
      idArea: ticket.idArea,
      idCategoria: ticket.idCategoria,
      estado: ticket.estado?.nombre ?? this.nombreEstado(ticket.idEstado),
      idEstado: ticket.idEstado,
      prioridad: ticket.prioridad?.nombre ?? null,
      responsable: ticket.tecnico?.usuario ?? null,
      resolucion: ticket.resolucion,
      fechaCreacion: ticket.fechaCreacion,
      fechaActualizacion: ticket.fechaActualizacion,
      fechaResolucion: ticket.fechaResolucion,
      fechaCierre: ticket.fechaCierre,
      adjuntos: adjuntos.map((a) => ({
        nombre: a.nombreOriginal,
        tamano: a.tamano,
        fecha: a.fechaCreacion,
      })),
      historial: bitacora.map((b) => ({
        accion: b.accion,
        fecha: b.fecha,
      })),
    };
  }

  async confirmarPublico(codigo: string, token: string) {
    const ticket = await this.obtenerTicketPublico(codigo, token);

    await this.cerrarPorSolicitante(
      ticket,
      null,
      ticket.correoSolicitante ?? 'El solicitante',
    );

    return this.consultarPublico(codigo, token);
  }

  async reabrirPublico(codigo: string, token: string, motivo: string) {
    const ticket = await this.obtenerTicketPublico(codigo, token);

    if (ticket.idEstado !== ESTADO.RESUELTO) {
      throw new BadRequestException(
        'Solo un ticket en estado Resuelto puede reabrirse',
      );
    }

    const motivoLimpio = motivo?.trim();

    if (!motivoLimpio) {
      throw new BadRequestException(
        'Debe indicar el motivo por el cual el problema continúa',
      );
    }

    await this.reabrir(
      ticket,
      null,
      ticket.correoSolicitante ?? 'El solicitante',
      motivoLimpio,
    );

    return this.consultarPublico(codigo, token);
  }
}
