import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';

import { Brackets, Repository } from 'typeorm';

import { unlink } from 'fs/promises';

import { Solucion } from './entities/solucion.entity';
import {
  CreateSolucionDto,
  ReemplazarDocumentoDto,
  UpdateSolucionDto,
} from './dto/solucion.dto';
import { Categoria } from '../categorias/entities/categoria.entity';
import { Area } from '../areas/entities/area.entity';

export interface FiltroSoluciones {
  idArea?: number;
  idCategoria?: number;
  q?: string;
  soloPublicas?: boolean;
  incluirInactivas?: boolean;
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
  ) {}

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

    await this.solucionRepository.update(idSolucion, {
      titulo: dto.titulo?.trim() ?? solucion.titulo,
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
   * Contenido HTML de un documento creado en el sitio.
   */
  async contenido(idSolucion: number, soloPublicas: boolean) {
    const solucion = await this.solucionRepository.findOne({
      where: { idSolucion },
      select: {
        idSolucion: true,
        contenidoHtml: true,
        publica: true,
        activo: true,
      },
    });

    if (!solucion || (soloPublicas && (!solucion.publica || !solucion.activo))) {
      throw new NotFoundException('La solución no existe');
    }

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
    } catch (error) {
      await unlink(archivo.path).catch(() => undefined);
      throw error;
    }

    await this.solucionRepository.update(idSolucion, {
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
  async archivo(idSolucion: number, soloPublicas: boolean) {
    const solucion = await this.solucionRepository.findOne({
      where: { idSolucion },
      select: {
        idSolucion: true,
        nombreOriginal: true,
        tipoMime: true,
        ruta: true,
        publica: true,
        activo: true,
      },
    });

    if (!solucion || (soloPublicas && (!solucion.publica || !solucion.activo))) {
      throw new NotFoundException('La solución no existe');
    }

    await this.solucionRepository.increment({ idSolucion }, 'descargas', 1);

    return solucion;
  }
}
