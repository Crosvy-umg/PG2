import { TIPO_TEXTO } from '../../common/dialecto-sql';
import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';

import { Ticket } from './ticket.entity';
import { User } from '../../users/entities/user.entity';

@Entity('ticket_adjuntos')
export class AdjuntoTicket {
  @PrimaryGeneratedColumn()
  idAdjunto: number;

  @Column({
    type: 'int',
  })
  idTicket: number;

  @ManyToOne(() => Ticket, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'idTicket' })
  ticket: Ticket;

  @Column({
    type: TIPO_TEXTO,
    length: 255,
  })
  nombreOriginal: string;

  @Column({
    type: TIPO_TEXTO,
    length: 255,
  })
  nombreArchivo: string;

  @Column({
    type: TIPO_TEXTO,
    length: 150,
  })
  tipoMime: string;

  @Column({
    type: 'int',
  })
  tamano: number;

  @Column({
    type: TIPO_TEXTO,
    length: 500,
  })
  ruta: string;

  @Column({
    type: 'int',
    nullable: true,
  })
  idUsuario: number | null;

  @ManyToOne(() => User, {
    eager: true,
    nullable: true,
  })
  @JoinColumn({ name: 'idUsuario' })
  usuario: User | null;

  @CreateDateColumn()
  fechaCreacion: Date;
}