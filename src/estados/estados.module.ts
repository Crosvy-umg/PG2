import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { Estado } from './entities/estado.entity';
import { Ticket } from '../tickets/entities/ticket.entity';
import { EstadosController } from './estados.controller';
import { EstadosService } from './estados.service';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Estado, Ticket]),
    AuthModule,
  ],
  controllers: [EstadosController],
  providers: [EstadosService],
  exports: [
    EstadosService,
    TypeOrmModule,
  ],
})
export class EstadosModule {}