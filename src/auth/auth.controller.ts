import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';

import { AuthService } from './auth.service';
import { Acceso360Service } from './acceso-360.service';
import { LoginDto } from './dto/login.dto';
import { JwtAuthGuard } from './auth.guard';
import { RolesGuard } from './roles.guard';
import { Roles } from './roles.decorator';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly acceso360Service: Acceso360Service,
  ) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() loginDto: LoginDto, @Req() request: any) {
    /* Detrás de IIS la IP real llega en X-Forwarded-For. */
    /* IIS puede incluir el puerto (1.2.3.4:5678), que cambia en cada conexión. */
    const reenviada = String(request.headers?.['x-forwarded-for'] ?? '').split(',')[0].trim();
    const ip = (reenviada || request.ip || '')
      .replace(/^\[([^\]]+)\](:\d+)?$/, '$1')
      .replace(/^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/, '$1');
    return this.authService.login(loginDto, ip);
  }

  /* Acceso con el pase firmado que genera Comercial 360. */
  @Post('acceso-360')
  @HttpCode(HttpStatus.OK)
  async acceso360(@Body() body: { pase?: string }) {
    const usuario = await this.acceso360Service.resolverUsuario(String(body?.pase ?? ''));
    return this.authService.emitirSesion(usuario);
  }

  @Get('perfil')
  @UseGuards(JwtAuthGuard)
  async perfil(@Req() request: any) {
    return {
      mensaje: 'Token válido',
      usuario: {
        ...request.user,
        correo: await this.authService.correoDe(request.user.sub),
      },
    };
  }

  @Get('admin')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Administrador')
  accesoAdministrador(@Req() request: any) {
    return {
      mensaje: 'Acceso autorizado para administrador',
      usuario: request.user,
    };
  }
}