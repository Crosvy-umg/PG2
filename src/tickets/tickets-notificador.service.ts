import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { Ticket } from './entities/ticket.entity';
import { User } from '../users/entities/user.entity';
import { CorreoService } from '../correo/correo.service';

export const ORIGEN_PORTAL = 'Portal público';
export const ORIGEN_PLATAFORMA = 'Plataforma';

function escaparHtml(texto: string | null | undefined): string {
  return (texto ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

interface Destinatario {
  correo: string;
  enlace: string;
}

/*
 * Arma y envía los correos de seguimiento de tickets.
 *
 * Reglas:
 * - Ticket creado: solo al solicitante (para que conserve el número).
 * - Asignado / reasignado, resuelto, reabierto y cerrado:
 *   al solicitante y al agente asignado, excepto a quien hizo el cambio.
 */
@Injectable()
export class TicketsNotificadorService {
  constructor(
    private readonly correoService: CorreoService,
    private readonly config: ConfigService,

    @InjectRepository(Ticket)
    private readonly ticketRepository: Repository<Ticket>,

    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  private get urlBase(): string {
    return (
      this.config.get<string>('APP_PUBLIC_URL') ??
      'http://localhost:90/Tickets'
    ).replace(/\/+$/, '');
  }

  urlPlataforma(ticket: Ticket): string {
    return `${this.urlBase}/tickets/${ticket.idTicket}`;
  }

  urlSeguimiento(codigo: string, token: string): string {
    return `${this.urlBase}/soporte/seguimiento?codigo=${encodeURIComponent(
      codigo,
    )}&token=${encodeURIComponent(token)}`;
  }

  private async obtenerToken(idTicket: number): Promise<string | null> {
    const fila = await this.ticketRepository.findOne({
      where: { idTicket },
      select: { idTicket: true, tokenPublico: true },
    });
    return fila?.tokenPublico ?? null;
  }

  private async destinatarioSolicitante(
    ticket: Ticket,
  ): Promise<Destinatario | null> {
    if (ticket.idSolicitante) {
      const solicitante =
        ticket.solicitante ??
        (await this.userRepository.findOne({
          where: { id: ticket.idSolicitante },
        }));

      /* El correo de contacto indicado al crear el ticket tiene prioridad. */
      const correo = ticket.correoSolicitante || solicitante?.correo;

      return correo ? { correo, enlace: this.urlPlataforma(ticket) } : null;
    }

    if (!ticket.correoSolicitante) {
      return null;
    }

    const token = await this.obtenerToken(ticket.idTicket);

    return {
      correo: ticket.correoSolicitante,
      enlace: token
        ? this.urlSeguimiento(ticket.codigo, token)
        : `${this.urlBase}/soporte`,
    };
  }

  private async destinatarioAgente(
    idAgente: number | null,
    ticket: Ticket,
  ): Promise<Destinatario | null> {
    if (!idAgente) {
      return null;
    }

    const agente = await this.userRepository.findOne({
      where: { id: idAgente },
    });

    return agente?.correo && agente.activo
      ? { correo: agente.correo, enlace: this.urlPlataforma(ticket) }
      : null;
  }

  private async correoDe(idUsuario: number | null): Promise<string | null> {
    if (!idUsuario) {
      return null;
    }
    const usuario = await this.userRepository.findOne({
      where: { id: idUsuario },
    });
    return usuario?.correo?.toLowerCase() ?? null;
  }

  private plantilla(opciones: {
    titulo: string;
    introduccion: string;
    ticket: Ticket;
    filas?: [string, string | null | undefined][];
    enlace: string;
    textoBoton: string;
  }): string {
    const { ticket } = opciones;

    const filas: [string, string | null | undefined][] = [
      ['Número', ticket.codigo],
      ['Asunto', ticket.titulo],
      ['Área', ticket.area?.nombre],
      [
        'Categoría',
        ticket.categoria?.padre
          ? `${ticket.categoria.padre.nombre} › ${ticket.categoria.nombre}`
          : ticket.categoria?.nombre,
      ],
      ['Estado', ticket.estado?.nombre],
      ['Responsable', ticket.tecnico?.nombre || ticket.tecnico?.usuario || 'Sin asignar'],
      ...(opciones.filas ?? []),
    ];

    const filasHtml = filas
      .filter(
        ([, valor]) => valor !== null && valor !== undefined && valor !== '',
      )
      .map(
        ([etiqueta, valor]) => `
          <tr>
            <td style="padding:8px 12px;color:#6b7280;font-size:13px;width:130px;vertical-align:top;">${escaparHtml(etiqueta)}</td>
            <td style="padding:8px 12px;color:#111827;font-size:14px;white-space:pre-line;">${escaparHtml(valor)}</td>
          </tr>`,
      )
      .join('');

    return `<!doctype html>
<html lang="es">
  <body style="margin:0;padding:24px;background:#f3f4f6;font-family:Segoe UI,Arial,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e5e7eb;">
      <tr>
        <td style="background:#1F4697;padding:20px 24px;color:#ffffff;">
          <div style="font-size:12px;letter-spacing:1px;text-transform:uppercase;opacity:.85;">Portal de Tickets · Grupo Master</div>
          <div style="font-size:20px;font-weight:600;margin-top:4px;">${escaparHtml(opciones.titulo)}</div>
        </td>
      </tr>
      <tr>
        <td style="padding:24px;">
          <p style="margin:0 0 16px;color:#374151;font-size:15px;line-height:1.5;">${escaparHtml(opciones.introduccion)}</p>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #e5e7eb;border-radius:8px;">
            ${filasHtml}
          </table>
          <p style="margin:24px 0 0;">
            <a href="${escaparHtml(opciones.enlace)}" style="display:inline-block;background:#1F4697;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;font-size:14px;">${escaparHtml(opciones.textoBoton)}</a>
          </p>
        </td>
      </tr>
      <tr>
        <td style="padding:16px 24px;background:#f9fafb;color:#9ca3af;font-size:12px;">
          Este es un mensaje automático. Conserve el número ${escaparHtml(ticket.codigo)} para dar seguimiento a su solicitud.
        </td>
      </tr>
    </table>
  </body>
</html>`;
  }

  /*
   * Envía un correo a cada destinatario (cada uno con su enlace),
   * sin duplicados y omitiendo a quien realizó la acción.
   */
  private async enviarATodos(
    destinatarios: (Destinatario | null)[],
    idActor: number | null,
    construir: (d: Destinatario) => { asunto: string; html: string },
  ) {
    const correoActor = await this.correoDe(idActor);
    const enviados = new Set<string>();

    for (const destinatario of destinatarios) {
      if (!destinatario) continue;

      const correo = destinatario.correo.trim().toLowerCase();

      if (!correo || correo === correoActor || enviados.has(correo)) {
        continue;
      }

      enviados.add(correo);

      const { asunto, html } = construir(destinatario);

      this.correoService.enviarEnSegundoPlano({
        para: correo,
        asunto,
        html,
      });
    }
  }

  private async recargar(idTicket: number): Promise<Ticket | null> {
    return this.ticketRepository.findOne({
      where: { idTicket },
      relations: { categoria: { padre: true } },
    });
  }

  /*
   * Los errores de correo nunca deben afectar la operación.
   */
  private async seguro(tarea: () => Promise<void>) {
    try {
      await tarea();
    } catch {
      /* se ignora: el ticket ya fue actualizado */
    }
  }

  async ticketCreado(idTicket: number) {
    await this.seguro(async () => {
      const ticket = await this.recargar(idTicket);
      if (!ticket) return;

      await this.enviarATodos(
        [await this.destinatarioSolicitante(ticket)],
        null,
        (d) => ({
          asunto: `[${ticket.codigo}] Recibimos su solicitud: ${ticket.titulo}`,
          html: this.plantilla({
            titulo: `Ticket ${ticket.codigo} registrado`,
            introduccion:
              'Hemos recibido su solicitud de soporte. Nuestro equipo la revisará y le notificaremos por este medio cuando sea asignada, resuelta o cerrada.',
            ticket,
            filas: [['Descripción', ticket.descripcion]],
            enlace: d.enlace,
            textoBoton: 'Ver mi ticket',
          }),
        }),
      );
    });
  }

  async ticketAsignado(idTicket: number, idActor: number | null) {
    await this.seguro(async () => {
      const ticket = await this.recargar(idTicket);
      if (!ticket) return;

      const responsable = ticket.tecnico?.nombre || ticket.tecnico?.usuario || 'un agente';

      await this.enviarATodos(
        [await this.destinatarioAgente(ticket.idTecnico, ticket)],
        idActor,
        (d) => ({
          asunto: `[${ticket.codigo}] Se le asignó el ticket: ${ticket.titulo}`,
          html: this.plantilla({
            titulo: `Ticket ${ticket.codigo} asignado a usted`,
            introduccion:
              'Se le asignó un ticket para su atención y seguimiento.',
            ticket,
            filas: [
              ['Prioridad', ticket.prioridad?.nombre],
              [
                'Solicitante',
                ticket.solicitante?.nombre || ticket.solicitante?.usuario || ticket.correoSolicitante,
              ],
              ['Descripción', ticket.descripcion],
            ],
            enlace: d.enlace,
            textoBoton: 'Abrir ticket',
          }),
        }),
      );

      await this.enviarATodos(
        [await this.destinatarioSolicitante(ticket)],
        idActor,
        (d) => ({
          asunto: `[${ticket.codigo}] Su ticket fue asignado`,
          html: this.plantilla({
            titulo: `Ticket ${ticket.codigo} asignado`,
            introduccion: `Su solicitud fue asignada a ${responsable}, quien le dará seguimiento.`,
            ticket,
            enlace: d.enlace,
            textoBoton: 'Ver mi ticket',
          }),
        }),
      );
    });
  }

  async ticketResuelto(idTicket: number, idActor: number | null) {
    await this.seguro(async () => {
      const ticket = await this.recargar(idTicket);
      if (!ticket) return;

      await this.enviarATodos(
        [
          await this.destinatarioSolicitante(ticket),
          await this.destinatarioAgente(ticket.idTecnico, ticket),
        ],
        idActor,
        (d) => ({
          asunto: `[${ticket.codigo}] Ticket resuelto: ${ticket.titulo}`,
          html: this.plantilla({
            titulo: `Ticket ${ticket.codigo} resuelto`,
            introduccion:
              'El ticket fue marcado como resuelto. Si todo está correcto, confirme la solución para cerrarlo; si el problema continúa, puede reabrirlo desde el enlace. Si no responde en 2 días, el ticket se cerrará automáticamente.',
            ticket,
            filas: [['Solución', ticket.resolucion]],
            enlace: d.enlace,
            textoBoton: 'Revisar solución',
          }),
        }),
      );
    });
  }

  async ticketReabierto(
    idTicket: number,
    idActor: number | null,
    motivo: string | null,
  ) {
    await this.seguro(async () => {
      const ticket = await this.recargar(idTicket);
      if (!ticket) return;

      await this.enviarATodos(
        [
          await this.destinatarioAgente(ticket.idTecnico, ticket),
          await this.destinatarioSolicitante(ticket),
        ],
        idActor,
        (d) => ({
          asunto: `[${ticket.codigo}] Ticket reabierto: ${ticket.titulo}`,
          html: this.plantilla({
            titulo: `Ticket ${ticket.codigo} reabierto`,
            introduccion: 'El ticket fue reabierto y regresó a atención.',
            ticket,
            filas: [['Motivo', motivo]],
            enlace: d.enlace,
            textoBoton: 'Ver ticket',
          }),
        }),
      );
    });
  }

  async ticketCerrado(idTicket: number, idActor: number | null) {
    await this.seguro(async () => {
      const ticket = await this.recargar(idTicket);
      if (!ticket) return;

      await this.enviarATodos(
        [
          await this.destinatarioSolicitante(ticket),
          await this.destinatarioAgente(ticket.idTecnico, ticket),
        ],
        idActor,
        (d) => ({
          asunto: `[${ticket.codigo}] Ticket cerrado: ${ticket.titulo}`,
          html: this.plantilla({
            titulo: `Ticket ${ticket.codigo} cerrado`,
            introduccion: 'El ticket fue cerrado. Gracias por su paciencia.',
            ticket,
            filas: [['Solución', ticket.resolucion]],
            enlace: d.enlace,
            textoBoton: 'Ver ticket',
          }),
        }),
      );
    });
  }
}
