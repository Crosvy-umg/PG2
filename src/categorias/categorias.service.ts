import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';

import { Categoria } from './entities/categoria.entity';
import { CreateCategoriaDto } from './dto/create-categoria.dto';
import { UpdateCategoriaStatusDto } from './dto/update-categoria-status.dto';
import { Area } from '../areas/entities/area.entity';
import { CreateAreaDto, UpdateAreaDto } from './dto/area.dto';
import { UpdateCategoriaReglasDto } from './dto/update-categoria-reglas.dto';
import { Prioridad } from '../prioridades/entities/prioridad.entity';
import { User } from '../users/entities/user.entity';
import { IDS_ROLES_AGENTE } from '../common/roles.constants';

export interface NodoCategoria {
  idCategoria: number;
  nombre: string;
  descripcion: string | null;
  activo: boolean;
  /* Solo en la administración. */
  idPrioridad?: number | null;
  idTecnico?: number | null;
  subcategorias: NodoCategoria[];
}

export interface NodoArea {
  idArea: number;
  nombre: string;
  descripcion: string | null;
  activo: boolean;
  categorias: NodoCategoria[];
}

@Injectable()
export class CategoriasService {
  constructor(
    @InjectRepository(Categoria)
    private readonly categoriaRepository: Repository<Categoria>,

    @InjectRepository(Area)
    private readonly areaRepository: Repository<Area>,

    @InjectRepository(Prioridad)
    private readonly prioridadRepository: Repository<Prioridad>,

    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  /* Urgencia y técnico de autoasignación de una categoría. */
  async actualizarReglas(idCategoria: number, dto: UpdateCategoriaReglasDto) {
    const categoria = await this.categoriaRepository.findOne({ where: { idCategoria } });
    if (!categoria) throw new NotFoundException('La categoría no existe');

    if (dto.idPrioridad !== undefined) {
      if (dto.idPrioridad !== null) {
        const prioridad = await this.prioridadRepository.findOne({ where: { idPrioridad: dto.idPrioridad } });
        if (!prioridad?.activo) throw new BadRequestException('La prioridad no existe o está inactiva');
      }
      categoria.idPrioridad = dto.idPrioridad;
    }

    if (dto.idTecnico !== undefined) {
      if (dto.idTecnico !== null) {
        const tecnico = await this.userRepository.findOne({ where: { id: dto.idTecnico } });
        if (!tecnico?.activo || !tecnico.idRol || !IDS_ROLES_AGENTE.includes(tecnico.idRol)) {
          throw new BadRequestException('El responsable debe ser un técnico, supervisor o administrador activo');
        }
      }
      categoria.idTecnico = dto.idTecnico;
    }

    await this.categoriaRepository.update(idCategoria, {
      idPrioridad: categoria.idPrioridad,
      idTecnico: categoria.idTecnico,
    });

    return { idCategoria, idPrioridad: categoria.idPrioridad, idTecnico: categoria.idTecnico };
  }

  async create(createCategoriaDto: CreateCategoriaDto) {
    const nombre = createCategoriaDto.nombre.trim();

    const area = await this.areaRepository.findOne({
      where: { idArea: createCategoriaDto.idArea },
    });

    if (!area) {
      throw new BadRequestException('El área seleccionada no existe');
    }

    let idCategoriaPadre: number | null = null;

    if (createCategoriaDto.idCategoriaPadre) {
      const padre = await this.categoriaRepository.findOne({
        where: { idCategoria: createCategoriaDto.idCategoriaPadre },
      });

      if (!padre) {
        throw new BadRequestException('La categoría padre no existe');
      }

      if (padre.idArea !== area.idArea) {
        throw new BadRequestException(
          'La categoría padre pertenece a otra área',
        );
      }

      if (padre.idCategoriaPadre) {
        throw new BadRequestException(
          'Solo se permiten dos niveles: categoría y subcategoría',
        );
      }

      idCategoriaPadre = padre.idCategoria;
    }

    const categoriaExistente = await this.categoriaRepository.findOne({
      where: {
        nombre,
        idArea: area.idArea,
        idCategoriaPadre: idCategoriaPadre ?? IsNull(),
      },
    });

    if (categoriaExistente) {
      throw new BadRequestException(
        'Ya existe una categoría con ese nombre en el mismo nivel',
      );
    }

    const nuevaCategoria = this.categoriaRepository.create({
      nombre,
      descripcion: createCategoriaDto.descripcion ?? null,
      idArea: area.idArea,
      idCategoriaPadre,
      activo: true,
      orden: 0,
    });

    return this.categoriaRepository.save(nuevaCategoria);
  }

  async findAll() {
    return this.categoriaRepository.find({
      relations: { padre: true },
      order: {
        idArea: 'ASC',
        orden: 'ASC',
        nombre: 'ASC',
        idCategoria: 'ASC',
      },
    });
  }

  async findActivas() {
    return this.categoriaRepository.find({
      where: { activo: true },
      relations: { padre: true },
      order: {
        idArea: 'ASC',
        orden: 'ASC',
        nombre: 'ASC',
        idCategoria: 'ASC',
      },
    });
  }

  async findAreas() {
    return this.areaRepository.find({
      order: { orden: 'ASC', nombre: 'ASC' },
    });
  }

  /*
   * Árbol Área › Categoría › Subcategoría.
   * soloActivas = true para los formularios.
   */
  async arbol(soloActivas = true): Promise<NodoArea[]> {
    const areas = await this.areaRepository.find({
      where: soloActivas ? { activo: true } : {},
      order: { orden: 'ASC', nombre: 'ASC' },
    });

    const categorias = await this.categoriaRepository.find({
      where: soloActivas ? { activo: true } : {},
      order: { orden: 'ASC', nombre: 'ASC' },
    });

    const aNodo = (c: Categoria): NodoCategoria => ({
      idCategoria: c.idCategoria,
      nombre: c.nombre,
      descripcion: c.descripcion,
      activo: c.activo,
      ...(soloActivas ? {} : { idPrioridad: c.idPrioridad, idTecnico: c.idTecnico }),
      subcategorias: categorias
        .filter((h) => h.idCategoriaPadre === c.idCategoria)
        .map(aNodo),
    });

    return areas
      .map((area) => ({
        idArea: area.idArea,
        nombre: area.nombre,
        descripcion: area.descripcion,
        activo: area.activo,
        categorias: categorias
          .filter((c) => c.idArea === area.idArea && !c.idCategoriaPadre)
          .map(aNodo),
      }))
      /* En los formularios no se muestran áreas sin categorías. */
      .filter((nodo) => !soloActivas || nodo.categorias.length > 0);
  }

  /*
   * Crea un área nueva (al final de la lista).
   */
  async crearArea(dto: CreateAreaDto) {
    const nombre = dto.nombre.trim();
    await this.validarNombreArea(nombre);

    const ultima = await this.areaRepository.find({ order: { orden: 'DESC' }, take: 1 });

    return this.areaRepository.save(
      this.areaRepository.create({
        nombre,
        descripcion: dto.descripcion?.trim() || null,
        activo: true,
        orden: (ultima[0]?.orden ?? 0) + 1,
      }),
    );
  }

  /*
   * Renombra, cambia la descripción o activa/desactiva un área.
   */
  async actualizarArea(idArea: number, dto: UpdateAreaDto) {
    const area = await this.areaRepository.findOne({ where: { idArea } });

    if (!area) {
      throw new NotFoundException('El área no existe');
    }

    if (dto.nombre !== undefined) {
      const nombre = dto.nombre.trim();
      if (nombre.toLowerCase() !== area.nombre.toLowerCase()) {
        await this.validarNombreArea(nombre);
      }
      area.nombre = nombre;
    }

    if (dto.descripcion !== undefined) {
      area.descripcion = dto.descripcion.trim() || null;
    }

    if (dto.activo !== undefined) {
      area.activo = dto.activo;
    }

    return this.areaRepository.save(area);
  }

  private async validarNombreArea(nombre: string) {
    const existe = await this.areaRepository
      .createQueryBuilder('a')
      .where('LOWER(a.nombre) = LOWER(:nombre)', { nombre })
      .getCount();

    if (existe) {
      throw new BadRequestException('Ya existe un área con ese nombre');
    }
  }

  /*
   * Valida que la categoría pueda usarse en un ticket:
   * existe, está activa, su área está activa y es una
   * categoría final (sin subcategorías activas).
   */
  async validarParaTicket(idCategoria: number): Promise<Categoria> {
    const categoria = await this.categoriaRepository.findOne({
      where: { idCategoria },
      relations: { padre: true },
    });

    if (!categoria) {
      throw new BadRequestException('La categoría seleccionada no existe');
    }

    if (!categoria.activo || (categoria.padre && !categoria.padre.activo)) {
      throw new BadRequestException('La categoría seleccionada está inactiva');
    }

    if (!categoria.area?.activo) {
      throw new BadRequestException('El área seleccionada está inactiva');
    }

    const subcategorias = await this.categoriaRepository.count({
      where: { idCategoriaPadre: idCategoria, activo: true },
    });

    if (subcategorias > 0) {
      throw new BadRequestException(
        `Seleccione una opción dentro de "${categoria.nombre}"`,
      );
    }

    return categoria;
  }

  async actualizarEstado(
    idCategoria: number,
    updateCategoriaStatusDto: UpdateCategoriaStatusDto,
  ) {
    const categoria = await this.categoriaRepository.findOne({
      where: { idCategoria },
    });

    if (!categoria) {
      throw new NotFoundException('La categoría no existe');
    }

    if (categoria.activo === updateCategoriaStatusDto.activo) {
      throw new BadRequestException(
        updateCategoriaStatusDto.activo
          ? 'La categoría ya se encuentra activa'
          : 'La categoría ya se encuentra inactiva',
      );
    }

    categoria.activo = updateCategoriaStatusDto.activo;

    return this.categoriaRepository.save(categoria);
  }
}
