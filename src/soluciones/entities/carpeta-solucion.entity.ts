import { TIPO_TEXTO } from '../../common/dialecto-sql';
import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/* Carpeta para ordenar las soluciones (un nivel). */
@Entity('carpetas_soluciones')
export class CarpetaSolucion {
  @PrimaryGeneratedColumn()
  idCarpeta: number;

  @Column({ type: TIPO_TEXTO, length: 100 })
  nombre: string;

  @Column({ type: TIPO_TEXTO, length: 500, nullable: true })
  descripcion: string | null;

  @Column({ type: TIPO_TEXTO, length: 7, nullable: true })
  color: string | null;

  @Column({ type: 'int', nullable: true })
  idUsuario: number | null;

  @CreateDateColumn()
  fechaCreacion: Date;

  @UpdateDateColumn()
  fechaActualizacion: Date;
}
