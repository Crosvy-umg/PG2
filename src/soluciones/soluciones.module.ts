import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { Solucion } from './entities/solucion.entity';
import { CarpetaSolucion } from './entities/carpeta-solucion.entity';
import { SolucionesService } from './soluciones.service';
import {
  SolucionesController,
  SolucionesPublicoController,
} from './soluciones.controller';

import { Categoria } from '../categorias/entities/categoria.entity';
import { Area } from '../areas/entities/area.entity';
import { AuthModule } from '../auth/auth.module';
import { User } from '../users/entities/user.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Solucion, CarpetaSolucion, Categoria, Area, User]),
    AuthModule,
  ],
  controllers: [SolucionesController, SolucionesPublicoController],
  providers: [SolucionesService],
  exports: [SolucionesService],
})
export class SolucionesModule {}
