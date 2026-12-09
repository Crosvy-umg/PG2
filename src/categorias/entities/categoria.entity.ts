import { TIPO_TEXTO } from '../../common/dialecto-sql';
import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';

import { Area } from '../../areas/entities/area.entity';

/*
 * Categoría de un área. Puede tener una categoría
 * padre (ej. Créditos › Apertura de código nuevo).
 * Los tickets siempre se registran en una categoría
 * final (sin subcategorías activas).
 */
@Entity('categorias')
export class Categoria {
  @PrimaryGeneratedColumn()
  idCategoria: number;

  @Column({ type: 'int' })
  idArea: number;

  @ManyToOne(() => Area, { eager: true })
  @JoinColumn({ name: 'idArea' })
  area: Area;

  @Column({ type: 'int', nullable: true })
  idCategoriaPadre: number | null;

  @ManyToOne(() => Categoria, { nullable: true })
  @JoinColumn({ name: 'idCategoriaPadre' })
  padre: Categoria | null;

  @Column({
    type: TIPO_TEXTO,
    length: 100,
  })
  nombre: string;

  @Column({
    type: TIPO_TEXTO,
    length: 255,
    nullable: true,
  })
  descripcion: string | null;

  @Column({
    default: true,
  })
  activo: boolean;

  @Column({ type: 'int', default: 0 })
  orden: number;

  /* Urgencia con la que entran los tickets (las subcategorías heredan). */
  @Column({ type: 'int', nullable: true })
  idPrioridad: number | null;

  /* Técnico al que se autoasignan los tickets (las subcategorías heredan). */
  @Column({ type: 'int', nullable: true })
  idTecnico: number | null;
}
