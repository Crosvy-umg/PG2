import { HttpException, HttpStatus } from '@nestjs/common';

/*
 * Límite simple en memoria para el portal público:
 * evita que una misma IP cree tickets en masa.
 */
export class LimitadorPublico {
  private readonly registros = new Map<string, number[]>();

  constructor(
    private readonly maximo: number,
    private readonly ventanaMs: number,
  ) {}

  verificar(clave: string) {
    const ahora = Date.now();
    const recientes = (this.registros.get(clave) ?? []).filter(
      (t) => ahora - t < this.ventanaMs,
    );

    if (recientes.length >= this.maximo) {
      throw new HttpException(
        'Ha enviado demasiadas solicitudes. Intente de nuevo en unos minutos.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    recientes.push(ahora);
    this.registros.set(clave, recientes);

    if (this.registros.size > 5000) {
      for (const [k, v] of this.registros) {
        if (v.every((t) => ahora - t >= this.ventanaMs)) {
          this.registros.delete(k);
        }
      }
    }
  }
}
