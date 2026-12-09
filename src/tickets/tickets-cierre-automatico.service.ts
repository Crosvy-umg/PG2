import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';

import { TicketsService } from './tickets.service';

/*
 * Revisa cada hora los tickets en estado Resuelto. Si el solicitante
 * no confirmó ni reabrió en DIAS_CIERRE_AUTOMATICO días, se cierran.
 *
 * CIERRE_AUTOMATICO=false en el .env lo desactiva (útil para scripts).
 */
const INTERVALO_MS = 60 * 60 * 1000;

/* Revisión de tickets que superan las horas hábiles de atención. */
const INTERVALO_ESCALAMIENTO_MS = 5 * 60 * 1000;

@Injectable()
export class TicketsCierreAutomaticoService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger('CierreAutomatico');
  private temporizador: NodeJS.Timeout | null = null;
  private temporizadorEscalamiento: NodeJS.Timeout | null = null;
  private ejecutando = false;

  constructor(private readonly ticketsService: TicketsService) {}

  onApplicationBootstrap() {
    if (process.env.CIERRE_AUTOMATICO === 'false') return;

    this.temporizadorEscalamiento = setInterval(
      () => void this.escalar(),
      INTERVALO_ESCALAMIENTO_MS,
    );

    /* Primera revisión un minuto después de arrancar. */
    this.temporizador = setTimeout(() => {
      void this.revisar();
      this.temporizador = setInterval(() => void this.revisar(), INTERVALO_MS);
    }, 60 * 1000);
  }

  onApplicationShutdown() {
    if (this.temporizador) clearTimeout(this.temporizador);
    if (this.temporizador) clearInterval(this.temporizador);
    if (this.temporizadorEscalamiento) clearInterval(this.temporizadorEscalamiento);
  }

  private escalando = false;

  async escalar() {
    if (this.escalando) return 0;
    this.escalando = true;
    try {
      const escalados = await this.ticketsService.escalarVencidos();
      if (escalados > 0) {
        this.logger.log(`${escalados} ticket(s) escalados a Urgente por tiempo hábil`);
      }
      return escalados;
    } catch (error) {
      this.logger.error(
        `No fue posible revisar el tiempo de atención: ${(error as Error).message}`,
      );
      return 0;
    } finally {
      this.escalando = false;
    }
  }

  async revisar() {
    if (this.ejecutando) return 0;
    this.ejecutando = true;
    try {
      await this.escalar();
      const cerrados = await this.ticketsService.cerrarResueltosVencidos();
      if (cerrados > 0) {
        this.logger.log(`${cerrados} ticket(s) cerrados automáticamente`);
      }
      return cerrados;
    } catch (error) {
      this.logger.error(
        `No fue posible revisar los tickets resueltos: ${(error as Error).message}`,
      );
      return 0;
    } finally {
      this.ejecutando = false;
    }
  }
}
