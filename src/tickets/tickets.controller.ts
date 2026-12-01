import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req,
  Res,
  StreamableFile,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';

import { FilesInterceptor } from '@nestjs/platform-express';

import { resolve } from 'path';

import { createReadStream, existsSync } from 'fs';

import type { Response } from 'express';

import { TicketsService } from './tickets.service';

import { AdjuntosTicketService } from './adjuntos-ticket.service';

import { CreateTicketDto } from './dto/create-ticket.dto';

import { UpdateAtencionTicketDto } from './dto/update-atencion-ticket.dto';

import { UpdateEstadoTicketDto } from './dto/update-estado-ticket.dto';

import { ReabrirTicketDto } from './dto/reabrir-ticket.dto';

import { ReclasificarTicketDto } from './dto/reclasificar-ticket.dto';

import { JwtAuthGuard } from '../auth/auth.guard';

import { RolesGuard } from '../auth/roles.guard';

import { Roles } from '../auth/roles.decorator';

import { MAX_ADJUNTOS, opcionesAdjuntos } from './adjuntos.config';

import { ROL, ROLES_AGENTE } from '../common/roles.constants';

const TODOS_LOS_ROLES = [ROL.SOLICITANTE, ...ROLES_AGENTE];

@Controller('tickets')
export class TicketsController {
  constructor(
    private readonly ticketsService: TicketsService,

    private readonly adjuntosTicketService: AdjuntosTicketService,
  ) {}

  /*
   * Crear ticket (cualquier usuario autenticado).
   */
  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...TODOS_LOS_ROLES)
  create(@Body() createTicketDto: CreateTicketDto, @Req() request: any) {
    return this.ticketsService.create(createTicketDto, request.user.sub);
  }

  /*
   * Tickets creados por el usuario autenticado.
   */
  @Get('mis-tickets')
  @UseGuards(JwtAuthGuard)
  findMyTickets(@Req() request: any) {
    return this.ticketsService.findBySolicitante(request.user.sub);
  }

  /*
   * Tickets asignados al agente autenticado.
   */
  @Get('asignados')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...ROLES_AGENTE)
  findAssignedTickets(@Req() request: any) {
    return this.ticketsService.findByTecnico(request.user.sub);
  }

  /*
   * Tickets abiertos sin responsable.
   */
  @Get('disponibles')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...ROLES_AGENTE)
  findAvailableTickets() {
    return this.ticketsService.findDisponibles();
  }

  /*
   * Agregar archivos adjuntos.
   */
  @Post(':id/adjuntos')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...TODOS_LOS_ROLES)
  @UseInterceptors(FilesInterceptor('archivos', MAX_ADJUNTOS, opcionesAdjuntos))
  agregarAdjuntos(
    @Param('id', ParseIntPipe) idTicket: number,
    @UploadedFiles() archivos: Express.Multer.File[],
    @Req() request: any,
  ) {
    return this.adjuntosTicketService.guardarAdjuntos(
      idTicket,
      archivos,
      request.user.sub,
      request.user.rol,
    );
  }

  /*
   * Consultar adjuntos.
   */
  @Get(':id/adjuntos')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...TODOS_LOS_ROLES)
  listarAdjuntos(
    @Param('id', ParseIntPipe) idTicket: number,
    @Req() request: any,
  ) {
    return this.adjuntosTicketService.listarAdjuntos(
      idTicket,
      request.user.sub,
      request.user.rol,
    );
  }

  /*
   * Abrir o descargar un archivo adjunto.
   */
  @Get(':id/adjuntos/:idAdjunto/archivo')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...TODOS_LOS_ROLES)
  async abrirAdjunto(
    @Param('id', ParseIntPipe) idTicket: number,
    @Param('idAdjunto', ParseIntPipe) idAdjunto: number,
    @Req() request: any,
    @Res({ passthrough: true }) response: Response,
  ) {
    const adjunto = await this.adjuntosTicketService.obtenerArchivo(
      idTicket,
      idAdjunto,
      request.user.sub,
      request.user.rol,
    );

    const rutaCompleta = resolve(process.cwd(), adjunto.ruta);

    if (!existsSync(rutaCompleta)) {
      throw new BadRequestException(
        'El archivo físico no se encuentra disponible.',
      );
    }

    response.set({
      'Content-Type': adjunto.tipoMime,
      'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(
        adjunto.nombreOriginal,
      )}`,
    });

    return new StreamableFile(createReadStream(rutaCompleta));
  }

  /*
   * El agente autenticado toma el ticket
   * (libre o asignado a otra persona).
   */
  @Patch(':id/asignarme')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...ROLES_AGENTE)
  asignarmeTicket(
    @Param('id', ParseIntPipe) idTicket: number,
    @Req() request: any,
  ) {
    return this.ticketsService.asignarmeTicket(idTicket, request.user.sub);
  }

  /*
   * Consultar bitácora.
   */
  @Get(':id/bitacora')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...TODOS_LOS_ROLES)
  findBitacora(
    @Param('id', ParseIntPipe) idTicket: number,
    @Req() request: any,
  ) {
    return this.ticketsService.findBitacora(
      idTicket,
      request.user.sub,
      request.user.rol,
    );
  }

  /*
   * Consultar detalle.
   */
  @Get(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...TODOS_LOS_ROLES)
  findOne(@Param('id', ParseIntPipe) idTicket: number, @Req() request: any) {
    return this.ticketsService.findOne(
      idTicket,
      request.user.sub,
      request.user.rol,
    );
  }

  /*
   * Listar todos los tickets.
   */
  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...ROLES_AGENTE)
  findAll() {
    return this.ticketsService.findAll();
  }

  /*
   * Asignar / reasignar responsable, prioridad y estado.
   */
  @Patch(':id/atencion')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...ROLES_AGENTE)
  gestionarAtencion(
    @Param('id', ParseIntPipe) idTicket: number,
    @Body() updateAtencionTicketDto: UpdateAtencionTicketDto,
    @Req() request: any,
  ) {
    return this.ticketsService.gestionarAtencion(
      idTicket,
      updateAtencionTicketDto,
      request.user.sub,
    );
  }

  /*
   * Mover el ticket a otra área / categoría.
   */
  @Patch(':id/clasificacion')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...ROLES_AGENTE)
  reclasificar(
    @Param('id', ParseIntPipe) idTicket: number,
    @Body() dto: ReclasificarTicketDto,
    @Req() request: any,
  ) {
    return this.ticketsService.reclasificar(idTicket, dto, request.user.sub);
  }

  /*
   * Cambio de estado (resolver, cerrar, reabrir...).
   */
  @Patch(':id/estado')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...ROLES_AGENTE)
  actualizarEstado(
    @Param('id', ParseIntPipe) idTicket: number,
    @Body() updateEstadoTicketDto: UpdateEstadoTicketDto,
    @Req() request: any,
  ) {
    return this.ticketsService.actualizarEstado(
      idTicket,
      request.user.sub,
      updateEstadoTicketDto,
    );
  }

  /*
   * Confirmar resolución (solicitante con cuenta).
   */
  @Patch(':id/confirmar-resolucion')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...TODOS_LOS_ROLES)
  confirmarResolucion(
    @Param('id', ParseIntPipe) idTicket: number,
    @Req() request: any,
  ) {
    return this.ticketsService.confirmarResolucion(idTicket, request.user.sub);
  }

  /*
   * Reabrir ticket (solicitante con cuenta).
   */
  @Patch(':id/reabrir')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...TODOS_LOS_ROLES)
  reabrirTicket(
    @Param('id', ParseIntPipe) idTicket: number,
    @Body() reabrirTicketDto: ReabrirTicketDto,
    @Req() request: any,
  ) {
    return this.ticketsService.reabrirTicket(
      idTicket,
      request.user.sub,
      reabrirTicketDto,
    );
  }
}
