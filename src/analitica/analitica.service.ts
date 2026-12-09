import { minutosEntre } from '../common/dialecto-sql';
import {
  BadRequestException,
  Injectable,
} from '@nestjs/common';

import {
  InjectRepository,
} from '@nestjs/typeorm';

import {
  Repository,
  SelectQueryBuilder,
} from 'typeorm';

import {
  Ticket,
} from '../tickets/entities/ticket.entity';

import { Estado } from '../estados/entities/estado.entity';

import {
  MINUTOS_HABILES_MAXIMOS,
  minutosHabiles,
} from '../common/horario-habil';


/* Excluye tickets de áreas desactivadas. */
const AREAS_ACTIVAS =
  'ticket.idArea IN (SELECT ar.idArea FROM areas ar WHERE ar.activo = 1)';

@Injectable()
export class AnaliticaService {
  constructor(
    @InjectRepository(Ticket)
    private readonly ticketRepository:
      Repository<Ticket>,

    @InjectRepository(Estado)
    private readonly estadoRepository:
      Repository<Estado>,
  ) {}

  /*
   * Minutos hábiles de atención: desde la creación hasta la resolución
   * (o ahora), sin contar el tiempo en estados de espera.
   */
  private minutosAtencion(t: Pick<Ticket, 'fechaCreacion' | 'fechaResolucion' | 'minutosPausa' | 'inicioPausa'>) {
    const fin = t.fechaResolucion ? new Date(t.fechaResolucion) : new Date();
    const total = minutosHabiles(new Date(t.fechaCreacion), fin);
    const pausaActual = t.inicioPausa && !t.fechaResolucion ? minutosHabiles(new Date(t.inicioPausa), fin) : 0;
    return Math.max(0, total - (t.minutosPausa ?? 0) - pausaActual);
  }

  /*
   * Situación actual, sin importar el período:
   * tickets sin resolver, sin responsable y con más de 3 horas hábiles.
   */
  async obtenerAlertas() {
    const estados = await this.estadoRepository.find();
    const pausa = new Set(estados.filter((e) => e.pausaSla).map((e) => e.idEstado));

    const abiertos = await this.ticketRepository
      .createQueryBuilder('ticket')
      .select([
        'ticket.idTicket',
        'ticket.idEstado',
        'ticket.idTecnico',
        'ticket.fechaCreacion',
        'ticket.fechaResolucion',
        'ticket.minutosPausa',
        'ticket.inicioPausa',
      ])
      .where('ticket.idEstado NOT IN (5, 6)')
      .andWhere(AREAS_ACTIVAS)
      .getMany();

    let enEspera = 0;
    let vencidos = 0;
    let sinAsignar = 0;

    for (const t of abiertos) {
      if (t.idTecnico == null) sinAsignar++;
      if (pausa.has(t.idEstado)) {
        enEspera++;
        continue;
      }
      if (this.minutosAtencion(t) >= MINUTOS_HABILES_MAXIMOS) vencidos++;
    }

    return {
      sinResolver: abiertos.length,
      enEspera,
      sinAsignar,
      vencidos,
      limiteHoras: MINUTOS_HABILES_MAXIMOS / 60,
    };
  }

  private esFechaValida(
    fecha: string,
  ) {
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(
        fecha,
      )
    ) {
      return false;
    }

    const [
      anio,
      mes,
      dia,
    ] = fecha
      .split('-')
      .map(Number);

    const fechaValidacion =
      new Date(
        Date.UTC(
          anio,
          mes - 1,
          dia,
        ),
      );

    return (
      fechaValidacion.getUTCFullYear() ===
        anio &&
      fechaValidacion.getUTCMonth() ===
        mes - 1 &&
      fechaValidacion.getUTCDate() ===
        dia
    );
  }

  private sumarUnDia(
    fecha: string,
  ) {
    const [
      anio,
      mes,
      dia,
    ] = fecha
      .split('-')
      .map(Number);

    const fechaSiguiente =
      new Date(
        Date.UTC(
          anio,
          mes - 1,
          dia,
        ),
      );

    fechaSiguiente.setUTCDate(
      fechaSiguiente.getUTCDate() + 1,
    );

    return fechaSiguiente
      .toISOString()
      .slice(0, 10);
  }

  private validarRangoFechas(
    desde?: string,
    hasta?: string,
  ) {
    if (
      desde &&
      !this.esFechaValida(desde)
    ) {
      throw new BadRequestException(
        'La fecha desde debe tener el formato YYYY-MM-DD.',
      );
    }

    if (
      hasta &&
      !this.esFechaValida(hasta)
    ) {
      throw new BadRequestException(
        'La fecha hasta debe tener el formato YYYY-MM-DD.',
      );
    }

    if (
      desde &&
      hasta &&
      desde > hasta
    ) {
      throw new BadRequestException(
        'La fecha desde no puede ser mayor que la fecha hasta.',
      );
    }
  }

  private aplicarFiltroFechas(
    queryBuilder:
      SelectQueryBuilder<Ticket>,
    desde?: string,
    hasta?: string,
  ) {
    this.validarRangoFechas(
      desde,
      hasta,
    );

    /* No se toman en cuenta las áreas desactivadas (p. ej. Mercadeo). */
    queryBuilder.andWhere(AREAS_ACTIVAS);

    if (desde) {
      queryBuilder.andWhere(
        'ticket.fechaCreacion >= :desde',
        {
          desde:
            `${desde} 00:00:00`,
        },
      );
    }

    if (hasta) {
      const diaSiguiente =
        this.sumarUnDia(
          hasta,
        );

      queryBuilder.andWhere(
        'ticket.fechaCreacion < :hasta',
        {
          hasta:
            `${diaSiguiente} 00:00:00`,
        },
      );
    }

    return queryBuilder;
  }

  async obtenerResumenGeneral(
    desde?: string,
    hasta?: string,
  ) {
    const query =
      this.ticketRepository
        .createQueryBuilder('ticket');

    this.aplicarFiltroFechas(
      query,
      desde,
      hasta,
    );

    const resultado =
      await query
        .select(
          'COUNT(ticket.idTicket)',
          'total',
        )
        .addSelect(
          `SUM(
            CASE
              WHEN ticket.idEstado = 1
              THEN 1
              ELSE 0
            END
          )`,
          'nuevos',
        )
        .addSelect(
          `SUM(
            CASE
              WHEN ticket.idEstado = 2
              THEN 1
              ELSE 0
            END
          )`,
          'enRevision',
        )
        .addSelect(
          `SUM(
            CASE
              WHEN ticket.idEstado = 3
              THEN 1
              ELSE 0
            END
          )`,
          'enAtencion',
        )
        .addSelect(
          `SUM(
            CASE
              WHEN ticket.idEstado = 4
              THEN 1
              ELSE 0
            END
          )`,
          'pendientes',
        )
        .addSelect(
          `SUM(
            CASE
              WHEN ticket.idEstado = 5
              THEN 1
              ELSE 0
            END
          )`,
          'resueltos',
        )
        .addSelect(
          `SUM(
            CASE
              WHEN ticket.idEstado = 6
              THEN 1
              ELSE 0
            END
          )`,
          'cerrados',
        )
        .addSelect(
          `SUM(
            CASE
              WHEN ticket.idTecnico IS NULL
              THEN 1
              ELSE 0
            END
          )`,
          'sinAsignar',
        )
        .getRawOne();

    return {
      total:
        Number(resultado?.total) || 0,

      nuevos:
        Number(resultado?.nuevos) || 0,

      enRevision:
        Number(resultado?.enRevision) || 0,

      enAtencion:
        Number(resultado?.enAtencion) || 0,

      pendientes:
        Number(resultado?.pendientes) || 0,

      resueltos:
        Number(resultado?.resueltos) || 0,

      cerrados:
        Number(resultado?.cerrados) || 0,

      sinAsignar:
        Number(resultado?.sinAsignar) || 0,
    };
  }

  async obtenerTicketsPorCategoria(
    desde?: string,
    hasta?: string,
  ) {
    const query =
      this.ticketRepository
        .createQueryBuilder('ticket')
        .leftJoin(
          'ticket.categoria',
          'categoria',
        )
        .leftJoin('categoria.padre', 'padre')
        .leftJoin('ticket.area', 'area');

    this.aplicarFiltroFechas(
      query,
      desde,
      hasta,
    );

    const resultados =
      await query
        .select(
          'ticket.idCategoria',
          'idCategoria',
        )
        .addSelect(
          'categoria.nombre',
          'categoria',
        )
        .addSelect('padre.nombre', 'categoriaPadre')
        .addSelect('area.nombre', 'area')
        .addSelect(
          'COUNT(ticket.idTicket)',
          'total',
        )
        .groupBy(
          'ticket.idCategoria',
        )
        .addGroupBy(
          'categoria.nombre',
        )
        .addGroupBy('padre.nombre')
        .addGroupBy('area.nombre')
        .orderBy(
          'total',
          'DESC',
        )
        .addOrderBy('ticket.idCategoria', 'ASC')
        .getRawMany();

    const totalTickets =
      resultados.reduce(
        (
          acumulado,
          registro,
        ) =>
          acumulado +
          Number(registro.total),
        0,
      );

    return resultados.map(
      (registro) => {
        const total =
          Number(registro.total) || 0;

        const porcentaje =
          totalTickets > 0
            ? Number(
                (
                  (total /
                    totalTickets) *
                  100
                ).toFixed(2),
              )
            : 0;

        return {
          idCategoria:
            Number(
              registro.idCategoria,
            ),

          categoria:
            registro.categoria,

          categoriaPadre: registro.categoriaPadre ?? null,

          area: registro.area ?? null,

          total,

          porcentaje,
        };
      },
    );
  }

  /*
   * Desempeño por área: volumen, abiertos, resueltos,
   * sin asignar y tiempo promedio de resolución.
   */
  async obtenerTicketsPorArea(
    desde?: string,
    hasta?: string,
  ) {
    const query = this.ticketRepository
      .createQueryBuilder('ticket')
      .leftJoin('ticket.area', 'area');

    this.aplicarFiltroFechas(query, desde, hasta);

    const filas = await query
      .select('ticket.idArea', 'idArea')
      .addSelect('area.nombre', 'area')
      .addSelect('COUNT(ticket.idTicket)', 'total')
      .addSelect('SUM(CASE WHEN ticket.idEstado IN (1,2,3,4) THEN 1 ELSE 0 END)', 'abiertos')
      .addSelect('SUM(CASE WHEN ticket.idEstado = 5 THEN 1 ELSE 0 END)', 'resueltos')
      .addSelect('SUM(CASE WHEN ticket.idEstado = 6 THEN 1 ELSE 0 END)', 'cerrados')
      .addSelect(
        'SUM(CASE WHEN ticket.idEstado IN (1,2,3,4) AND ticket.idTecnico IS NULL THEN 1 ELSE 0 END)',
        'sinAsignar',
      )
      .addSelect(
        `AVG(CASE WHEN ticket.fechaResolucion IS NOT NULL THEN ${minutosEntre('ticket.fechaCreacion', 'ticket.fechaResolucion')} ELSE NULL END)`,
        'promedioResolucionMinutos',
      )
      .groupBy('ticket.idArea')
      .addGroupBy('area.nombre')
      .orderBy('total', 'DESC')
      .addOrderBy('ticket.idArea', 'ASC')
      .getRawMany();

    const totalGeneral = filas.reduce((a, f) => a + Number(f.total || 0), 0);

    return filas.map((f) => {
      const total = Number(f.total) || 0;
      return {
        idArea: Number(f.idArea) || null,
        area: f.area ?? 'Sin área',
        total,
        abiertos: Number(f.abiertos) || 0,
        resueltos: Number(f.resueltos) || 0,
        cerrados: Number(f.cerrados) || 0,
        sinAsignar: Number(f.sinAsignar) || 0,
        promedioResolucionMinutos: f.promedioResolucionMinutos === null
          ? 0
          : Math.round(Number(f.promedioResolucionMinutos)),
        porcentaje: totalGeneral > 0 ? Number(((total / totalGeneral) * 100).toFixed(2)) : 0,
      };
    });
  }

  async obtenerTicketsPorPrioridad(
    desde?: string,
    hasta?: string,
  ) {
    const query =
      this.ticketRepository
        .createQueryBuilder('ticket')
        .leftJoin(
          'ticket.prioridad',
          'prioridad',
        );

    this.aplicarFiltroFechas(
      query,
      desde,
      hasta,
    );

    const resultados =
      await query
        .select(
          'ticket.idPrioridad',
          'idPrioridad',
        )
        .addSelect(
          'prioridad.nombre',
          'prioridad',
        )
        .addSelect(
          'prioridad.nivel',
          'nivel',
        )
        .addSelect(
          'COUNT(ticket.idTicket)',
          'total',
        )
        .andWhere(
          'ticket.idPrioridad IS NOT NULL',
        )
        .groupBy(
          'ticket.idPrioridad',
        )
        .addGroupBy(
          'prioridad.nombre',
        )
        .addGroupBy(
          'prioridad.nivel',
        )
        .orderBy(
          'prioridad.nivel',
          'ASC',
        )
        .getRawMany();

    const totalTicketsConPrioridad =
      resultados.reduce(
        (
          acumulado,
          registro,
        ) =>
          acumulado +
          Number(registro.total),
        0,
      );

    return resultados.map(
      (registro) => {
        const total =
          Number(registro.total) || 0;

        const porcentaje =
          totalTicketsConPrioridad > 0
            ? Number(
                (
                  (total /
                    totalTicketsConPrioridad) *
                  100
                ).toFixed(2),
              )
            : 0;

        return {
          idPrioridad:
            Number(
              registro.idPrioridad,
            ),

          prioridad:
            registro.prioridad,

          nivel:
            Number(
              registro.nivel,
            ),

          total,

          porcentaje,
        };
      },
    );
  }

  async obtenerTicketsPorTecnico(
    desde?: string,
    hasta?: string,
  ) {
    const query =
      this.ticketRepository
        .createQueryBuilder('ticket')
        .leftJoin(
          'ticket.tecnico',
          'tecnico',
        );

    this.aplicarFiltroFechas(
      query,
      desde,
      hasta,
    );

    const resultados =
      await query
        .select(
          'ticket.idTecnico',
          'idTecnico',
        )
        .addSelect(
          'tecnico.usuario',
          'tecnico',
        )
        .addSelect(
          'COUNT(ticket.idTicket)',
          'totalAsignados',
        )
        .addSelect(
          `SUM(
            CASE
              WHEN ticket.idEstado = 1
              THEN 1
              ELSE 0
            END
          )`,
          'nuevos',
        )
        .addSelect(
          `SUM(
            CASE
              WHEN ticket.idEstado = 2
              THEN 1
              ELSE 0
            END
          )`,
          'enRevision',
        )
        .addSelect(
          `SUM(
            CASE
              WHEN ticket.idEstado = 3
              THEN 1
              ELSE 0
            END
          )`,
          'enAtencion',
        )
        .addSelect(
          `SUM(
            CASE
              WHEN ticket.idEstado = 4
              THEN 1
              ELSE 0
            END
          )`,
          'pendientes',
        )
        .addSelect(
          `SUM(
            CASE
              WHEN ticket.idEstado = 5
              THEN 1
              ELSE 0
            END
          )`,
          'resueltos',
        )
        .addSelect(
          `SUM(
            CASE
              WHEN ticket.idEstado = 6
              THEN 1
              ELSE 0
            END
          )`,
          'cerrados',
        )
        .andWhere(
          'ticket.idTecnico IS NOT NULL',
        )
        .groupBy(
          'ticket.idTecnico',
        )
        .addGroupBy(
          'tecnico.usuario',
        )
        .orderBy(
          'totalAsignados',
          'DESC',
        )
        .addOrderBy('ticket.idTecnico', 'ASC')
        .getRawMany();

    return resultados.map(
      (registro) => ({
        idTecnico:
          Number(
            registro.idTecnico,
          ),

        tecnico:
          registro.tecnico,

        totalAsignados:
          Number(
            registro.totalAsignados,
          ) || 0,

        nuevos:
          Number(
            registro.nuevos,
          ) || 0,

        enRevision:
          Number(
            registro.enRevision,
          ) || 0,

        enAtencion:
          Number(
            registro.enAtencion,
          ) || 0,

        pendientes:
          Number(
            registro.pendientes,
          ) || 0,

        resueltos:
          Number(
            registro.resueltos,
          ) || 0,

        cerrados:
          Number(
            registro.cerrados,
          ) || 0,
      }),
    );
  }

  async obtenerHistoricoMensual(
    desde?: string,
    hasta?: string,
  ) {
    const query =
      this.ticketRepository
        .createQueryBuilder('ticket');

    this.aplicarFiltroFechas(
      query,
      desde,
      hasta,
    );

    const resultados =
      await query
        .select(
          'YEAR(ticket.fechaCreacion)',
          'anio',
        )
        .addSelect(
          'MONTH(ticket.fechaCreacion)',
          'mes',
        )
        .addSelect(
          'COUNT(ticket.idTicket)',
          'total',
        )
        .addSelect(
          `SUM(
            CASE
              WHEN ticket.idEstado = 1
              THEN 1
              ELSE 0
            END
          )`,
          'nuevos',
        )
        .addSelect(
          `SUM(
            CASE
              WHEN ticket.idEstado = 2
              THEN 1
              ELSE 0
            END
          )`,
          'enRevision',
        )
        .addSelect(
          `SUM(
            CASE
              WHEN ticket.idEstado = 3
              THEN 1
              ELSE 0
            END
          )`,
          'enAtencion',
        )
        .addSelect(
          `SUM(
            CASE
              WHEN ticket.idEstado = 4
              THEN 1
              ELSE 0
            END
          )`,
          'pendientes',
        )
        .addSelect(
          `SUM(
            CASE
              WHEN ticket.idEstado = 5
              THEN 1
              ELSE 0
            END
          )`,
          'resueltos',
        )
        .addSelect(
          `SUM(
            CASE
              WHEN ticket.idEstado = 6
              THEN 1
              ELSE 0
            END
          )`,
          'cerrados',
        )
        .groupBy(
          'YEAR(ticket.fechaCreacion)',
        )
        .addGroupBy(
          'MONTH(ticket.fechaCreacion)',
        )
        .orderBy(
          'YEAR(ticket.fechaCreacion)',
          'ASC',
        )
        .addOrderBy(
          'MONTH(ticket.fechaCreacion)',
          'ASC',
        )
        .getRawMany();

    const nombresMeses = [
      '',
      'Enero',
      'Febrero',
      'Marzo',
      'Abril',
      'Mayo',
      'Junio',
      'Julio',
      'Agosto',
      'Septiembre',
      'Octubre',
      'Noviembre',
      'Diciembre',
    ];

    return resultados.map(
      (registro) => {
        const anio =
          Number(registro.anio);

        const mes =
          Number(registro.mes);

        return {
          anio,

          mes,

          nombreMes:
            nombresMeses[mes],

          periodo:
            `${nombresMeses[mes]} ${anio}`,

          total:
            Number(
              registro.total,
            ) || 0,

          nuevos:
            Number(
              registro.nuevos,
            ) || 0,

          enRevision:
            Number(
              registro.enRevision,
            ) || 0,

          enAtencion:
            Number(
              registro.enAtencion,
            ) || 0,

          pendientes:
            Number(
              registro.pendientes,
            ) || 0,

          resueltos:
            Number(
              registro.resueltos,
            ) || 0,

          cerrados:
            Number(
              registro.cerrados,
            ) || 0,
        };
      },
    );
  }

  async obtenerMetricasTiempo(
    desde?: string,
    hasta?: string,
  ) {
    const query =
      this.ticketRepository
        .createQueryBuilder('ticket');

    this.aplicarFiltroFechas(
      query,
      desde,
      hasta,
    );

    const resultado =
      await query
        .select(
          'COUNT(ticket.idTicket)',
          'totalTickets',
        )
        .addSelect(
          `SUM(
            CASE
              WHEN ticket.fechaResolucion IS NOT NULL
              THEN 1
              ELSE 0
            END
          )`,
          'ticketsConResolucion',
        )
        .addSelect(
          `SUM(
            CASE
              WHEN ticket.fechaCierre IS NOT NULL
              THEN 1
              ELSE 0
            END
          )`,
          'ticketsCerrados',
        )
        .addSelect(
          `AVG(
            CASE
              WHEN ticket.fechaResolucion IS NOT NULL
              THEN ${minutosEntre('ticket.fechaCreacion', 'ticket.fechaResolucion')}
              ELSE NULL
            END
          )`,
          'promedioResolucionMinutos',
        )
        .addSelect(
          `AVG(
            CASE
              WHEN ticket.fechaCierre IS NOT NULL
              THEN ${minutosEntre('ticket.fechaCreacion', 'ticket.fechaCierre')}
              ELSE NULL
            END
          )`,
          'promedioCierreMinutos',
        )
        .addSelect(
          `MIN(
            CASE
              WHEN ticket.fechaResolucion IS NOT NULL
              THEN ${minutosEntre('ticket.fechaCreacion', 'ticket.fechaResolucion')}
              ELSE NULL
            END
          )`,
          'menorTiempoResolucion',
        )
        .addSelect(
          `MAX(
            CASE
              WHEN ticket.fechaResolucion IS NOT NULL
              THEN ${minutosEntre('ticket.fechaCreacion', 'ticket.fechaResolucion')}
              ELSE NULL
            END
          )`,
          'mayorTiempoResolucion',
        )
        .getRawOne();

    const queryMasRapido =
      this.ticketRepository
        .createQueryBuilder('ticket')
        .select(
          'ticket.idTicket',
          'idTicket',
        )
        .addSelect(
          'ticket.codigo',
          'codigo',
        )
        .addSelect(
          'ticket.titulo',
          'titulo',
        )
        .addSelect(
          `${minutosEntre('ticket.fechaCreacion', 'ticket.fechaResolucion')}`,
          'tiempoResolucionMinutos',
        )
        .andWhere(
          'ticket.fechaResolucion IS NOT NULL',
        );

    this.aplicarFiltroFechas(
      queryMasRapido,
      desde,
      hasta,
    );

    const ticketMasRapido =
      await queryMasRapido
        .orderBy(
          'tiempoResolucionMinutos',
          'ASC',
        )
        .addOrderBy(
          'ticket.idTicket',
          'ASC',
        )
        .getRawOne();

    const queryMasLento =
      this.ticketRepository
        .createQueryBuilder('ticket')
        .select(
          'ticket.idTicket',
          'idTicket',
        )
        .addSelect(
          'ticket.codigo',
          'codigo',
        )
        .addSelect(
          'ticket.titulo',
          'titulo',
        )
        .addSelect(
          `${minutosEntre('ticket.fechaCreacion', 'ticket.fechaResolucion')}`,
          'tiempoResolucionMinutos',
        )
        .andWhere(
          'ticket.fechaResolucion IS NOT NULL',
        );

    this.aplicarFiltroFechas(
      queryMasLento,
      desde,
      hasta,
    );

    const ticketMasLento =
      await queryMasLento
        .orderBy(
          'tiempoResolucionMinutos',
          'DESC',
        )
        .addOrderBy(
          'ticket.idTicket',
          'ASC',
        )
        .getRawOne();

    const queryHabiles = this.ticketRepository
      .createQueryBuilder('ticket')
      .select([
        'ticket.idTicket',
        'ticket.fechaCreacion',
        'ticket.fechaResolucion',
        'ticket.minutosPausa',
        'ticket.inicioPausa',
      ])
      .andWhere('ticket.fechaResolucion IS NOT NULL');

    this.aplicarFiltroFechas(queryHabiles, desde, hasta);

    const resueltosPeriodo = await queryHabiles.getMany();

    const promedioResolucionHabilMinutos = resueltosPeriodo.length
      ? Math.round(
          resueltosPeriodo.reduce((a, t) => a + this.minutosAtencion(t), 0) /
            resueltosPeriodo.length,
        )
      : 0;

    const promedioResolucionMinutos =
      Number(
        Number(
          resultado
            ?.promedioResolucionMinutos ??
            0,
        ).toFixed(2),
      );

    const promedioCierreMinutos =
      Number(
        Number(
          resultado
            ?.promedioCierreMinutos ??
            0,
        ).toFixed(2),
      );

    const convertirTicket =
      (
        ticket:
          | Record<string, any>
          | undefined,
      ) => {
        if (!ticket) {
          return null;
        }

        const minutos =
          Number(
            ticket
              .tiempoResolucionMinutos,
          ) || 0;

        return {
          idTicket:
            Number(
              ticket.idTicket,
            ),

          codigo:
            ticket.codigo,

          titulo:
            ticket.titulo,

          tiempoResolucionMinutos:
            minutos,

          tiempoResolucionHoras:
            Number(
              (
                minutos / 60
              ).toFixed(2),
            ),
        };
      };

    return {
      periodo: {
        desde:
          desde ?? null,

        hasta:
          hasta ?? null,
      },

      totalTickets:
        Number(
          resultado?.totalTickets,
        ) || 0,

      ticketsConResolucion:
        Number(
          resultado
            ?.ticketsConResolucion,
        ) || 0,

      ticketsCerrados:
        Number(
          resultado?.ticketsCerrados,
        ) || 0,

      promedioResolucionMinutos,

      promedioResolucionHoras:
        Number(
          (
            promedioResolucionMinutos /
            60
          ).toFixed(2),
        ),

      promedioCierreMinutos,

      promedioResolucionHabilMinutos,

      promedioCierreHoras:
        Number(
          (
            promedioCierreMinutos /
            60
          ).toFixed(2),
        ),

      menorTiempoResolucionMinutos:
        Number(
          resultado
            ?.menorTiempoResolucion,
        ) || 0,

      mayorTiempoResolucionMinutos:
        Number(
          resultado
            ?.mayorTiempoResolucion,
        ) || 0,

      ticketMasRapido:
        convertirTicket(
          ticketMasRapido,
        ),

      ticketMasLento:
        convertirTicket(
          ticketMasLento,
        ),
    };
  }
}