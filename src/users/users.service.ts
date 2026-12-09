import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';

import { User } from './entities/user.entity';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserStatusDto } from './dto/update-user-status.dto';
import { UpdateUserNombreDto } from './dto/update-user-nombre.dto';
import { UpdateUserCodigoMasterautoDto } from './dto/update-user-codigo-masterauto.dto';
import { UpdateUserCorreoDto } from './dto/update-user-correo.dto';
import { UpdateUserAreaDto } from './dto/update-user-area.dto';
import { UpdateUserPasswordDto } from './dto/update-user-password.dto';
import { UpdateUserRolDto } from './dto/update-user-rol.dto';
import { Area } from '../areas/entities/area.entity';
import { IDS_ROLES_AGENTE } from '../common/roles.constants';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  async create(createUserDto: CreateUserDto) {
    /*
     * Validamos que el rol recibido
     * corresponda a uno de los roles
     * existentes en el sistema.
     *
     * 1 = Solicitante
     * 2 = Técnico
     * 6 = Supervisor
     * 7 = Administrador
     */
    const rolesPermitidos = [
      1,
      2,
      6,
      7,
    ];

    if (
      !rolesPermitidos.includes(
        createUserDto.idRol,
      )
    ) {
      throw new BadRequestException(
        'El rol seleccionado no existe',
      );
    }

    /*
     * Verificamos que no exista otro
     * usuario con el mismo nombre.
     */
    const usuarioExistente =
      await this.userRepository.findOne({
        where: {
          usuario: createUserDto.usuario,
        },
      });

    if (usuarioExistente) {
      throw new BadRequestException(
        'El usuario ya existe',
      );
    }

    /*
     * Ciframos la contraseña antes
     * de almacenarla en la base de datos.
     */
    const contraseniaCifrada =
      await bcrypt.hash(
        createUserDto.contrasenia,
        10,
      );

    const nuevoUsuario =
      this.userRepository.create({
        usuario: createUserDto.usuario,
        correo:
          createUserDto.correo?.trim().toLowerCase() || null,
        contrasenia: contraseniaCifrada,
        idRol: createUserDto.idRol,
      });

    const usuarioGuardado =
      await this.userRepository.save(
        nuevoUsuario,
      );

    /*
     * No devolvemos la contraseña
     * ni el hash almacenado.
     */
    return {
      id: usuarioGuardado.id,
      usuario: usuarioGuardado.usuario,
      correo: usuarioGuardado.correo,
      activo: usuarioGuardado.activo,
      idRol: usuarioGuardado.idRol,
      fechaCreacion:
        usuarioGuardado.fechaCreacion,
    };
  }

  async findAll() {
    return this.userRepository.find({
      select: {
        id: true,
        usuario: true,
        nombre: true,
        correo: true,
        activo: true,
        idRol: true,
        idArea: true,
        fechaCreacion: true,
        codigoMasterauto: true,
      },
      order: {
        usuario: 'ASC',
      },
    });
  }

  /*
   * El administrador asigna una nueva contraseña.
   */
  async cambiarContrasenia(idUsuario: number, dto: UpdateUserPasswordDto) {
    const existe = await this.userRepository.count({ where: { id: idUsuario } });

    if (!existe) {
      throw new NotFoundException('El usuario no existe');
    }

    await this.userRepository.update(idUsuario, {
      contrasenia: await bcrypt.hash(dto.contrasenia, 10),
    });

    return { id: idUsuario, actualizado: true };
  }

  /*
   * Cambia el rol. El administrador no puede quitarse
   * su propio rol para no quedarse sin acceso.
   */
  async cambiarRol(
    idUsuario: number,
    dto: UpdateUserRolDto,
    idAdministrador: number,
  ) {
    const usuario = await this.userRepository.findOne({
      where: { id: idUsuario },
    });

    if (!usuario) {
      throw new NotFoundException('El usuario no existe');
    }

    if (idUsuario === idAdministrador && dto.idRol !== usuario.idRol) {
      throw new BadRequestException('No puede cambiar el rol de su propia cuenta');
    }

    await this.userRepository.update(idUsuario, { idRol: dto.idRol });

    return { id: idUsuario, idRol: dto.idRol };
  }

  /*
   * Asigna (o quita con null) el área del usuario.
   */
  async actualizarArea(idUsuario: number, dto: UpdateUserAreaDto) {
    const usuario = await this.userRepository.findOne({
      where: { id: idUsuario },
    });

    if (!usuario) {
      throw new NotFoundException('El usuario no existe');
    }

    const idArea = dto.idArea ?? null;

    if (idArea) {
      const existe = await this.userRepository.manager.count(Area, {
        where: { idArea },
      });

      if (!existe) {
        throw new NotFoundException('El área seleccionada no existe');
      }
    }

    await this.userRepository.update(idUsuario, { idArea });

    return { id: idUsuario, idArea };
  }

  /*
   * Agentes activos que pueden recibir
   * tickets: Técnico, Supervisor y Administrador.
   */
  async findTecnicos() {
    return this.userRepository.find({
      where: {
        idRol: In(IDS_ROLES_AGENTE),
        activo: true,
      },
      select: {
        id: true,
        usuario: true,
        nombre: true,
        activo: true,
        idRol: true,
      },
      order: {
        usuario: 'ASC',
      },
    });
  }

  /* Correo registrado del usuario (para sugerirlo al crear un ticket). */
  async correoDe(idUsuario: number): Promise<string | null> {
    const usuario = await this.userRepository.findOne({
      where: { id: idUsuario },
      select: { id: true, correo: true },
    });
    return usuario?.correo ?? null;
  }

  async findByUsername(usuario: string) {
    return this.userRepository.findOne({
      where: {
        usuario,
      },
      select: {
        id: true,
        usuario: true,
        nombre: true,
        contrasenia: true,
        activo: true,
        fechaCreacion: true,
        idRol: true,
      },
      relations: {
        rol: true,
      },
    });
  }

  async cambiarNombreUsuario(idUsuario: number, dto: UpdateUserNombreDto) {
    const usuario = await this.userRepository.findOne({ where: { id: idUsuario } });

    if (!usuario) {
      throw new NotFoundException('El usuario no existe');
    }

    const nuevo = dto.usuario.trim();

    const repetido = await this.userRepository
      .createQueryBuilder('u')
      .where('LOWER(u.usuario) = LOWER(:nuevo)', { nuevo })
      .andWhere('u.id <> :id', { id: idUsuario })
      .getCount();

    if (repetido) {
      throw new BadRequestException(`Ya existe un usuario llamado ${nuevo}`);
    }

    usuario.usuario = nuevo;
    await this.userRepository.save(usuario);

    return { id: usuario.id, usuario: usuario.usuario };
  }

  async actualizarCorreo(
    idUsuario: number,
    updateUserCorreoDto: UpdateUserCorreoDto,
  ) {
    const usuario =
      await this.userRepository.findOne({
        where: {
          id: idUsuario,
        },
      });

    if (!usuario) {
      throw new NotFoundException(
        'El usuario no existe',
      );
    }

    usuario.correo =
      updateUserCorreoDto.correo?.trim().toLowerCase() || null;

    const usuarioActualizado =
      await this.userRepository.save(
        usuario,
      );

    return {
      id: usuarioActualizado.id,
      usuario: usuarioActualizado.usuario,
      correo: usuarioActualizado.correo,
      activo: usuarioActualizado.activo,
      idRol: usuarioActualizado.idRol,
      fechaCreacion:
        usuarioActualizado.fechaCreacion,
    };
  }

  async actualizarEstado(
    idUsuario: number,
    updateUserStatusDto: UpdateUserStatusDto,
    idAdministrador: number,
  ) {
    const usuario =
      await this.userRepository.findOne({
        where: {
          id: idUsuario,
        },
      });

    if (!usuario) {
      throw new NotFoundException(
        'El usuario no existe',
      );
    }

    /*
     * El administrador no puede
     * desactivar su propia cuenta.
     */
    if (
      idUsuario === idAdministrador &&
      updateUserStatusDto.activo === false
    ) {
      throw new BadRequestException(
        'No puede desactivar su propia cuenta',
      );
    }

    /*
     * Evitamos realizar una actualización
     * cuando el usuario ya tiene el estado
     * solicitado.
     */
    if (
      usuario.activo ===
      updateUserStatusDto.activo
    ) {
      throw new BadRequestException(
        updateUserStatusDto.activo
          ? 'El usuario ya se encuentra activo'
          : 'El usuario ya se encuentra inactivo',
      );
    }

    usuario.activo =
      updateUserStatusDto.activo;

    const usuarioActualizado =
      await this.userRepository.save(
        usuario,
      );

    return {
      id: usuarioActualizado.id,
      usuario:
        usuarioActualizado.usuario,
      correo:
        usuarioActualizado.correo,
      activo:
        usuarioActualizado.activo,
      idRol:
        usuarioActualizado.idRol,
      fechaCreacion:
        usuarioActualizado.fechaCreacion,
    };
  }

  /*
   * Elimina definitivamente un usuario.
   *
   * No se permite si creó o tiene asignado algún ticket, ni si aparece
   * en comentarios, adjuntos, bitácora o soluciones (se perdería el
   * historial); en esos casos se debe desactivar. Sus notificaciones
   * personales se borran junto con él.
   */
  async eliminar(idUsuario: number, idActor: number) {
    if (idUsuario === idActor) {
      throw new BadRequestException('No puede eliminar su propio usuario.');
    }

    const usuario = await this.userRepository.findOne({ where: { id: idUsuario } });
    if (!usuario) {
      throw new NotFoundException('El usuario no existe');
    }

    const manager = this.userRepository.manager;
    const contar = async (tabla: string, condicion: string) => {
      const fila = await manager
        .createQueryBuilder()
        .select('COUNT(*)', 'n')
        .from(tabla, 'x')
        .where(condicion, { id: idUsuario })
        .getRawOne<{ n: number | string }>();
      return Number(fila?.n ?? 0);
    };

    const tickets = await contar('tickets', 'x.idSolicitante = :id OR x.idTecnico = :id');
    if (tickets > 0) {
      throw new BadRequestException(
        `No se puede eliminar: ${usuario.usuario} tiene ${tickets} ticket${tickets === 1 ? '' : 's'} creado${tickets === 1 ? '' : 's'} o asignado${tickets === 1 ? '' : 's'}. Desactívelo para impedir su acceso.`,
      );
    }

    const historial =
      (await contar('comentarios', 'x.idUsuario = :id')) +
      (await contar('ticket_adjuntos', 'x.idUsuario = :id')) +
      (await contar('bitacora_tickets', 'x.idUsuario = :id')) +
      (await contar('soluciones', 'x.idUsuario = :id'));
    if (historial > 0) {
      throw new BadRequestException(
        `No se puede eliminar: ${usuario.usuario} aparece en el historial de tickets o soluciones (comentarios, adjuntos o bitácora). Desactívelo para impedir su acceso.`,
      );
    }

    await manager.transaction(async (tx) => {
      await tx
        .createQueryBuilder()
        .delete()
        .from('notificaciones')
        .where('idUsuario = :id', { id: idUsuario })
        .execute();
      await tx.delete(User, { id: idUsuario });
    });

    return { eliminado: true, usuario: usuario.usuario };
  }

  /*
   * Enlaza (o desenlaza) la cuenta con un usuario de Comercial 360
   * (código de MASTERAUTO.users). Un código solo puede tener una cuenta.
   */
  async cambiarCodigoMasterauto(idUsuario: number, dto: UpdateUserCodigoMasterautoDto) {
    const usuario = await this.userRepository.findOne({ where: { id: idUsuario } });
    if (!usuario) {
      throw new NotFoundException('El usuario no existe');
    }

    const codigo = dto.codigoMasterauto ?? null;

    if (codigo) {
      const otro = await this.userRepository
        .createQueryBuilder('u')
        .where('LOWER(u.codigoMasterauto) = LOWER(:codigo)', { codigo })
        .andWhere('u.id <> :id', { id: idUsuario })
        .getOne();
      if (otro) {
        throw new BadRequestException(`El código ${codigo} ya está enlazado con el usuario ${otro.usuario}.`);
      }
    }

    await this.userRepository.update(idUsuario, { codigoMasterauto: codigo });
    return { id: idUsuario, codigoMasterauto: codigo };
  }
}
