import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { Estado } from './entities/estado.entity';
import { CreateEstadoDto } from './dto/create-estado.dto';
import { UpdateEstadoDto } from './dto/update-estado.dto';
import { Ticket } from '../tickets/entities/ticket.entity';

/*
 * Estados de los tickets.
 *
 * Los 6 estados base (sistema) los usa la lógica de la plataforma: no se
 * renombran, desactivan ni eliminan. Los demás (por ejemplo los de espera)
 * se pueden crear, modificar, desactivar o eliminar si ningún ticket los usa.
 * Todo estado creado aquí cuenta como estado abierto.
 */
@Injectable()
export class EstadosService {
  constructor(
    @InjectRepository(Estado)
    private readonly estadoRepository: Repository<Estado>,

    @InjectRepository(Ticket)
    private readonly ticketRepository: Repository<Ticket>,
  ) {}

  private async validarNombre(nombre: string, idEstado?: number) {
    const limpio = nombre.trim();
    if (!limpio) throw new BadRequestException('Escriba el nombre del estado');

    const todos = await this.estadoRepository.find();
    const repetido = todos.find(
      (e) => e.nombre.trim().toLowerCase() === limpio.toLowerCase() && e.idEstado !== idEstado,
    );
    if (repetido) throw new BadRequestException(`Ya existe el estado "${repetido.nombre}"`);

    return limpio;
  }

  async create(dto: CreateEstadoDto) {
    const nombre = await this.validarNombre(dto.nombre);

    const ultimo = await this.estadoRepository.find({ order: { orden: 'DESC' }, take: 1 });

    return this.estadoRepository.save(
      this.estadoRepository.create({
        nombre,
        pausaSla: dto.pausaSla ?? false,
        color: dto.color ?? null,
        sistema: false,
        activo: true,
        /* Antes de Resuelto (50) para mostrarse entre los abiertos. */
        orden: Math.min((ultimo[0]?.orden ?? 40) + 1, 49),
      }),
    );
  }

  async findAll() {
    const estados = await this.estadoRepository.find({
      order: { orden: 'ASC', idEstado: 'ASC' },
    });

    const conteos: { idEstado: number; total: number }[] = await this.ticketRepository
      .createQueryBuilder('t')
      .select('t.idEstado', 'idEstado')
      .addSelect('COUNT(*)', 'total')
      .groupBy('t.idEstado')
      .getRawMany();

    return estados.map((e) => ({
      ...e,
      tickets: Number(conteos.find((c) => Number(c.idEstado) === e.idEstado)?.total ?? 0),
    }));
  }

  private async obtener(idEstado: number) {
    const estado = await this.estadoRepository.findOne({ where: { idEstado } });
    if (!estado) throw new NotFoundException('El estado no existe');
    return estado;
  }

  async actualizar(idEstado: number, dto: UpdateEstadoDto) {
    const estado = await this.obtener(idEstado);

    if (estado.sistema && (dto.nombre !== undefined || dto.activo === false || dto.pausaSla)) {
      throw new BadRequestException(
        `"${estado.nombre}" es un estado base de la plataforma: solo se puede cambiar su color.`,
      );
    }

    if (dto.nombre !== undefined) estado.nombre = await this.validarNombre(dto.nombre, idEstado);
    if (dto.pausaSla !== undefined) estado.pausaSla = dto.pausaSla;
    if (dto.activo !== undefined) estado.activo = dto.activo;
    if (dto.color !== undefined) estado.color = dto.color;

    return this.estadoRepository.save(estado);
  }

  async eliminar(idEstado: number) {
    const estado = await this.obtener(idEstado);

    if (estado.sistema) {
      throw new BadRequestException(
        `"${estado.nombre}" es un estado base de la plataforma y no se puede eliminar.`,
      );
    }

    const enUso = await this.ticketRepository.count({ where: { idEstado } });

    if (enUso > 0) {
      throw new BadRequestException(
        `No se puede eliminar: ${enUso} ticket(s) están en "${estado.nombre}". Cámbielos de estado o desactive el estado.`,
      );
    }

    await this.estadoRepository.delete(idEstado);

    return { mensaje: `Se eliminó el estado "${estado.nombre}".` };
  }
}
