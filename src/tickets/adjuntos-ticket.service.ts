import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';

import { Repository } from 'typeorm';

import { Ticket } from './entities/ticket.entity';

import { AdjuntoTicket } from './entities/adjunto-ticket.entity';

import { BitacoraService } from '../bitacora/bitacora.service';

import { ROL, esAgente } from '../common/roles.constants';

@Injectable()
export class AdjuntosTicketService {
  constructor(
    @InjectRepository(Ticket)
    private readonly ticketRepository:
      Repository<Ticket>,

    @InjectRepository(AdjuntoTicket)
    private readonly adjuntoRepository:
      Repository<AdjuntoTicket>,

    private readonly bitacoraService:
      BitacoraService,
  ) {}

  private validarAccesoTicket(
    ticket: Ticket,
    idUsuario: number,
    rolUsuario: string,
  ) {
    const puedeAcceder =
      esAgente(rolUsuario) ||
      (
        rolUsuario === ROL.SOLICITANTE &&
        ticket.idSolicitante === idUsuario
      );

    if (!puedeAcceder) {
      throw new ForbiddenException(
        'No tiene permiso para acceder a los archivos de este ticket.',
      );
    }
  }

  async guardarAdjuntos(
    idTicket: number,
    archivos: Express.Multer.File[],
    idUsuario: number,
    rolUsuario: string,
  ) {
    const ticket =
      await this.ticketRepository.findOne({
        where: {
          idTicket,
        },
      });

    if (!ticket) {
      throw new NotFoundException(
        'El ticket no existe.',
      );
    }

    this.validarAccesoTicket(
      ticket,
      idUsuario,
      rolUsuario,
    );

    if (
      !archivos ||
      archivos.length === 0
    ) {
      throw new BadRequestException(
        'Debe seleccionar al menos un archivo.',
      );
    }

    return this.registrarArchivos(
      idTicket,
      archivos,
      idUsuario,
    );
  }

  /*
   * Registra en base de datos los archivos ya
   * guardados en disco por multer.
   */
  async registrarArchivos(
    idTicket: number,
    archivos: Express.Multer.File[],
    idUsuario: number | null,
  ) {
    const adjuntos: AdjuntoTicket[] = [];

    for (const archivo of archivos) {
      const adjuntoGuardado =
        await this.adjuntoRepository.save(
          this.adjuntoRepository.create({
            idTicket,
            nombreOriginal:
              archivo.originalname,
            nombreArchivo:
              archivo.filename,
            tipoMime:
              archivo.mimetype,
            tamano:
              archivo.size,
            ruta:
              archivo.path.replace(
                /\\/g,
                '/',
              ),
            idUsuario,
          }),
        );

      adjuntos.push(
        adjuntoGuardado,
      );

      await this.bitacoraService.registrar(
        idTicket,
        idUsuario,
        'Archivo adjunto agregado',
        `Se agregó el archivo "${archivo.originalname}" al ticket.`,
      );
    }

    return {
      message:
        'Archivo(s) adjuntado(s) correctamente.',
      cantidad:
        adjuntos.length,
      adjuntos,
    };
  }

  async listarSinValidar(
    idTicket: number,
  ) {
    return this.adjuntoRepository.find({
      where: {
        idTicket,
      },
      order: {
        fechaCreacion: 'ASC',
      },
    });
  }

  async listarAdjuntos(
    idTicket: number,
    idUsuario: number,
    rolUsuario: string,
  ) {
    const ticket =
      await this.ticketRepository.findOne({
        where: {
          idTicket,
        },
      });

    if (!ticket) {
      throw new NotFoundException(
        'El ticket no existe.',
      );
    }

    this.validarAccesoTicket(
      ticket,
      idUsuario,
      rolUsuario,
    );

    return this.adjuntoRepository.find({
      where: {
        idTicket,
      },
      order: {
        fechaCreacion: 'DESC',
      },
    });
  }

  async obtenerArchivo(
    idTicket: number,
    idAdjunto: number,
    idUsuario: number,
    rolUsuario: string,
  ) {
    const ticket =
      await this.ticketRepository.findOne({
        where: {
          idTicket,
        },
      });

    if (!ticket) {
      throw new NotFoundException(
        'El ticket no existe.',
      );
    }

    this.validarAccesoTicket(
      ticket,
      idUsuario,
      rolUsuario,
    );

    const adjunto =
      await this.adjuntoRepository.findOne({
        where: {
          idAdjunto,
          idTicket,
        },
      });

    if (!adjunto) {
      throw new NotFoundException(
        'El archivo adjunto no existe para este ticket.',
      );
    }

    return adjunto;
  }
}