import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';

import { Brackets, Repository } from 'typeorm';

import { unlink } from 'fs/promises';

import { Solucion } from './entities/solucion.entity';
import { CarpetaSolucion } from './entities/carpeta-solucion.entity';
import {
  CarpetaSolucionDto,
  CreateSolucionDto,
  ReemplazarDocumentoDto,
  UpdateCarpetaSolucionDto,
  UpdateSolucionDto,
} from './dto/solucion.dto';
import { Categoria } from '../categorias/entities/categoria.entity';
import { Area } from '../areas/entities/area.entity';
import { User } from '../users/entities/user.entity';
import { ROL } from '../common/roles.constants';

/*
 * Quién consulta. Las soluciones con publica = false
 * solo las ven los usuarios de su área, su autor y
 * los administradores.
 */
export interface LectorSolucion {
  id: number;
  rol: string | null;
}

interface Lector extends LectorSolucion {
  idArea: number | null;
}

export interface FiltroSoluciones {
  idArea?: number;
  idCategoria?: number;
  q?: string;
  soloPublicas?: boolean;
  incluirInactivas?: boolean;
  lector?: LectorSolucion;
}

@Injectable()
export class SolucionesService {
  constructor(
    @InjectRepository(Solucion)
    private readonly solucionRepository: Repository<Solucion>,

    @InjectRepository(Categoria)
    private readonly categoriaRepository: Repository<Categoria>,

    @InjectRepository(Area)
    private readonly areaRepository: Repository<Area>,

    @InjectRepository(User)
    private readonly userRepository: Repository<User>,

    @InjectRepository(CarpetaSolucion)
    private readonly carpetaRepository: Repository<CarpetaSolucion>,
  ) {}

  /* ------------------------------------------------------------ carpetas */

  async listarCarpetas() {
    const carpetas = await this.carpetaRepository.find({ order: { nombre: 'ASC' } });
    const conteos = await this.solucionRepository
      .createQueryBuilder('s')
      .select('s.idCarpeta', 'idCarpeta')
      .addSelect('COUNT(s.idSolucion)', 'total')
      .where('s.activo = 1')
      .andWhere('s.idCarpeta IS NOT NULL')
      .groupBy('s.idCarpeta')
      .getRawMany();
    const mapa = new Map(conteos.map((c) => [Number(c.idCarpeta), Number(c.total) || 0]));
    return carpetas.map((c) => ({ ...c, total: mapa.get(c.idCarpeta) ?? 0 }));
  }

  private async nombreLibre(nombre: string, excepto?: number) {
    const existe = await this.carpetaRepository
      .createQueryBuilder('c')
      .where('LOWER(c.nombre) = LOWER(:nombre)', { nombre })
      .getOne();
    if (existe && existe.idCarpeta !== excepto) {
      throw new BadRequestException(`Ya existe una carpeta llamada "${nombre}"`);
    }
  }

  async crearCarpeta(dto: CarpetaSolucionDto, idUsuario: number) {
    const nombre = dto.nombre.trim();
    await this.nombreLibre(nombre);
    return this.carpetaRepository.save(
      this.carpetaRepository.create({
        nombre,
        descripcion: dto.descripcion?.trim() || null,
        color: dto.color ?? null,
        idUsuario,
      }),
    );
  }

  async actualizarCarpeta(idCarpeta: number, dto: UpdateCarpetaSolucionDto) {
    const carpeta = await this.carpetaRepository.findOne({ where: { idCarpeta } });
    if (!carpeta) throw new NotFoundException('La carpeta no existe');

    if (dto.nombre !== undefined) {
      const nombre = dto.nombre.trim();
      await this.nombreLibre(nombre, idCarpeta);
      carpeta.nombre = nombre;
    }
    if (dto.descripcion !== undefined) carpeta.descripcion = dto.descripcion.trim() || null;
    if (dto.color !== undefined) carpeta.color = dto.color;

    return this.carpetaRepository.save(carpeta);
  }

  /* Elimina la carpeta; sus soluciones pasan a "Sin carpeta". */
  async eliminarCarpeta(idCarpeta: number) {
    const carpeta = await this.carpetaRepository.findOne({ where: { idCarpeta } });
    if (!carpeta) throw new NotFoundException('La carpeta no existe');

    const { affected } = await this.solucionRepository.update({ idCarpeta }, { idCarpeta: null });
    await this.carpetaRepository.delete(idCarpeta);

    return { idCarpeta, eliminada: true, solucionesMovidas: affected ?? 0 };
  }

  private async validarCarpeta(idCarpeta: number | null | undefined) {
    if (!idCarpeta) return;
    const existe = await this.carpetaRepository.exists({ where: { idCarpeta } });
    if (!existe) throw new BadRequestException('La carpeta seleccionada no existe');
  }

  private async cargarLector(lector: LectorSolucion): Promise<Lector> {
    const usuario = await this.userRepository.findOne({
      where: { id: lector.id },
      select: { id: true, idArea: true },
    });

    return { id: lector.id, rol: lector.rol, idArea: usuario?.idArea ?? null };
  }

  private puedeVer(
    solucion: { publica: boolean; idArea: number; idUsuario: number | null },
    lector: Lector,
  ) {
    return (
      solucion.publica ||
      lector.rol === ROL.ADMINISTRADOR ||
      solucion.idUsuario === lector.id ||
      (lector.idArea !== null && solucion.idArea === lector.idArea)
    );
  }

  /*
   * lector null = portal público: solo publicadas y activas.
   * Con sesión: según el alcance (todos o solo el área).
   */
  private async validarAcceso(
    solucion: Solucion | null,
    lector: LectorSolucion | null,
  ): Promise<Solucion> {
    if (!solucion) {
      throw new NotFoundException('La solución no existe');
    }

    if (!lector) {
      if (!solucion.publica || !solucion.activo) {
        throw new NotFoundException('La solución no existe');
      }
      return solucion;
    }

    if (!this.puedeVer(solucion, await this.cargarLector(lector))) {
      throw new NotFoundException('La solución no existe');
    }

    return solucion;
  }

  /*
   * Valida área y categoría (la categoría debe pertenecer al área).
   */
  private async validarClasificacion(
    idArea: number,
    idCategoria: number | null | undefined,
  ) {
    const area = await this.areaRepository.findOne({ where: { idArea } });

    if (!area) {
      throw new BadRequestException('El área seleccionada no existe');
    }

    if (idCategoria) {
      const categoria = await this.categoriaRepository.findOne({
        where: { idCategoria },
      });

      if (!categoria || categoria.idArea !== idArea) {
        throw new BadRequestException(
          'La categoría no pertenece al área seleccionada',
        );
      }
    }
  }

  private consultaBase() {
    return this.solucionRepository
      .createQueryBuilder('s')
      .leftJoinAndSelect('s.area', 'area')
      .leftJoinAndSelect('s.categoria', 'categoria')
      .leftJoinAndSelect('categoria.padre', 'padre')
      .leftJoinAndSelect('s.carpeta', 'carpeta')
      .leftJoin('s.usuario', 'usuario')
      .addSelect(['usuario.id', 'usuario.usuario']);
  }

  /*
   * Lista con filtros. Al filtrar por categoría también
   * devuelve las soluciones de su categoría padre y las
   * generales del área (sin categoría).
   */
  async listar(filtro: FiltroSoluciones) {
    const consulta = this.consultaBase();

    if (!filtro.incluirInactivas) {
      consulta.andWhere('s.activo = 1');
    }

    if (filtro.soloPublicas) {
      consulta.andWhere('s.publica = 1');
    } else if (filtro.lector && filtro.lector.rol !== ROL.ADMINISTRADOR) {
      const lector = await this.cargarLector(filtro.lector);

      consulta.andWhere(
        new Brackets((qb) => {
          qb.where('s.publica = 1').orWhere('s.idUsuario = :idLector', {
            idLector: lector.id,
          });

          if (lector.idArea) {
            qb.orWhere('s.idArea = :areaLector', { areaLector: lector.idArea });
          }
        }),
      );
    }

    if (filtro.idCategoria) {
      const categoria = await this.categoriaRepository.findOne({
        where: { idCategoria: filtro.idCategoria },
      });

      if (categoria) {
        const ids = [categoria.idCategoria];
        if (categoria.idCategoriaPadre) ids.push(categoria.idCategoriaPadre);

        consulta.andWhere(
          new Brackets((qb) => {
            qb.where('s.idCategoria IN (:...ids)', { ids }).orWhere(
              's.idCategoria IS NULL AND s.idArea = :areaCat',
              { areaCat: categoria.idArea },
            );
          }),
        );
      }
    } else if (filtro.idArea) {
      consulta.andWhere('s.idArea = :idArea', { idArea: filtro.idArea });
    }

    const texto = filtro.q?.trim();

    if (texto) {
      consulta.andWhere(
        new Brackets((qb) => {
          qb.where('s.titulo LIKE :q', { q: `%${texto}%` })
            .orWhere('s.descripcion LIKE :q', { q: `%${texto}%` })
            .orWhere('s.nombreOriginal LIKE :q', { q: `%${texto}%` })
            .orWhere('categoria.nombre LIKE :q', { q: `%${texto}%` });
        }),
      );
    }

    return consulta
      .orderBy('s.descargas', 'DESC')
      .addOrderBy('s.fechaActualizacion', 'DESC')
      .getMany();
  }

  async crear(
    dto: CreateSolucionDto,
    archivo: Express.Multer.File | undefined,
    idUsuario: number,
  ) {
    if (!archivo) {
      throw new BadRequestException('Adjunte el documento de la solución.');
    }

    try {
      await this.validarClasificacion(dto.idArea, dto.idCategoria);
      await this.validarCarpeta(dto.idCarpeta);
    } catch (error) {
      await unlink(archivo.path).catch(() => undefined);
      throw error;
    }

    const guardada = await this.solucionRepository.save(
      this.solucionRepository.create({
        titulo: dto.titulo.trim(),
        descripcion: dto.descripcion?.trim() || null,
        idArea: dto.idArea,
        idCategoria: dto.idCategoria ?? null,
        idCarpeta: dto.idCarpeta ?? null,
        nombreOriginal: archivo.originalname,
        nombreArchivo: archivo.filename,
        tipoMime: archivo.mimetype,
        tamano: archivo.size,
        ruta: archivo.path.replace(/\\/g, '/'),
        publica: dto.publica ?? true,
        activo: true,
        descargas: 0,
        idUsuario,
        origen: dto.contenidoHtml ? 'Editor' : 'Archivo',
        contenidoHtml: dto.contenidoHtml || null,
      }),
    );

    return this.obtener(guardada.idSolucion);
  }

  async obtener(idSolucion: number) {
    const solucion = await this.consultaBase()
      .where('s.idSolucion = :idSolucion', { idSolucion })
      .getOne();

    if (!solucion) {
      throw new NotFoundException('La solución no existe');
    }

    return solucion;
  }

  async actualizar(idSolucion: number, dto: UpdateSolucionDto) {
    const solucion = await this.obtener(idSolucion);

    const idArea = dto.idArea ?? solucion.idArea;
    const idCategoria =
      dto.idCategoria !== undefined
        ? dto.idCategoria
        : dto.idArea && dto.idArea !== solucion.idArea
          ? null
          : solucion.idCategoria;

    await this.validarClasificacion(idArea, idCategoria);
    await this.validarCarpeta(dto.idCarpeta);

    await this.solucionRepository.update(idSolucion, {
      titulo: dto.titulo?.trim() ?? solucion.titulo,
      idCarpeta: dto.idCarpeta !== undefined ? dto.idCarpeta : solucion.idCarpeta,
      descripcion:
        dto.descripcion !== undefined
          ? dto.descripcion.trim() || null
          : solucion.descripcion,
      idArea,
      idCategoria: idCategoria ?? null,
      publica: dto.publica ?? solucion.publica,
      activo: dto.activo ?? solucion.activo,
    });

    return this.obtener(idSolucion);
  }

  /*
   * Elimina la solución y su documento del servidor.
   * Pueden hacerlo administradores, supervisores o su autor.
   */
  async eliminar(idSolucion: number, lector: LectorSolucion) {
    const solucion = await this.solucionRepository.findOne({
      where: { idSolucion },
      select: { idSolucion: true, ruta: true, idUsuario: true },
    });

    if (!solucion) {
      throw new NotFoundException('La solución no existe');
    }

    const permitido =
      lector.rol === ROL.ADMINISTRADOR ||
      lector.rol === ROL.SUPERVISOR ||
      solucion.idUsuario === lector.id;

    if (!permitido) {
      throw new ForbiddenException(
        'Solo un administrador, un supervisor o el autor pueden eliminar esta solución',
      );
    }

    await this.solucionRepository.delete(idSolucion);

    if (solucion.ruta) {
      await unlink(solucion.ruta).catch(() => undefined);
    }

    return { idSolucion, eliminada: true };
  }

  /*
   * Contenido HTML de un documento creado en el sitio.
   */
  async contenido(idSolucion: number, lector: LectorSolucion | null) {
    const solucion = await this.validarAcceso(
      await this.solucionRepository.findOne({
        where: { idSolucion },
        select: {
          idSolucion: true,
          contenidoHtml: true,
          publica: true,
          activo: true,
          idArea: true,
          idUsuario: true,
        },
      }),
      lector,
    );

    return { idSolucion, contenidoHtml: solucion.contenidoHtml };
  }

  /*
   * Nueva versión del documento (desde el editor o un archivo).
   */
  async reemplazarDocumento(
    idSolucion: number,
    dto: ReemplazarDocumentoDto,
    archivo: Express.Multer.File | undefined,
  ) {
    if (!archivo) {
      throw new BadRequestException('Adjunte el documento.');
    }

    const actual = await this.solucionRepository.findOne({
      where: { idSolucion },
      select: {
        idSolucion: true,
        idArea: true,
        idCategoria: true,
        ruta: true,
        titulo: true,
        descripcion: true,
        publica: true,
      },
    });

    if (!actual) {
      await unlink(archivo.path).catch(() => undefined);
      throw new NotFoundException('La solución no existe');
    }

    const idArea = dto.idArea ?? actual.idArea;
    const idCategoria =
      dto.idCategoria !== undefined ? dto.idCategoria : actual.idCategoria;

    try {
      await this.validarClasificacion(idArea, idCategoria);
      await this.validarCarpeta(dto.idCarpeta);
    } catch (error) {
      await unlink(archivo.path).catch(() => undefined);
      throw error;
    }

    await this.solucionRepository.update(idSolucion, {
      ...(dto.idCarpeta !== undefined ? { idCarpeta: dto.idCarpeta } : {}),
      titulo: dto.titulo?.trim() || actual.titulo,
      descripcion:
        dto.descripcion !== undefined
          ? dto.descripcion.trim() || null
          : actual.descripcion,
      idArea,
      idCategoria: idCategoria ?? null,
      publica: dto.publica ?? actual.publica,
      nombreOriginal: archivo.originalname,
      nombreArchivo: archivo.filename,
      tipoMime: archivo.mimetype,
      tamano: archivo.size,
      ruta: archivo.path.replace(/\\/g, '/'),
      origen: dto.contenidoHtml ? 'Editor' : 'Archivo',
      contenidoHtml: dto.contenidoHtml || null,
    });

    /* Borra la versión anterior del disco. */
    if (actual.ruta) {
      await unlink(actual.ruta).catch(() => undefined);
    }

    return this.obtener(idSolucion);
  }

  /*
   * Datos del archivo para descargarlo; suma una descarga.
   */
  async archivo(idSolucion: number, lector: LectorSolucion | null) {
    const solucion = await this.validarAcceso(
      await this.solucionRepository.findOne({
        where: { idSolucion },
        select: {
          idSolucion: true,
          nombreOriginal: true,
          tipoMime: true,
          ruta: true,
          publica: true,
          activo: true,
          idArea: true,
          idUsuario: true,
        },
      }),
      lector,
    );

    await this.solucionRepository.increment({ idSolucion }, 'descargas', 1);

    return solucion;
  }
}
