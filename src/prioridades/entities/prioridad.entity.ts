import { TIPO_TEXTO } from '../../common/dialecto-sql';
import {
  Column,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('prioridades')
export class Prioridad {
  @PrimaryGeneratedColumn()
  idPrioridad: number;

  @Column({
    type: TIPO_TEXTO,
    length: 50,
    unique: true,
  })
  nombre: string;

  @Column({
    type: 'int',
    unique: true,
  })
  nivel: number;

  @Column({
    default: true,
  })
  activo: boolean;
}