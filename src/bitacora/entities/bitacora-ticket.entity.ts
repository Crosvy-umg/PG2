import { TEXTO_LARGO, TIPO_TEXTO } from '../../common/dialecto-sql';
import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';

import { Ticket } from '../../tickets/entities/ticket.entity';
import { User } from '../../users/entities/user.entity';

@Entity('bitacora_tickets')
export class BitacoraTicket {
  @PrimaryGeneratedColumn()
  idBitacora: number;

  @Column({ type: 'int' })
  idTicket: number;

  @ManyToOne(() => Ticket)
  @JoinColumn({ name: 'idTicket' })
  ticket: Ticket;

  @Column({ type: 'int', nullable: true })
  idUsuario: number | null;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'idUsuario' })
  usuario: User;

  @Column({
    type: TIPO_TEXTO,
    length: 100,
  })
  accion: string;

  @Column({
    ...TEXTO_LARGO,
    nullable: true,
  })
  detalle: string | null;

  @CreateDateColumn()
  fecha: Date;
}