import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';

import {
  PrioridadesService,
} from './prioridades.service';

import {
  CreatePrioridadDto,
} from './dto/create-prioridad.dto';

import {
  UpdatePrioridadStatusDto,
} from './dto/update-prioridad-status.dto';

import { UpdatePrioridadNombreDto } from './dto/update-prioridad-nombre.dto';

import {
  JwtAuthGuard,
} from '../auth/auth.guard';

import {
  RolesGuard,
} from '../auth/roles.guard';

import {
  Roles,
} from '../auth/roles.decorator';

@Controller('prioridades')
export class PrioridadesController {
  constructor(
    private readonly prioridadesService:
      PrioridadesService,
  ) {}

  @Post()
  @UseGuards(
    JwtAuthGuard,
    RolesGuard,
  )
  @Roles('Administrador')
  create(
    @Body()
    createPrioridadDto:
      CreatePrioridadDto,
  ) {
    return this.prioridadesService.create(
      createPrioridadDto,
    );
  }

  @Get('activas')
  @UseGuards(JwtAuthGuard)
  findActivas() {
    return this.prioridadesService.findActivas();
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  findAll() {
    return this.prioridadesService.findAll();
  }

  @Patch(':id/estado')
  @UseGuards(
    JwtAuthGuard,
    RolesGuard,
  )
  @Roles('Administrador')
  updateStatus(
    @Param(
      'id',
      ParseIntPipe,
    )
    idPrioridad: number,

    @Body()
    updatePrioridadStatusDto:
      UpdatePrioridadStatusDto,
  ) {
    return this.prioridadesService.updateStatus(
      idPrioridad,
      updatePrioridadStatusDto,
    );
  }

  @Patch(':id/nombre')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Administrador')
  cambiarNombre(
    @Param('id', ParseIntPipe) idPrioridad: number,
    @Body() dto: UpdatePrioridadNombreDto,
  ) {
    return this.prioridadesService.cambiarNombre(idPrioridad, dto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Administrador')
  eliminar(@Param('id', ParseIntPipe) idPrioridad: number) {
    return this.prioridadesService.eliminar(idPrioridad);
  }
}
