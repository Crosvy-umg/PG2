import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

export interface MensajeCorreo {
  para: string | string[];
  asunto: string;
  html: string;
  texto?: string;
}

/*
 * Envío de correos por SMTP.
 *
 * Variables de entorno (.env):
 *   SMTP_HOST, SMTP_PORT, SMTP_SECURE,
 *   SMTP_USER, SMTP_PASSWORD, MAIL_FROM
 *
 * Si no hay configuración SMTP, los correos
 * se omiten y se registra una advertencia; la
 * operación del ticket nunca falla por el correo.
 */
@Injectable()
export class CorreoService {
  private readonly logger = new Logger(CorreoService.name);
  private transporter: Transporter | null = null;
  private readonly remitente: string;

  constructor(private readonly config: ConfigService) {
    const host = this.config.get<string>('SMTP_HOST');
    const usuario = this.config.get<string>('SMTP_USER');
    const contrasenia = this.config.get<string>('SMTP_PASSWORD');

    this.remitente =
      this.config.get<string>('MAIL_FROM') ??
      usuario ??
      'no-reply@localhost';

    if (!host || !usuario || !contrasenia) {
      this.logger.warn(
        'SMTP no configurado (SMTP_HOST, SMTP_USER o SMTP_PASSWORD vacíos). No se enviarán correos.',
      );
      return;
    }

    const puerto = Number(this.config.get<string>('SMTP_PORT') ?? 587);

    this.transporter = nodemailer.createTransport({
      host,
      port: puerto,
      secure:
        (this.config.get<string>('SMTP_SECURE') ?? '').toLowerCase() ===
          'true' || puerto === 465,
      auth: {
        user: usuario,
        pass: contrasenia,
      },
      requireTLS: puerto === 587,
    });
  }

  get habilitado(): boolean {
    return this.transporter !== null;
  }

  /*
   * Envía el correo sin lanzar excepciones.
   * Devuelve true si se entregó al servidor SMTP.
   */
  async enviar(mensaje: MensajeCorreo): Promise<boolean> {
    const destinatarios = (
      Array.isArray(mensaje.para) ? mensaje.para : [mensaje.para]
    )
      .map((correo) => correo?.trim())
      .filter((correo): correo is string => !!correo);

    if (destinatarios.length === 0) {
      return false;
    }

    if (!this.transporter) {
      this.logger.warn(
        `Correo omitido (SMTP no configurado): "${mensaje.asunto}" -> ${destinatarios.join(', ')}`,
      );
      return false;
    }

    try {
      await this.transporter.sendMail({
        from: this.remitente,
        to: destinatarios.join(', '),
        subject: mensaje.asunto,
        html: mensaje.html,
        text: mensaje.texto,
      });

      this.logger.log(
        `Correo enviado: "${mensaje.asunto}" -> ${destinatarios.join(', ')}`,
      );

      return true;
    } catch (error) {
      this.logger.error(
        `No se pudo enviar el correo "${mensaje.asunto}": ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return false;
    }
  }

  /*
   * Envía sin esperar el resultado, para no
   * demorar la respuesta de la API.
   */
  enviarEnSegundoPlano(mensaje: MensajeCorreo): void {
    void this.enviar(mensaje);
  }
}
