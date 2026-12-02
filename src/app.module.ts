import { motorBaseDatos } from './common/dialecto-sql';

/* Con DB_TYPE=mssql se usan las variables MSSQL_*; si no, las DB_* de MySQL. */
const prefijoBd = () => (motorBaseDatos() === 'mssql' ? 'MSSQL_' : 'DB_');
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
        /*
         * DB_TYPE=mssql usa SQL Server (PORTAL_TICKETS);
         * sin DB_TYPE sigue usando MySQL.
         */
        ...(motorBaseDatos() === 'mssql'
          ? {
              type: 'mssql' as const,
              options: {
                encrypt:
                  configService.get<string>('MSSQL_ENCRYPT') === 'true',
                trustServerCertificate: true,
              },
            }
          : { type: 'mysql' as const }),

        host:
          configService.get<string>(
            `${prefijoBd()}HOST`,
          ),

        port: Number(
          configService.get<string>(
            `${prefijoBd()}PORT`,
          ),
        ),

        username:
          configService.get<string>(
            `${prefijoBd()}USERNAME`,
          ),

        password:
          configService.get<string>(
            `${prefijoBd()}PASSWORD`,
          ),

        database:
          configService.get<string>(
            `${prefijoBd()}DATABASE`,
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