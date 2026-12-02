import { TIPO_TEXTO } from '../../common/dialecto-sql';
import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('roles')
export class Role {
  @PrimaryGeneratedColumn()
  idRol: number;

  @Column({
    type: TIPO_TEXTO,
    length: 50,
    unique: true,
  })
  nombre: string;
}