import { TIPO_TEXTO } from '../../common/dialecto-sql';
import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';

import { Role } from '../../roles/entities/role.entity';
import { Area } from '../../areas/entities/area.entity';

@Entity('usuarios')
export class User {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({
    unique: true,
    length: 100,
  })
  usuario: string;

  @Column({
    type: TIPO_TEXTO,
    length: 150,
    nullable: true,
  })
  correo: string | null;

  @Column({
  select: false,
})
contrasenia: string;

  @Column({
    default: true,
  })
  activo: boolean;

  @Column({
    type: 'int',
    nullable: true,
  })
  idRol: number | null;

  @ManyToOne(() => Role, {
    nullable: true,
    eager: true,
  })
  @JoinColumn({ name: 'idRol' })
  rol: Role | null;

  /* Área a la que pertenece (soluciones visibles solo para su área). */
  @Column({
    type: 'int',
    nullable: true,
  })
  idArea: number | null;

  @ManyToOne(() => Area, { nullable: true })
  @JoinColumn({ name: 'idArea' })
  area: Area | null;

  /* Nombre para mostrar (de MASTERAUTO para usuarios de Comercial 360). */
  @Column({
    type: TIPO_TEXTO,
    length: 150,
    nullable: true,
  })
  nombre: string | null;

  /* Código del usuario en MASTERAUTO.users (acceso desde Comercial 360). */
  @Column({
    type: TIPO_TEXTO,
    length: 50,
    nullable: true,
  })
  codigoMasterauto: string | null;

  @CreateDateColumn()
  fechaCreacion: Date;
}