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

@Injectable()
export class TicketsCierreAutomaticoService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger('CierreAutomatico');
  private temporizador: NodeJS.Timeout | null = null;
  private ejecutando = false;

  constructor(private readonly ticketsService: TicketsService) {}

  onApplicationBootstrap() {
    if (process.env.CIERRE_AUTOMATICO === 'false') return;

    /* Primera revisión un minuto después de arrancar. */
    this.temporizador = setTimeout(() => {
      void this.revisar();
      this.temporizador = setInterval(() => void this.revisar(), INTERVALO_MS);
    }, 60 * 1000);
  }

  onApplicationShutdown() {
    if (this.temporizador) clearTimeout(this.temporizador);
    if (this.temporizador) clearInterval(this.temporizador);
  }

  async revisar() {
    if (this.ejecutando) return 0;
    this.ejecutando = true;
    try {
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
