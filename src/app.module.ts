import { Module } from '@nestjs/common';

import {
  ConfigModule,
  ConfigService,
} from '@nestjs/config';

import {
  TypeOrmModule,
} from '@nestjs/typeorm';

import { UsersModule } from './users/users.module';
import { AuthModule } from './auth/auth.module';
import { RolesModule } from './roles/roles.module';
import { CategoriasModule } from './categorias/categorias.module';
import { PrioridadesModule } from './prioridades/prioridades.module';
import { EstadosModule } from './estados/estados.module';
import { TicketsModule } from './tickets/tickets.module';
import { NotificacionesModule } from './notificaciones/notificaciones.module';
import { ComentariosModule } from './comentarios/comentarios.module';
import { AnaliticaModule } from './analitica/analitica.module';
import { CorreoModule } from './correo/correo.module';
import { SolucionesModule } from './soluciones/soluciones.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),

    TypeOrmModule.forRootAsync({
      imports: [
        ConfigModule,
      ],

      inject: [
        ConfigService,
      ],

      useFactory: (
        configService:
          ConfigService,
      ) => ({
        type: 'mysql',

        host:
          configService.get<string>(
            'DB_HOST',
          ),

        port: Number(
          configService.get<string>(
            'DB_PORT',
          ),
        ),

        username:
          configService.get<string>(
            'DB_USERNAME',
          ),

        password:
          configService.get<string>(
            'DB_PASSWORD',
          ),

        database:
          configService.get<string>(
            'DB_DATABASE',
          ),

        autoLoadEntities: true,
        synchronize: false,
      }),
    }),

    CorreoModule,
    UsersModule,
    AuthModule,
    RolesModule,
    CategoriasModule,
    PrioridadesModule,
    EstadosModule,
    TicketsModule,
    NotificacionesModule,
    ComentariosModule,
    AnaliticaModule,
    SolucionesModule,
  ],
})
export class AppModule {}