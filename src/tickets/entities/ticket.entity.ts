import { TEXTO_LARGO, TIPO_TEXTO } from '../../common/dialecto-sql';
import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

import { User } from '../../users/entities/user.entity';
import { Categoria } from '../../categorias/entities/categoria.entity';
import { Prioridad } from '../../prioridades/entities/prioridad.entity';
import { Estado } from '../../estados/entities/estado.entity';
import { AdjuntoTicket } from './adjunto-ticket.entity';
import { Area } from '../../areas/entities/area.entity';

@Entity('tickets')
export class Ticket {
  @PrimaryGeneratedColumn()
  idTicket: number;

  @Column({
    type: TIPO_TEXTO,
    length: 20,
    unique: true,
  })
  codigo: string;

  @Column({
    type: TIPO_TEXTO,
    length: 150,
  })
  titulo: string;

  @Column({
    ...TEXTO_LARGO,
  })
  descripcion: string;

  @Column({
    type: TIPO_TEXTO,
    length: 50,
  })
  impacto: string;

  @Column({
    type: TIPO_TEXTO,
    length: 50,
  })
  urgencia: string;

  @CreateDateColumn()
  fechaCreacion: Date;

  @UpdateDateColumn()
  fechaActualizacion: Date;

  @Column({
    type: 'datetime',
    nullable: true,
  })
  fechaCierre: Date | null;

  @Column({
    ...TEXTO_LARGO,
    nullable: true,
  })
  resolucion: string | null;

  @Column({
    type: 'datetime',
    nullable: true,
  })
  fechaResolucion: Date | null;

  @Column({
    type: 'int',
    nullable: true,
  })
  idSolicitante: number | null;

  @ManyToOne(() => User, {
    eager: true,
    nullable: true,
  })
  @JoinColumn({ name: 'idSolicitante' })
  solicitante: User | null;

  /*
   * Correo del solicitante externo cuando el
   * ticket se crea desde el portal público.
   */
  @Column({
    type: TIPO_TEXTO,
    length: 150,
    nullable: true,
  })
  correoSolicitante: string | null;

  /*
   * 'Plataforma' o 'Portal público'.
   */
  @Column({
    type: TIPO_TEXTO,
    length: 20,
    default: 'Plataforma',
  })
  origen: string;

  /*
   * Token para que el solicitante externo
   * consulte y confirme su ticket sin cuenta.
   */
  @Column({
    type: TIPO_TEXTO,
    length: 64,
    nullable: true,
    unique: true,
    select: false,
  })
  tokenPublico: string | null;

  @Column({
    type: 'int',
    nullable: true,
  })
  idTecnico: number | null;

  @ManyToOne(() => User, {
    nullable: true,
    eager: true,
  })
  @JoinColumn({ name: 'idTecnico' })
  tecnico: User | null;

  @Column({
    type: 'int',
  })
  idCategoria: number;

  @ManyToOne(() => Categoria, {
    eager: true,
  })
  @JoinColumn({ name: 'idCategoria' })
  categoria: Categoria;

  /*
   * Área de servicio (IT, Mantenimiento, ...).
   * Se toma de la categoría seleccionada.
   */
  @Column({
    type: 'int',
  })
  idArea: number;

  @ManyToOne(() => Area, {
    eager: true,
  })
  @JoinColumn({ name: 'idArea' })
  area: Area;

  @Column({
    type: 'int',
    nullable: true,
  })
  idPrioridad: number | null;

  @ManyToOne(() => Prioridad, {
    nullable: true,
    eager: true,
  })
  @JoinColumn({ name: 'idPrioridad' })
  prioridad: Prioridad | null;

  @Column({
    type: 'int',
  })
  idEstado: number;

  @ManyToOne(() => Estado, {
    eager: true,
  })
  @JoinColumn({ name: 'idEstado' })
  estado: Estado;

  /* Minutos hábiles que el ticket pasó en estados de espera. */
  @Column({ type: 'int', default: 0 })
  minutosPausa: number;

  /* Inicio de la espera actual (null si no está en espera). */
  @Column({ type: 'datetime', nullable: true })
  inicioPausa: Date | null;

  /* Cuándo pasó a Urgente por exceder el tiempo hábil. */
  @Column({ type: 'datetime', nullable: true })
  fechaEscalado: Date | null;

  @OneToMany(
    () => AdjuntoTicket,
    (adjunto) => adjunto.ticket,
  )
  adjuntos: AdjuntoTicket[];
}