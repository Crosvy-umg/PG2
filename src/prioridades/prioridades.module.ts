import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { Prioridad } from './entities/prioridad.entity';
import { Ticket } from '../tickets/entities/ticket.entity';
import { PrioridadesController } from './prioridades.controller';
import { PrioridadesService } from './prioridades.service';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Prioridad, Ticket]),
    AuthModule,
  ],
  controllers: [PrioridadesController],
  providers: [PrioridadesService],
  exports: [
    PrioridadesService,
    TypeOrmModule,
  ],
})
export class PrioridadesModule {}