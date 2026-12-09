import { TIPO_TEXTO } from '../../common/dialecto-sql';
import {
  Column,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('estados')
export class Estado {
  @PrimaryGeneratedColumn()
  idEstado: number;

  @Column({
    type: TIPO_TEXTO,
    length: 50,
    unique: true,
  })
  nombre: string;

  /* Estado de espera: el tiempo hábil de atención no corre. */
  @Column({ default: false })
  pausaSla: boolean;

  /* Estados base que usa la lógica: no se renombran ni eliminan. */
  @Column({ default: false })
  sistema: boolean;

  @Column({ default: true })
  activo: boolean;

  @Column({ type: 'int', default: 0 })
  orden: number;

  @Column({ type: TIPO_TEXTO, length: 20, nullable: true })
  color: string | null;
}