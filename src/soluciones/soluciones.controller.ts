import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { NotFoundException } from '@nestjs/common';

import { FileInterceptor } from '@nestjs/platform-express';

import type { Request, Response } from 'express';

import { existsSync } from 'fs';
import { readFile, stat } from 'fs/promises';

import { resolve } from 'path';

import { SolucionesService } from './soluciones.service';
import {
  CarpetaSolucionDto,
  CreateSolucionDto,
  ReemplazarDocumentoDto,
  UpdateCarpetaSolucionDto,
  UpdateSolucionDto,
} from './dto/solucion.dto';
import { opcionesDocumentoSolucion } from './soluciones.config';

import { JwtAuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { ROLES_AGENTE, esAgente } from '../common/roles.constants';

const lectorDe = (request: any) => ({
  id: Number(request.user.sub),
  rol: (request.user.rol as string | null) ?? null,
});

const numero = (v?: string) => (v && Number(v) > 0 ? Number(v) : undefined);

/*
 * Envía el documento al navegador (inline para PDF).
 */
/*
 * Copia en memoria de los documentos ya leídos: el disco del
 * servidor es compartido con otros servicios y puede estar
 * saturado. Límite total para no crecer sin control.
 */
const LIMITE_CACHE = 150 * 1024 * 1024;
const cacheArchivos = new Map<string, { datos: Buffer; etag: string }>();
let bytesEnCache = 0;

async function leerConCache(ruta: string) {
  const info = await stat(ruta);
  const etag = `"${info.size.toString(16)}-${Math.floor(info.mtimeMs).toString(16)}"`;
  const enCache = cacheArchivos.get(ruta);

  if (enCache && enCache.etag === etag) {
    /* Se mueve al final: el más usado es el último en salir. */
    cacheArchivos.delete(ruta);
    cacheArchivos.set(ruta, enCache);
    return enCache;
  }

  const datos = await readFile(ruta);
  const entrada = { datos, etag };

  if (enCache) bytesEnCache -= enCache.datos.length;
  cacheArchivos.set(ruta, entrada);
  bytesEnCache += datos.length;

  for (const [clave, valor] of cacheArchivos) {
    if (bytesEnCache <= LIMITE_CACHE) break;
    cacheArchivos.delete(clave);
    bytesEnCache -= valor.datos.length;
  }

  return entrada;
}

async function enviarArchivo(
  datos: { nombreOriginal: string; tipoMime: string; ruta: string },
  request: Request,
  response: Response,
) {
  const ruta = resolve(process.cwd(), datos.ruta);

  if (!existsSync(ruta)) {
    throw new BadRequestException('El archivo ya no está disponible.');
  }

  const archivo = await leerConCache(ruta);

  response.set({
    'Content-Type': datos.tipoMime,
    'Content-Disposition': `${
      datos.tipoMime === 'application/pdf' ? 'inline' : 'attachment'
    }; filename*=UTF-8''${encodeURIComponent(datos.nombreOriginal)}`,
    /* El navegador guarda el documento y solo pregunta si cambió. */
    'Cache-Control': 'private, no-cache',
    ETag: archivo.etag,
  });

  if (request.headers['if-none-match'] === archivo.etag) {
    response.status(304);
    return undefined;
  }

  return new StreamableFile(archivo.datos, { length: archivo.datos.length });
}

@Controller('soluciones')
export class SolucionesController {
  constructor(private readonly solucionesService: SolucionesService) {}

  /*
   * Cualquier usuario con sesión consulta las soluciones activas.
   * Los agentes pueden incluir las archivadas con ?todas=true.
   */
  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...ROLES_AGENTE)
  listar(
    @Req() request: any,
    @Query('idArea') idArea?: string,
    @Query('idCategoria') idCategoria?: string,
    @Query('q') q?: string,
    @Query('todas') todas?: string,
  ) {
    return this.solucionesService.listar({
      idArea: numero(idArea),
      idCategoria: numero(idCategoria),
      q,
      incluirInactivas: todas === 'true' && esAgente(request.user.rol),
      lector: lectorDe(request),
    });
  }

  /* ---------- Carpetas ---------- */

  @Get('carpetas')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...ROLES_AGENTE)
  listarCarpetas() {
    return this.solucionesService.listarCarpetas();
  }

  @Post('carpetas')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...ROLES_AGENTE)
  crearCarpeta(@Body() dto: CarpetaSolucionDto, @Req() request: any) {
    return this.solucionesService.crearCarpeta(dto, Number(request.user.sub));
  }

  @Patch('carpetas/:idCarpeta')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...ROLES_AGENTE)
  actualizarCarpeta(
    @Param('idCarpeta', ParseIntPipe) idCarpeta: number,
    @Body() dto: UpdateCarpetaSolucionDto,
  ) {
    return this.solucionesService.actualizarCarpeta(idCarpeta, dto);
  }

  /* Solo administradores y supervisores; las soluciones pasan a "Sin carpeta". */
  @Delete('carpetas/:idCarpeta')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Supervisor', 'Administrador')
  eliminarCarpeta(@Param('idCarpeta', ParseIntPipe) idCarpeta: number) {
    return this.solucionesService.eliminarCarpeta(idCarpeta);
  }

  /* ---------- Soluciones ---------- */

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...ROLES_AGENTE)
  @UseInterceptors(FileInterceptor('archivo', opcionesDocumentoSolucion))
  crear(
    @Body() dto: CreateSolucionDto,
    @UploadedFile() archivo: Express.Multer.File,
    @Req() request: any,
  ) {
    return this.solucionesService.crear(dto, archivo, request.user.sub);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...ROLES_AGENTE)
  actualizar(
    @Param('id', ParseIntPipe) idSolucion: number,
    @Body() dto: UpdateSolucionDto,
  ) {
    return this.solucionesService.actualizar(idSolucion, dto);
  }

  @Patch(':id/documento')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...ROLES_AGENTE)
  @UseInterceptors(FileInterceptor('archivo', opcionesDocumentoSolucion))
  reemplazar(
    @Param('id', ParseIntPipe) idSolucion: number,
    @Body() dto: ReemplazarDocumentoDto,
    @UploadedFile() archivo: Express.Multer.File,
  ) {
    return this.solucionesService.reemplazarDocumento(idSolucion, dto, archivo);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...ROLES_AGENTE)
  eliminar(
    @Param('id', ParseIntPipe) idSolucion: number,
    @Req() request: any,
  ) {
    return this.solucionesService.eliminar(idSolucion, lectorDe(request));
  }

  @Get(':id/contenido')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...ROLES_AGENTE)
  contenido(
    @Param('id', ParseIntPipe) idSolucion: number,
    @Req() request: any,
  ) {
    return this.solucionesService.contenido(idSolucion, lectorDe(request));
  }

  @Get(':id/archivo')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...ROLES_AGENTE)
  async descargar(
    @Param('id', ParseIntPipe) idSolucion: number,
    @Req() request: any,
    @Res({ passthrough: true }) response: Response,
  ) {
    const datos = await this.solucionesService.archivo(
      idSolucion,
      lectorDe(request),
    );
    return enviarArchivo(datos, request, response);
  }
}

/*
 * Soluciones públicas: portal sin iniciar sesión.
 */
@Controller('publico/soluciones')
export class SolucionesPublicoController {
  /* Las soluciones solo las ve el personal de IT: el portal público no las muestra. */
  @Get()
  listar() {
    return [];
  }

  @Get(':id/contenido')
  contenido() {
    throw new NotFoundException('Las soluciones solo están disponibles para el personal de IT');
  }

  @Get(':id/archivo')
  descargar() {
    throw new NotFoundException('Las soluciones solo están disponibles para el personal de IT');
  }
}
