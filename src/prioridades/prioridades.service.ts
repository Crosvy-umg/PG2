import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  InjectRepository,
} from '@nestjs/typeorm';

import {
  Repository,
} from 'typeorm';

import {
  Prioridad,
} from './entities/prioridad.entity';

import {
  CreatePrioridadDto,
} from './dto/create-prioridad.dto';

import {
  UpdatePrioridadStatusDto,
} from './dto/update-prioridad-status.dto';

import { UpdatePrioridadNombreDto } from './dto/update-prioridad-nombre.dto';
import { Ticket } from '../tickets/entities/ticket.entity';

@Injectable()
export class PrioridadesService {
  constructor(
    @InjectRepository(Prioridad)
    private readonly prioridadRepository:
      Repository<Prioridad>,

    @InjectRepository(Ticket)
    private readonly ticketRepository: Repository<Ticket>,
  ) {}

  async create(
    createPrioridadDto: CreatePrioridadDto,
  ) {
    const nombre =
      createPrioridadDto.nombre.trim();

    const prioridadPorNombre =
      await this.prioridadRepository.findOne({
        where: {
          nombre,
        },
      });

    if (prioridadPorNombre) {
      throw new BadRequestException(
        'La prioridad ya existe',
      );
    }

    const prioridadPorNivel =
      await this.prioridadRepository.findOne({
        where: {
          nivel: createPrioridadDto.nivel,
        },
      });

    if (prioridadPorNivel) {
      throw new BadRequestException(
        'El nivel de prioridad ya existe',
      );
    }

    const nuevaPrioridad =
      this.prioridadRepository.create({
        nombre,
        nivel: createPrioridadDto.nivel,
        activo: true,
      });

    try {
      return await this.prioridadRepository.save(
        nuevaPrioridad,
      );
    } catch {
      throw new BadRequestException(
        'No fue posible registrar la prioridad.',
      );
    }
  }

  async findAll() {
    return this.prioridadRepository.find({
      order: {
        nivel: 'ASC',
      },
    });
  }

  async findActivas() {
    return this.prioridadRepository.find({
      where: {
        activo: true,
      },
      order: {
        nivel: 'ASC',
      },
    });
  }

  async updateStatus(
    idPrioridad: number,
    updatePrioridadStatusDto:
      UpdatePrioridadStatusDto,
  ) {
    const prioridad =
      await this.prioridadRepository.findOne({
        where: {
          idPrioridad,
        },
      });

    if (!prioridad) {
      throw new NotFoundException(
        'La prioridad no existe',
      );
    }

    /*
     * Evitamos realizar una actualización
     * cuando la prioridad ya tiene el estado
     * solicitado.
     */
    if (
      prioridad.activo ===
      updatePrioridadStatusDto.activo
    ) {
      throw new BadRequestException(
        updatePrioridadStatusDto.activo
          ? 'La prioridad ya se encuentra activa'
          : 'La prioridad ya se encuentra inactiva',
      );
    }

    prioridad.activo =
      updatePrioridadStatusDto.activo;

    try {
      return await this.prioridadRepository.save(
        prioridad,
      );
    } catch {
      throw new BadRequestException(
        'No fue posible cambiar el estado de la prioridad.',
      );
    }
  }

  private async obtener(idPrioridad: number) {
    const prioridad = await this.prioridadRepository.findOne({
      where: { idPrioridad },
    });

    if (!prioridad) {
      throw new NotFoundException('La prioridad no existe');
    }

    return prioridad;
  }

  /*
   * Cambia el nombre. Los tickets guardan el id, así que todos
   * muestran el nombre nuevo de inmediato.
   */
  async cambiarNombre(idPrioridad: number, dto: UpdatePrioridadNombreDto) {
    const prioridad = await this.obtener(idPrioridad);
    const nombre = dto.nombre.trim();

    if (prioridad.nombre === nombre) {
      return prioridad;
    }

    const repetida = await this.prioridadRepository
      .createQueryBuilder('p')
      .where('LOWER(p.nombre) = LOWER(:nombre)', { nombre })
      .andWhere('p.idPrioridad <> :idPrioridad', { idPrioridad })
      .getOne();

    if (repetida) {
      throw new BadRequestException('Ya existe una prioridad con ese nombre');
    }

    prioridad.nombre = nombre;

    try {
      return await this.prioridadRepository.save(prioridad);
    } catch {
      throw new BadRequestException('No fue posible cambiar el nombre de la prioridad.');
    }
  }

  /*
   * Solo se elimina si ningún ticket la usa; si está en uso se
   * debe desactivar para conservar el historial de esos tickets.
   */
  async eliminar(idPrioridad: number) {
    const prioridad = await this.obtener(idPrioridad);

    const enUso = await this.ticketRepository.count({
      where: { idPrioridad },
    });

    if (enUso > 0) {
      throw new BadRequestException(
        `No se puede eliminar: ${enUso} ticket${enUso === 1 ? ' usa' : 's usan'} la prioridad ${prioridad.nombre}. Desactívela para que ya no se pueda asignar.`,
      );
    }

    await this.prioridadRepository.delete(idPrioridad);

    return { eliminada: true, nombre: prioridad.nombre };
  }
}
