import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { Solucion } from './entities/solucion.entity';
import { SolucionesService } from './soluciones.service';
import {
  SolucionesController,
  SolucionesPublicoController,
} from './soluciones.controller';

import { Categoria } from '../categorias/entities/categoria.entity';
import { Area } from '../areas/entities/area.entity';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Solucion, Categoria, Area]),
    AuthModule,
  ],
  controllers: [SolucionesController, SolucionesPublicoController],
  providers: [SolucionesService],
  exports: [SolucionesService],
})
export class SolucionesModule {}
