/*
 * Horario hábil para medir el tiempo de atención de los tickets.
 *
 * Por defecto: lunes a jueves de 08:00 a 18:00 y viernes de 08:00 a 17:00;
 * sábado y domingo no cuentan
 * (hora de Guatemala, la del servidor). Se puede cambiar en el .env:
 *
 *   HORARIO_HABIL=1-4 08:00-18:00;5 08:00-17:00
 *
 * Cada tramo es "días hora-hora". Días: 0 domingo … 6 sábado; se aceptan
 * rangos (1-5) y listas (1,3,5).
 */
export const HORAS_HABILES_MAXIMAS = 3;
export const MINUTOS_HABILES_MAXIMOS = HORAS_HABILES_MAXIMAS * 60;

type Tramo = { inicio: number; fin: number };

function leerHorario(): Tramo[][] {
  const texto = process.env.HORARIO_HABIL?.trim() || '1-4 08:00-18:00;5 08:00-17:00';
  const semana: Tramo[][] = [[], [], [], [], [], [], []];

  for (const parte of texto.split(';')) {
    const m = parte.trim().match(/^([\d,\-]+)\s+(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})$/);
    if (!m) continue;

    const dias = new Set<number>();
    for (const pieza of m[1].split(',')) {
      const [a, b] = pieza.split('-').map(Number);
      const hasta = b === undefined || Number.isNaN(b) ? a : b;
      for (let d = a; d <= hasta; d++) {
        if (d >= 0 && d <= 6) dias.add(d);
      }
    }

    const inicio = Number(m[2]) * 60 + Number(m[3]);
    const fin = Number(m[4]) * 60 + Number(m[5]);
    if (fin <= inicio) continue;

    dias.forEach((d) => semana[d].push({ inicio, fin }));
  }

  return semana;
}

let horario: Tramo[][] | null = null;

function obtenerHorario() {
  horario ??= leerHorario();
  return horario;
}

/* Minutos hábiles entre dos fechas (0 si fin <= inicio). */
export function minutosHabiles(desde: Date, hasta: Date): number {
  if (!(desde instanceof Date) || !(hasta instanceof Date)) return 0;
  if (hasta.getTime() <= desde.getTime()) return 0;

  const semana = obtenerHorario();
  let total = 0;

  const dia = new Date(desde);
  dia.setHours(0, 0, 0, 0);

  /* Tope de seguridad: 3 años de días. */
  for (let i = 0; i < 1100 && dia.getTime() < hasta.getTime(); i++) {
    for (const tramo of semana[dia.getDay()]) {
      const a = new Date(dia);
      a.setMinutes(tramo.inicio);
      const b = new Date(dia);
      b.setMinutes(tramo.fin);

      const inicio = Math.max(a.getTime(), desde.getTime());
      const fin = Math.min(b.getTime(), hasta.getTime());
      if (fin > inicio) total += (fin - inicio) / 60000;
    }
    dia.setDate(dia.getDate() + 1);
  }

  return Math.floor(total);
}

/* Descripción legible del horario configurado (para mostrar). */
export function descripcionHorario(): string {
  const nombres = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  return obtenerHorario()
    .map((tramos, d) => (tramos.length ? `${nombres[d]} ${tramos.map((t) => `${hhmm(t.inicio)}-${hhmm(t.fin)}`).join(', ')}` : null))
    .filter(Boolean)
    .join('; ');
}
