import { Estado } from '../estados/entities/estado.entity';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { Ticket } from './entities/ticket.entity';
import { AdjuntoTicket } from './entities/adjunto-ticket.entity';

import { TicketsController } from './tickets.controller';
import { TicketsService } from './tickets.service';
import { AdjuntosTicketService } from './adjuntos-ticket.service';
import { TicketsNotificadorService } from './tickets-notificador.service';
import { TicketsCierreAutomaticoService } from './tickets-cierre-automatico.service';
import { PublicoController } from './publico.controller';

import { Prioridad } from '../prioridades/entities/prioridad.entity';
import { Categoria } from '../categorias/entities/categoria.entity';
import { User } from '../users/entities/user.entity';

import { AuthModule } from '../auth/auth.module';
import { CategoriasModule } from '../categorias/categorias.module';
import { BitacoraModule } from '../bitacora/bitacora.module';
import { NotificacionesModule } from '../notificaciones/notificaciones.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Ticket,
      AdjuntoTicket,
      Prioridad,
      Estado,
      Categoria,
      User,
    ]),

    AuthModule,

    CategoriasModule,

    BitacoraModule,

    NotificacionesModule,
  ],

  controllers: [
    TicketsController,
    PublicoController,
  ],

  providers: [
    TicketsService,
    AdjuntosTicketService,
    TicketsNotificadorService,
    TicketsCierreAutomaticoService,
  ],

  exports: [
    TicketsService,
    AdjuntosTicketService,
  ],
})
export class TicketsModule {}