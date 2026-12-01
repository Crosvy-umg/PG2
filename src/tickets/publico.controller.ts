import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';

import { FilesInterceptor } from '@nestjs/platform-express';

import { InjectRepository } from '@nestjs/typeorm';

import { Repository } from 'typeorm';

import { unlink } from 'fs/promises';

import type { Request } from 'express';

import { TicketsService } from './tickets.service';

import { CreateTicketPublicoDto } from './dto/create-ticket-publico.dto';

import { ReabrirPublicoDto } from './dto/reabrir-publico.dto';

import { TokenPublicoDto } from './dto/token-publico.dto';

import { MAX_ADJUNTOS, opcionesAdjuntos } from './adjuntos.config';

import { LimitadorPublico } from './limitador-publico';

import { Categoria } from '../categorias/entities/categoria.entity';

/*
 * Portal público de soporte: no requiere iniciar sesión.
 */
@Controller('publico')
export class PublicoController {
  /* Máximo 10 tickets por IP cada 15 minutos. */
  private readonly limitadorCreacion = new LimitadorPublico(10, 15 * 60 * 1000);

  /* Máximo 60 consultas/acciones por IP cada 15 minutos. */
  private readonly limitadorConsulta = new LimitadorPublico(60, 15 * 60 * 1000);

  constructor(
    private readonly ticketsService: TicketsService,

    @InjectRepository(Categoria)
    private readonly categoriaRepository: Repository<Categoria>,
  ) {}

  private ip(request: Request): string {
    return request.ip ?? request.socket.remoteAddress ?? 'desconocida';
  }

  /*
   * Áreas (categorías activas) para el formulario.
   */
  @Get('areas')
  async areas() {
    const categorias = await this.categoriaRepository.find({
      where: { activo: true },
      order: { nombre: 'ASC' },
    });

    return categorias.map((c) => ({
      idCategoria: c.idCategoria,
      nombre: c.nombre,
    }));
  }

  @Post('tickets')
  @UseInterceptors(FilesInterceptor('archivos', MAX_ADJUNTOS, opcionesAdjuntos))
  async crear(
    @Body() dto: CreateTicketPublicoDto,
    @UploadedFiles() archivos: Express.Multer.File[] = [],
    @Req() request: Request,
  ) {
    const borrarArchivos = () =>
      Promise.all(
        (archivos ?? []).map((a) => unlink(a.path).catch(() => undefined)),
      );

    try {
      this.limitadorCreacion.verificar(this.ip(request));

      if (dto.sitioWeb) {
        throw new BadRequestException('Solicitud no válida');
      }

      return await this.ticketsService.crearDesdePortal(dto, archivos ?? []);
    } catch (error) {
      await borrarArchivos();
      throw error;
    }
  }

  @Get('tickets/:codigo')
  consultar(
    @Param('codigo') codigo: string,
    @Query('token') token: string,
    @Req() request: Request,
  ) {
    this.limitadorConsulta.verificar(this.ip(request));
    return this.ticketsService.consultarPublico(codigo, token);
  }

  @Patch('tickets/:codigo/confirmar')
  confirmar(
    @Param('codigo') codigo: string,
    @Body() dto: TokenPublicoDto,
    @Req() request: Request,
  ) {
    this.limitadorConsulta.verificar(this.ip(request));
    return this.ticketsService.confirmarPublico(codigo, dto.token);
  }

  @Patch('tickets/:codigo/reabrir')
  reabrir(
    @Param('codigo') codigo: string,
    @Body() dto: ReabrirPublicoDto,
    @Req() request: Request,
  ) {
    this.limitadorConsulta.verificar(this.ip(request));
    return this.ticketsService.reabrirPublico(codigo, dto.token, dto.motivo);
  }
}
