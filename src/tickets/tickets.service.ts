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

import { Estado } from '../estados/entities/estado.entity';

import {
  MINUTOS_HABILES_MAXIMOS,
  minutosHabiles,
} from '../common/horario-habil';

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

    @InjectRepository(Estado)
    private readonly estadoRepository: Repository<Estado>,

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

  /*
   * Estados de la tabla `estados` (se pueden crear, renombrar o eliminar
   * desde la administración). Se guardan 30 s en memoria.
   */
  private cacheEstados: { datos: Estado[]; hasta: number } | null = null;

  private async estados(): Promise<Estado[]> {
    if (this.cacheEstados && this.cacheEstados.hasta > Date.now()) {
      return this.cacheEstados.datos;
    }
    const datos = await this.estadoRepository.find({ order: { orden: 'ASC', idEstado: 'ASC' } });
    this.cacheEstados = { datos, hasta: Date.now() + 30 * 1000 };
    return datos;
  }

  /* Abiertos: todos menos Resuelto y Cerrado (incluye los de espera). */
  private async idsAbiertos(): Promise<number[]> {
    return (await this.estados())
      .map((e) => e.idEstado)
      .filter((id) => id !== ESTADO.RESUELTO && id !== ESTADO.CERRADO);
  }

  private async esAbierto(idEstado: number) {
    return (await this.idsAbiertos()).includes(idEstado);
  }

  private async esPausa(idEstado: number) {
    return !!(await this.estados()).find((e) => e.idEstado === idEstado)?.pausaSla;
  }

  private nombreEstado(idEstado: number): string {
    return (
      this.cacheEstados?.datos.find((e) => e.idEstado === idEstado)?.nombre ??
      NOMBRE_ESTADO[idEstado] ??
      `ID ${idEstado}`
    );
  }

  /*
   * Campos de pausa al cambiar de estado: al entrar a un estado de espera
   * se marca el inicio; al salir se suman los minutos hábiles esperados.
   */
  private async camposPausa(
    ticket: Pick<Ticket, 'inicioPausa' | 'minutosPausa'>,
    idEstadoNuevo: number,
  ): Promise<Partial<Ticket>> {
    const pausaNueva = await this.esPausa(idEstadoNuevo);
    const enPausa = !!ticket.inicioPausa;

    if (pausaNueva && !enPausa) {
      return { inicioPausa: new Date() };
    }

    if (!pausaNueva && enPausa) {
      return {
        inicioPausa: null,
        minutosPausa:
          (ticket.minutosPausa ?? 0) +
          minutosHabiles(new Date(ticket.inicioPausa as Date), new Date()),
      };
    }

    return {};
  }

  /* Minutos hábiles de atención (sin contar las esperas). */
  minutosAtencion(ticket: Pick<Ticket, 'fechaCreacion' | 'minutosPausa' | 'inicioPausa' | 'fechaResolucion'>) {
    const fin = ticket.fechaResolucion ? new Date(ticket.fechaResolucion) : new Date();
    const total = minutosHabiles(new Date(ticket.fechaCreacion), fin);
    const pausaActual = ticket.inicioPausa && !ticket.fechaResolucion
      ? minutosHabiles(new Date(ticket.inicioPausa), fin)
      : 0;
    return Math.max(0, total - (ticket.minutosPausa ?? 0) - pausaActual);
  }

  /*
   * Reglas de la categoría (las subcategorías heredan de su principal):
   * urgencia con la que entra el ticket y técnico al que se autoasigna.
   */
  private async reglasCategoria(categoria: Categoria) {
    const padre = categoria.idCategoriaPadre
      ? (categoria.padre ??
        (await this.categoriaRepository.findOne({
          where: { idCategoria: categoria.idCategoriaPadre },
        })))
      : null;

    const idPrioridad = categoria.idPrioridad ?? padre?.idPrioridad ?? null;

    let prioridad = idPrioridad
      ? await this.prioridadRepository.findOne({ where: { idPrioridad } })
      : null;

    if (!prioridad?.activo) {
      prioridad =
        (await this.prioridadRepository.findOne({ where: { nombre: 'Media', activo: true } })) ??
        null;
    }

    const idTecnico = categoria.idTecnico ?? padre?.idTecnico ?? null;
    let tecnico: User | null = null;

    if (idTecnico) {
      const usuario = await this.userRepository.findOne({ where: { id: idTecnico } });
      if (usuario?.activo && usuario.idRol && IDS_ROLES_AGENTE.includes(usuario.idRol)) {
        tecnico = usuario;
      }
    }

    return { prioridad, tecnico };
  }

  /* Bitácora y avisos de la autoasignación al crear el ticket. */
  private async avisarAutoasignacion(ticket: Ticket, tecnico: User | null, idActor: number | null) {
    if (!tecnico) {
      await this.notificarAgentesNuevoTicket(ticket);
      return;
    }

    await this.bitacoraService.registrar(
      ticket.idTicket,
      null,
      'Ticket autoasignado',
      `Se asignó automáticamente a ${tecnico.nombre || tecnico.usuario} según la categoría.`,
    );

    await this.notificacionesService.crear(
      tecnico.id,
      'Nuevo ticket asignado',
      `Se le asignó automáticamente el ticket ${ticket.codigo}: ${ticket.titulo}.`,
      ticket.idTicket,
    );

    await this.notificador.ticketAsignado(ticket.idTicket, idActor);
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
    const { prioridad, tecnico } = await this.reglasCategoria(categoria);
    const correo = createTicketDto.correo?.trim().toLowerCase() || null;

    const ticketGuardado = await this.guardarConCodigo({
      titulo: createTicketDto.titulo,
      descripcion: createTicketDto.descripcion,
      impacto: createTicketDto.impacto ?? 'No aplica',
      urgencia: prioridad?.nombre ?? 'Media',
      idSolicitante,
      correoSolicitante: correo,
      origen: ORIGEN_PLATAFORMA,
      tokenPublico: null,
      idTecnico: tecnico?.id ?? null,
      idCategoria: createTicketDto.idCategoria,
      idArea: categoria.idArea,
      idPrioridad: prioridad?.idPrioridad ?? null,
      idEstado: ESTADO.NUEVO,
      fechaCierre: null,
      resolucion: null,
      fechaResolucion: null,
    });

    await this.bitacoraService.registrar(
      ticketGuardado.idTicket,
      idSolicitante,
      'Ticket creado',
      `Se creó el ticket ${ticketGuardado.codigo} en estado Nuevo con prioridad ${prioridad?.nombre ?? 'sin definir'}.`,
    );

    await this.avisarAutoasignacion(ticketGuardado, tecnico, idSolicitante);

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
    const { prioridad, tecnico } = await this.reglasCategoria(categoria);

    const correo = dto.correo.trim().toLowerCase();
    const tokenPublico = randomBytes(24).toString('hex');

    const ticketGuardado = await this.guardarConCodigo({
      titulo: dto.asunto.trim(),
      descripcion: dto.descripcion.trim(),
      impacto: 'Por definir',
      urgencia: prioridad?.nombre ?? 'Media',
      idSolicitante: null,
      correoSolicitante: correo,
      origen: ORIGEN_PORTAL,
      tokenPublico,
      idTecnico: tecnico?.id ?? null,
      idCategoria: dto.idCategoria,
      idArea: categoria.idArea,
      idPrioridad: prioridad?.idPrioridad ?? null,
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

    await this.avisarAutoasignacion(ticketGuardado, tecnico, null);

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

  /* Áreas desactivadas (p. ej. Mercadeo): sus tickets no se muestran ni se cuentan. */
  private readonly soloAreasActivas = { area: { activo: true } };

  async findAll() {
    return this.ticketRepository.find({
      where: this.soloAreasActivas,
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
      where: { idTecnico, ...this.soloAreasActivas },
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
        idEstado: In(await this.idsAbiertos()),
        ...this.soloAreasActivas,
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

    if (!(await this.esAbierto(ticket.idEstado))) {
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
      .set({
        idTecnico: idAgente,
        idEstado: nuevoEstado,
        ...(await this.camposPausa(ticket, nuevoEstado)),
      })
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

    if (!(await this.esAbierto(ticket.idEstado))) {
      throw new BadRequestException(
        'Un ticket Resuelto o Cerrado no puede reasignarse. Reábralo primero.',
      );
    }

    const destino = (await this.estados()).find((e) => e.idEstado === dto.idEstado);

    if (
      !destino ||
      !destino.activo ||
      dto.idEstado === ESTADO.NUEVO ||
      !(await this.esAbierto(dto.idEstado))
    ) {
      throw new BadRequestException(
        'Desde la asignación solo se puede colocar el ticket en un estado abierto (no Nuevo, Resuelto ni Cerrado)',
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
      ...(await this.camposPausa(ticket, dto.idEstado)),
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

    const destino = (await this.estados()).find((e) => e.idEstado === estadoNuevo);

    if (!destino || !destino.activo) {
      throw new BadRequestException('El estado indicado no es válido');
    }

    if (estadoActual === estadoNuevo) {
      throw new BadRequestException('El ticket ya se encuentra en ese estado');
    }

    /*
     * Abierto -> cualquier otro abierto (menos Nuevo) o Resuelto.
     * Resuelto -> En atención (reabrir) o Cerrado. Cerrado -> En atención.
     */
    const abiertos = await this.idsAbiertos();
    const permitido = abiertos.includes(estadoActual)
      ? estadoNuevo === ESTADO.RESUELTO ||
        (abiertos.includes(estadoNuevo) && estadoNuevo !== ESTADO.NUEVO)
      : estadoActual === ESTADO.RESUELTO
        ? [ESTADO.EN_ATENCION, ESTADO.CERRADO].includes(estadoNuevo as 3 | 6)
        : estadoActual === ESTADO.CERRADO && estadoNuevo === ESTADO.EN_ATENCION;

    if (!permitido) {
      throw new BadRequestException(
        `No se permite cambiar de ${this.nombreEstado(estadoActual)} a ${this.nombreEstado(estadoNuevo)}`,
      );
    }

    /* Resolver */
    if (estadoNuevo === ESTADO.RESUELTO) {
      /* La descripción de la solución es opcional. */
      const resolucion = dto.resolucion?.trim() || null;

      const idTecnico = ticket.idTecnico ?? idUsuario;

      await this.ticketRepository.update(idTicket, {
        idEstado: ESTADO.RESUELTO,
        idTecnico,
        resolucion,
        fechaResolucion: new Date(),
        fechaCierre: null,
        ...(await this.camposPausa(ticket, ESTADO.RESUELTO)),
      });

      await this.bitacoraService.registrar(
        idTicket,
        idUsuario,
        'Ticket resuelto',
        `${actor.nombre || actor.usuario} cambió el estado de ${this.nombreEstado(estadoActual)} a Resuelto.${resolucion ? ` Solución: ${resolucion}` : ''}`,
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
    await this.ticketRepository.update(idTicket, {
      idEstado: estadoNuevo,
      ...(await this.camposPausa(ticket, estadoNuevo)),
    });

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

  /*
   * Tickets abiertos que superan las horas hábiles de atención (sin contar
   * las esperas): pasan a prioridad Urgente y se avisa al responsable.
   */
  async escalarVencidos(): Promise<number> {
    const estados = await this.estados();
    const activos = estados
      .filter((e) => !e.pausaSla && e.idEstado !== ESTADO.RESUELTO && e.idEstado !== ESTADO.CERRADO)
      .map((e) => e.idEstado);

    const urgente = await this.prioridadRepository.findOne({
      where: { activo: true },
      order: { nivel: 'DESC' },
    });

    if (!urgente || activos.length === 0) return 0;

    const candidatos = await this.ticketRepository.find({
      where: {
        idEstado: In(activos),
        fechaEscalado: IsNull(),
        inicioPausa: IsNull(),
      },
      order: { idTicket: 'ASC' },
    });

    let escalados = 0;

    for (const ticket of candidatos) {
      const minutos = this.minutosAtencion(ticket);
      if (minutos < MINUTOS_HABILES_MAXIMOS) continue;

      const resultado = await this.ticketRepository.update(
        { idTicket: ticket.idTicket, fechaEscalado: IsNull() },
        { idPrioridad: urgente.idPrioridad, fechaEscalado: new Date() },
      );
      if (!resultado.affected) continue;
      escalados++;

      const horas = MINUTOS_HABILES_MAXIMOS / 60;

      await this.bitacoraService.registrar(
        ticket.idTicket,
        null,
        'Escalado a Urgente',
        `El ticket superó ${horas} horas hábiles sin resolverse y pasó a prioridad ${urgente.nombre}.`,
      );

      const mensaje = `El ticket ${ticket.codigo}: ${ticket.titulo} superó ${horas} horas hábiles y pasó a ${urgente.nombre}.`;

      if (ticket.idTecnico) {
        await this.notificarInterno(ticket.idTecnico, null, 'Ticket vencido', mensaje, ticket.idTicket);
      }

      /* Supervisores y administradores también se enteran. */
      const responsables = await this.userRepository.find({
        where: { activo: true, idRol: In([6, 7]) },
      });
      for (const r of responsables) {
        await this.notificarInterno(r.id, ticket.idTecnico ?? null, 'Ticket vencido', mensaje, ticket.idTicket);
      }
    }

    return escalados;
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
