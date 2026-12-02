import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';

import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserStatusDto } from './dto/update-user-status.dto';
import { UpdateUserNombreDto } from './dto/update-user-nombre.dto';
import { UpdateUserCodigoMasterautoDto } from './dto/update-user-codigo-masterauto.dto';
import { UpdateUserCorreoDto } from './dto/update-user-correo.dto';
import { UpdateUserAreaDto } from './dto/update-user-area.dto';
import { UpdateUserPasswordDto } from './dto/update-user-password.dto';
import { UpdateUserRolDto } from './dto/update-user-rol.dto';

import { JwtAuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

@Controller('usuarios')
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
  ) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Administrador')
  create(
    @Body() createUserDto: CreateUserDto,
  ) {
    return this.usersService.create(
      createUserDto,
    );
  }

  @Get('tecnicos')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(
    'Técnico',
    'Administrador',
    'Supervisor',
  )
  findTecnicos() {
    return this.usersService.findTecnicos();
  }

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Administrador')
  findAll() {
    return this.usersService.findAll();
  }

  @Patch(':id/usuario')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Administrador')
  cambiarNombreUsuario(
    @Param('id', ParseIntPipe) idUsuario: number,
    @Body() dto: UpdateUserNombreDto,
  ) {
    return this.usersService.cambiarNombreUsuario(idUsuario, dto);
  }

  @Patch(':id/correo')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Administrador')
  actualizarCorreo(
    @Param('id', ParseIntPipe)
    idUsuario: number,

    @Body()
    updateUserCorreoDto: UpdateUserCorreoDto,
  ) {
    return this.usersService.actualizarCorreo(
      idUsuario,
      updateUserCorreoDto,
    );
  }

  @Patch(':id/area')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Administrador')
  actualizarArea(
    @Param('id', ParseIntPipe) idUsuario: number,
    @Body() dto: UpdateUserAreaDto,
  ) {
    return this.usersService.actualizarArea(idUsuario, dto);
  }

  @Patch(':id/contrasenia')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Administrador')
  cambiarContrasenia(
    @Param('id', ParseIntPipe) idUsuario: number,
    @Body() dto: UpdateUserPasswordDto,
  ) {
    return this.usersService.cambiarContrasenia(idUsuario, dto);
  }

  @Patch(':id/rol')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Administrador')
  cambiarRol(
    @Param('id', ParseIntPipe) idUsuario: number,
    @Body() dto: UpdateUserRolDto,
    @Req() request: any,
  ) {
    return this.usersService.cambiarRol(idUsuario, dto, Number(request.user.sub));
  }

  @Patch(':id/estado')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Administrador')
  actualizarEstado(
    @Param('id', ParseIntPipe)
    idUsuario: number,

    @Body()
    updateUserStatusDto: UpdateUserStatusDto,

    @Req()
    request: any,
  ) {
    return this.usersService.actualizarEstado(
      idUsuario,
      updateUserStatusDto,
      request.user.sub,
    );
  }

  @Patch(':id/codigo-masterauto')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Administrador')
  cambiarCodigoMasterauto(
    @Param('id', ParseIntPipe)
    idUsuario: number,

    @Body()
    dto: UpdateUserCodigoMasterautoDto,
  ) {
    return this.usersService.cambiarCodigoMasterauto(idUsuario, dto);
  }

  /*
   * Elimina un usuario solo si no tiene tickets creados ni asignados
   * ni participación en el historial de ningún ticket.
   */
  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Administrador')
  eliminar(
    @Param('id', ParseIntPipe)
    idUsuario: number,

    @Req()
    request: any,
  ) {
    return this.usersService.eliminar(idUsuario, request.user.sub);
  }
}
