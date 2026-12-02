import {
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { createHmac, randomBytes, timingSafeEqual } from 'crypto';
import * as bcrypt from 'bcrypt';

import { User } from '../users/entities/user.entity';
import { ID_ROL } from '../common/roles.constants';
import { motorBaseDatos } from '../common/dialecto-sql';

/*
 * Acceso desde Comercial 360 (inicio de sesión único).
 *
 * Comercial 360 genera un pase firmado con HMAC-SHA256 y la clave
 * compartida SSO_360_SECRETO:
 *
 *   base64url(JSON {c?: codigo, m: correo, n: nombre, exp: segundos unix, j: único})
 *   + "." + base64url(HMAC-SHA256(parte1, clave))
 *
 * La sesión de 360 guarda el correo y el nombre del usuario (no el código),
 * así que el usuario se identifica en MASTERAUTO.users por correo + nombre
 * (combinación única), o por código si 360 lo envía. El pase vence en
 * segundos y solo se acepta una vez. El usuario de la plataforma se enlaza
 * por usuarios.codigoMasterauto.
 */
const VIGENCIA_MAXIMA_SEG = 300;

type Fila360 = { codigo: string; nombre: string | null; correo: string | null };

interface Pase {
  c?: string | null;
  m?: string | null;
  n?: string | null;
  exp: number;
  j: string;
}

@Injectable()
export class Acceso360Service {
  private readonly logger = new Logger('Acceso360');
  private readonly usados = new Map<string, number>();

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly dataSource: DataSource,
  ) {}

  /* Valida el pase y devuelve el usuario de la plataforma (lo crea si hace falta). */
  async resolverUsuario(pase: string): Promise<User> {
    const datos = this.validarPase(pase);

    if (motorBaseDatos() !== 'mssql') {
      throw new ServiceUnavailableException('El acceso desde Comercial 360 requiere SQL Server.');
    }

    const codigoPase = (datos.c ?? '').trim();
    const correoPase = (datos.m ?? '').trim();
    const nombrePase = (datos.n ?? '').trim();

    let filas: Fila360[];

    if (codigoPase) {
      filas = await this.dataSource.query(
        'SELECT codigo, nombre, correo FROM dbo.v_usuarios_masterauto WHERE codigo = @0',
        [codigoPase],
      );
      /* Hay códigos repetidos: se prefiere el registro con el mismo correo. */
      const igual = filas.filter(
        (f) => correoPase && (f.correo ?? '').trim().toLowerCase() === correoPase.toLowerCase(),
      );
      if (igual.length) filas = igual;
    } else {
      filas = await this.dataSource.query(
        `SELECT DISTINCT codigo, nombre, correo FROM dbo.v_usuarios_masterauto
          WHERE LOWER(LTRIM(RTRIM(correo))) = LOWER(@0)
            AND LOWER(LTRIM(RTRIM(nombre))) = LOWER(@1)`,
        [correoPase, nombrePase],
      );
      if (new Set(filas.map((f) => f.codigo)).size > 1) {
        throw new UnauthorizedException(
          'Su correo y nombre corresponden a varios usuarios de Comercial 360. Pida al administrador que enlace su cuenta.',
        );
      }
    }

    if (!filas.length) {
      throw new UnauthorizedException('El usuario de Comercial 360 no existe en MASTERAUTO.');
    }

    return this.cuentaParaUsuario360(filas[0]);
  }

  /*
   * Inicio de sesión directo con el código y la contraseña de Comercial 360.
   * La contraseña la valida MASTERAUTO con dbo.pg2_validar_usuario
   * (script database/sqlserver/04_validar_usuario_360.sql); la plataforma
   * nunca lee ni guarda contraseñas de 360. Devuelve null si no coinciden.
   */
  private avisoSinProcedimiento = false;

  async validarCredenciales360(codigo: string, contrasenia: string): Promise<User | null> {
    if (motorBaseDatos() !== 'mssql') return null;

    const cod = (codigo ?? '').trim();
    if (!cod || cod.length > 50 || !contrasenia || contrasenia.length > 50) return null;

    let filas: Fila360[];
    try {
      filas = await this.dataSource.query(
        'EXEC [MASTERAUTO].[dbo].[pg2_validar_usuario] @0, @1',
        [cod, contrasenia],
      );
    } catch (error) {
      if (!this.avisoSinProcedimiento) {
        this.avisoSinProcedimiento = true;
        this.logger.warn(
          `No se pudo validar con Comercial 360 (¿falta ejecutar 04_validar_usuario_360.sql?): ${(error as Error).message}`,
        );
      }
      return null;
    }

    if (!filas?.length) return null;
    return this.cuentaParaUsuario360(filas[0]);
  }

  /* Cuenta de la plataforma para un usuario de MASTERAUTO: enlazada, por correo o nueva. */
  private async cuentaParaUsuario360(fila: Fila360): Promise<User> {
    const codigo = String(fila.codigo).trim();
    const correo = (fila.correo ?? '').trim() || null;
    const nombreReal = (fila.nombre ?? '').trim().slice(0, 150) || null;

    // 1) Ya enlazado
    let usuario = await this.userRepository.findOne({ where: { codigoMasterauto: codigo } });

    // 2) Solicitante existente con el mismo correo y sin enlazar
    //    (los agentes se enlazan solo a mano, desde Usuarios)
    if (!usuario && correo) {
      const candidatos = await this.userRepository
        .createQueryBuilder('u')
        .where('LOWER(u.correo) = LOWER(:correo)', { correo })
        .andWhere('u.codigoMasterauto IS NULL')
        .andWhere('u.idRol = :rol', { rol: ID_ROL.SOLICITANTE })
        .getMany();
      if (candidatos.length === 1) {
        usuario = candidatos[0];
        await this.userRepository.update(usuario.id, { codigoMasterauto: codigo });
        this.logger.log(`Usuario ${usuario.usuario} enlazado con el código ${codigo} por correo`);
      }
    }

    // 3) Nuevo solicitante
    if (!usuario) {
      const nombre = await this.nombreDisponible(codigo);
      const nuevo = this.userRepository.create({
        usuario: nombre,
        correo,
        contrasenia: await bcrypt.hash(randomBytes(32).toString('hex'), 10),
        activo: true,
        idRol: ID_ROL.SOLICITANTE,
        idArea: null,
        codigoMasterauto: codigo,
        nombre: nombreReal,
      });
      const guardado = await this.userRepository.save(nuevo);
      this.logger.log(`Usuario ${nombre} creado desde Comercial 360`);
      usuario = await this.userRepository.findOne({ where: { id: guardado.id } });
    }

    if (!usuario) {
      throw new UnauthorizedException('No fue posible iniciar sesión.');
    }

    if (!usuario.activo) {
      throw new UnauthorizedException('Su usuario está inactivo en la plataforma de tickets.');
    }

    /* El nombre se mantiene al día con MASTERAUTO. */
    if (nombreReal && usuario.nombre !== nombreReal) {
      await this.userRepository.update(usuario.id, { nombre: nombreReal });
      usuario.nombre = nombreReal;
    }

    return usuario;
  }

  private validarPase(pase: string): Pase {
    const clave = process.env.SSO_360_SECRETO;
    if (!clave || clave.length < 32) {
      throw new ServiceUnavailableException('El acceso desde Comercial 360 no está configurado.');
    }

    const partes = (pase ?? '').split('.');
    if (partes.length !== 2) throw new UnauthorizedException('Pase de acceso inválido.');

    const esperada = createHmac('sha256', clave).update(partes[0]).digest();
    const recibida = Buffer.from(partes[1], 'base64url');
    if (recibida.length !== esperada.length || !timingSafeEqual(recibida, esperada)) {
      throw new UnauthorizedException('Pase de acceso inválido.');
    }

    let datos: Pase;
    try {
      datos = JSON.parse(Buffer.from(partes[0], 'base64url').toString('utf8'));
    } catch {
      throw new UnauthorizedException('Pase de acceso inválido.');
    }

    const ahora = Math.floor(Date.now() / 1000);
    if (
      !this.identificacionValida(datos) ||
      typeof datos.j !== 'string' || !datos.j ||
      typeof datos.exp !== 'number' || datos.exp < ahora || datos.exp > ahora + VIGENCIA_MAXIMA_SEG
    ) {
      throw new UnauthorizedException('El pase de acceso venció. Vuelva a abrir la opción desde Comercial 360.');
    }

    /* Un solo uso */
    for (const [j, vence] of this.usados) if (vence < ahora) this.usados.delete(j);
    if (this.usados.has(datos.j)) {
      throw new UnauthorizedException('El pase de acceso ya fue utilizado.');
    }
    this.usados.set(datos.j, datos.exp);

    return datos;
  }

  /* Debe traer el código, o el correo y el nombre. */
  private identificacionValida(d: Pase): boolean {
    const texto = (v: unknown, max: number) =>
      typeof v === 'string' && v.trim().length > 0 && v.length <= max;
    if (d.c != null && d.c !== '') return texto(d.c, 50);
    return texto(d.m, 150) && texto(d.n, 150);
  }

  /* Nombre de usuario libre: el código, o código.360, código.360-2… */
  private async nombreDisponible(codigo: string): Promise<string> {
    const opciones = [codigo, `${codigo}.360`];
    for (let i = 2; i < 50; i++) opciones.push(`${codigo}.360-${i}`);
    for (const nombre of opciones) {
      const existe = await this.userRepository
        .createQueryBuilder('u')
        .where('LOWER(u.usuario) = LOWER(:nombre)', { nombre })
        .getCount();
      if (!existe) return nombre;
    }
    throw new UnauthorizedException('No fue posible crear el usuario.');
  }
}
