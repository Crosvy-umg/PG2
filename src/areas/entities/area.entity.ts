import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

/*
 * Área de servicio que atiende tickets:
 * IT, Mantenimiento, Créditos y Cobros, Mercadeo...
 */
@Entity('areas')
export class Area {
  @PrimaryGeneratedColumn()
  idArea: number;

  @Column({ type: 'varchar', length: 100, unique: true })
  nombre: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  descripcion: string | null;

  @Column({ default: true })
  activo: boolean;

  @Column({ type: 'int', default: 0 })
  orden: number;
}
