import { TEXTO_LARGO, TEXTO_MUY_LARGO, TIPO_TEXTO } from '../../common/dialecto-sql';
import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

import { Area } from '../../areas/entities/area.entity';
import { Categoria } from '../../categorias/entities/categoria.entity';
import { User } from '../../users/entities/user.entity';
import { CarpetaSolucion } from './carpeta-solucion.entity';

/*
 * Documento de solución (PDF, Word...) para que los
 * usuarios resuelvan problemas frecuentes por su cuenta.
 */
@Entity('soluciones')
export class Solucion {
  @PrimaryGeneratedColumn()
  idSolucion: number;

  @Column({ type: TIPO_TEXTO, length: 150 })
  titulo: string;

  @Column({ ...TEXTO_LARGO, nullable: true })
  descripcion: string | null;

  /* 'Archivo' (subido) o 'Editor' (creado en el sitio). */
  @Column({ type: TIPO_TEXTO, length: 20, default: 'Archivo' })
  origen: string;

  /* Contenido editable de los documentos creados en el sitio. */
  @Column({ ...TEXTO_MUY_LARGO, nullable: true, select: false })
  contenidoHtml: string | null;

  @Column({ type: 'int' })
  idArea: number;

  @ManyToOne(() => Area, { eager: true })
  @JoinColumn({ name: 'idArea' })
  area: Area;

  /*
   * Opcional: si es null aplica a toda el área.
   * Si es una categoría con subcategorías, aplica a todas ellas.
   */
  @Column({ type: 'int', nullable: true })
  idCategoria: number | null;

  @ManyToOne(() => Categoria, { nullable: true })
  @JoinColumn({ name: 'idCategoria' })
  categoria: Categoria | null;

  /* Carpeta donde se guarda (null = sin carpeta). */
  @Column({ type: 'int', nullable: true })
  idCarpeta: number | null;

  @ManyToOne(() => CarpetaSolucion, { nullable: true })
  @JoinColumn({ name: 'idCarpeta' })
  carpeta: CarpetaSolucion | null;

  @Column({ type: TIPO_TEXTO, length: 255 })
  nombreOriginal: string;

  @Column({ type: TIPO_TEXTO, length: 255, select: false })
  nombreArchivo: string;

  @Column({ type: TIPO_TEXTO, length: 150 })
  tipoMime: string;

  @Column({ type: 'int' })
  tamano: number;

  @Column({ type: TIPO_TEXTO, length: 500, select: false })
  ruta: string;

  /* Visible en el portal público sin iniciar sesión. */
  @Column({ default: true })
  publica: boolean;

  @Column({ default: true })
  activo: boolean;

  @Column({ type: 'int', default: 0 })
  descargas: number;

  @Column({ type: 'int', nullable: true })
  idUsuario: number | null;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'idUsuario' })
  usuario: User | null;

  @CreateDateColumn()
  fechaCreacion: Date;

  @UpdateDateColumn()
  fechaActualizacion: Date;
}
