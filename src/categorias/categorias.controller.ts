import { UpdateCategoriaReglasDto } from './dto/update-categoria-reglas.dto';
import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';

import { CategoriasService } from './categorias.service';
import { CreateCategoriaDto } from './dto/create-categoria.dto';
import { UpdateCategoriaStatusDto } from './dto/update-categoria-status.dto';
import { CreateAreaDto, UpdateAreaDto } from './dto/area.dto';

import { JwtAuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

@Controller('categorias')
export class CategoriasController {
  constructor(
    private readonly categoriasService: CategoriasService,
  ) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Administrador')
  create(
    @Body()
    createCategoriaDto: CreateCategoriaDto,
  ) {
    return this.categoriasService.create(
      createCategoriaDto,
    );
  }

  /*
   * Árbol Área › Categoría › Subcategoría.
   * ?todas=true incluye inactivas (administración).
   */
  @Get('arbol')
  @UseGuards(JwtAuthGuard)
  arbol(@Query('todas') todas?: string) {
    return this.categoriasService.arbol(todas !== 'true');
  }

  @Get('areas')
  @UseGuards(JwtAuthGuard)
  findAreas() {
    return this.categoriasService.findAreas();
  }

  @Post('areas')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Administrador')
  crearArea(@Body() dto: CreateAreaDto) {
    return this.categoriasService.crearArea(dto);
  }

  @Patch('areas/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Administrador')
  actualizarArea(
    @Param('id', ParseIntPipe) idArea: number,
    @Body() dto: UpdateAreaDto,
  ) {
    return this.categoriasService.actualizarArea(idArea, dto);
  }

  @Get('activas')
  @UseGuards(JwtAuthGuard)
  findActivas() {
    return this.categoriasService.findActivas();
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  findAll() {
    return this.categoriasService.findAll();
  }

  @Patch(':id/reglas')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Administrador')
  actualizarReglas(
    @Param('id', ParseIntPipe) idCategoria: number,
    @Body() dto: UpdateCategoriaReglasDto,
  ) {
    return this.categoriasService.actualizarReglas(idCategoria, dto);
  }

  @Patch(':id/estado')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Administrador')
  actualizarEstado(
    @Param('id', ParseIntPipe)
    idCategoria: number,

    @Body()
    updateCategoriaStatusDto: UpdateCategoriaStatusDto,
  ) {
    return this.categoriasService.actualizarEstado(
      idCategoria,
      updateCategoriaStatusDto,
    );
  }
}