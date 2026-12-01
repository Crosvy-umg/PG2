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
        correo: true,
        activo: true,
        idRol: true,
        idArea: true,
        fechaCreacion: true,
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
        activo: true,
        idRol: true,
      },
      order: {
        usuario: 'ASC',
      },
    });
  }

  async findByUsername(usuario: string) {
    return this.userRepository.findOne({
      where: {
        usuario,
      },
      select: {
        id: true,
        usuario: true,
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
}