import {
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';

import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';

import { UsersService } from '../users/users.service';
import { Acceso360Service } from './acceso-360.service';

/* Bloqueo temporal tras varios intentos fallidos (por usuario e IP). */
const MAX_INTENTOS = 5;
const BLOQUEO_MS = 15 * 60 * 1000;
import { LoginDto } from './dto/login.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly acceso360Service: Acceso360Service,
  ) {}

  private readonly intentos = new Map<string, { fallos: number; hasta: number }>();

  private claveIntento(usuario: string, ip: string) {
    return `${usuario.trim().toLowerCase()}|${ip}`;
  }

  private verificarBloqueo(clave: string) {
    const ahora = Date.now();
    for (const [k, v] of this.intentos) if (v.hasta && v.hasta < ahora) this.intentos.delete(k);
    const registro = this.intentos.get(clave);
    if (registro?.hasta && registro.hasta > ahora) {
      const minutos = Math.ceil((registro.hasta - ahora) / 60000);
      throw new UnauthorizedException(
        `Demasiados intentos fallidos. Intente de nuevo en ${minutos} minuto${minutos === 1 ? '' : 's'}.`,
      );
    }
  }

  private registrarFallo(clave: string) {
    const registro = this.intentos.get(clave) ?? { fallos: 0, hasta: 0 };
    registro.fallos++;
    if (registro.fallos >= MAX_INTENTOS) {
      registro.hasta = Date.now() + BLOQUEO_MS;
      registro.fallos = 0;
    }
    this.intentos.set(clave, registro);
  }

  /*
   * 1) Usuario y contraseña propios de la plataforma.
   * 2) Si no coinciden, código y contraseña de Comercial 360 (MASTERAUTO).
   */
  correoDe(idUsuario: number) {
    return this.usersService.correoDe(idUsuario);
  }

  async login(loginDto: LoginDto, ip = '') {
    const clave = this.claveIntento(loginDto.usuario, ip);
    this.verificarBloqueo(clave);

    const usuario = await this.usersService.findByUsername(
      loginDto.usuario,
    );

    if (usuario && !usuario.activo) {
      throw new UnauthorizedException(
        'Usuario inactivo',
      );
    }

    if (
      usuario &&
      (await bcrypt.compare(loginDto.contrasenia, usuario.contrasenia))
    ) {
      this.intentos.delete(clave);
      return this.emitirSesion(usuario);
    }

    const cuenta360 = await this.acceso360Service.validarCredenciales360(
      loginDto.usuario,
      loginDto.contrasenia,
    );

    if (cuenta360) {
      this.intentos.delete(clave);
      return this.emitirSesion(cuenta360);
    }

    this.registrarFallo(clave);
    throw new UnauthorizedException(
      'Usuario o contraseña incorrectos',
    );
  }

  /* Genera el token de la plataforma para un usuario ya validado. */
  async emitirSesion(usuario: {
    id: number;
    usuario: string;
    idRol: number | null;
    rol?: { nombre: string } | null;
    nombre?: string | null;
  }) {
    const payload = {
      sub: usuario.id,
      usuario: usuario.usuario,
      nombre: usuario.nombre ?? null,
      idRol: usuario.idRol,
      rol: usuario.rol?.nombre ?? null,
    };

    const token = await this.jwtService.signAsync(payload);

    return {
      mensaje: 'Inicio de sesión correcto',
      token,
      usuario: {
        id: usuario.id,
        usuario: usuario.usuario,
        nombre: usuario.nombre ?? null,
        idRol: usuario.idRol,
        rol: usuario.rol?.nombre ?? null,
      },
    };
  }
}