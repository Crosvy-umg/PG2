import { existsSync, readFileSync } from 'fs';
import { join } from 'path';

/*
 * La plataforma puede trabajar con MySQL o con SQL Server según
 * DB_TYPE en el .env ('mysql' por defecto, 'mssql' para SQL Server).
 *
 * Aquí van los tipos de columna y las pocas expresiones SQL que
 * cambian entre ambos motores.
 */
export type MotorBaseDatos = 'mysql' | 'mssql';

let motor: MotorBaseDatos | null = null;

/*
 * Las entidades se evalúan antes de que ConfigModule cargue el .env,
 * así que si DB_TYPE aún no está en el entorno se lee del archivo.
 */
function leerDbType(): string | undefined {
  if (process.env.DB_TYPE) return process.env.DB_TYPE;

  const ruta = join(process.cwd(), '.env');
  if (!existsSync(ruta)) return undefined;

  const linea = readFileSync(ruta, 'utf8')
    .split(/\r?\n/)
    .find((l) => /^\s*DB_TYPE\s*=/.test(l));

  return linea?.split('=')[1]?.trim().replace(/^['"]|['"]$/g, '');
}

export function motorBaseDatos(): MotorBaseDatos {
  if (!motor) {
    motor = leerDbType()?.toLowerCase() === 'mssql' ? 'mssql' : 'mysql';
  }
  return motor;
}

const esMssql = () => motorBaseDatos() === 'mssql';

/* Texto con longitud: VARCHAR en MySQL, NVARCHAR (Unicode) en SQL Server. */
export const TIPO_TEXTO = esMssql() ? 'nvarchar' : 'varchar';

/* Texto largo: TEXT en MySQL, NVARCHAR(MAX) en SQL Server. */
export const TEXTO_LARGO = esMssql()
  ? ({ type: 'nvarchar', length: 'MAX' } as const)
  : ({ type: 'text' } as const);

/* Texto muy largo (documentos HTML): LONGTEXT en MySQL. */
export const TEXTO_MUY_LARGO = esMssql()
  ? ({ type: 'nvarchar', length: 'MAX' } as const)
  : ({ type: 'longtext' } as const);

/*
 * Minutos completos transcurridos entre dos columnas de fecha.
 * En SQL Server DATEDIFF(MINUTE) cuenta cambios de minuto (10:00:59 ->
 * 10:01:00 da 1) y devuelve entero; se calcula por segundos para que
 * el resultado y los promedios sean iguales a TIMESTAMPDIFF de MySQL.
 */
export function minutosEntre(desde: string, hasta: string): string {
  return esMssql()
    ? `FLOOR(DATEDIFF(SECOND, ${desde}, ${hasta}) / 60.0)`
    : `TIMESTAMPDIFF(MINUTE, ${desde}, ${hasta})`;
}
