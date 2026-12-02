import { TIPO_TEXTO } from '../../common/dialecto-sql';
import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

/*
 * Área de servicio que atiende tickets:
 * IT, Mantenimiento, Créditos y Cobros, Mercadeo...
 */
@Entity('areas')
export class Area {
  @PrimaryGeneratedColumn()
  idArea: number;

  @Column({ type: TIPO_TEXTO, length: 100, unique: true })
  nombre: string;

  @Column({ type: TIPO_TEXTO, length: 255, nullable: true })
  descripcion: string | null;

  @Column({ default: true })
  activo: boolean;

  @Column({ type: 'int', default: 0 })
  orden: number;
}
