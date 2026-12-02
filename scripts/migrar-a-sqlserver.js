/*
 * Copia los datos de la plataforma de MySQL a SQL Server (PORTAL_TICKETS).
 *
 * Uso (desde C:\proyectos\PG2):
 *   node scripts/migrar-a-sqlserver.js            -> copia y compara
 *   node scripts/migrar-a-sqlserver.js --verificar -> solo compara conteos
 *
 * Lee del .env:
 *   Origen  (MySQL):      DB_HOST, DB_PORT, DB_USERNAME, DB_PASSWORD, DB_DATABASE
 *   Destino (SQL Server): MSSQL_HOST, MSSQL_PORT, MSSQL_USERNAME, MSSQL_PASSWORD,
 *                         MSSQL_DATABASE, MSSQL_ENCRYPT (opcional)
 *
 * Es repetible: vacía las tablas de destino y vuelve a copiar todo,
 * conservando los mismos id. No modifica nada en MySQL.
 * Nunca imprime contraseñas.
 */
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const sql = require('mssql');

/* Orden respetando las llaves foráneas. */
const TABLAS = [
  ['roles', 'idRol'],
  ['areas', 'idArea'],
  ['estados', 'idEstado'],
  ['prioridades', 'idPrioridad'],
  ['usuarios', 'id'],
  ['categorias', 'idCategoria'],
  ['tickets', 'idTicket'],
  ['bitacora_tickets', 'idBitacora'],
  ['comentarios', 'idComentario'],
  ['ticket_adjuntos', 'idAdjunto'],
  ['notificaciones', 'idNotificacion'],
  ['soluciones', 'idSolucion'],
];

function leerEnv() {
  const ruta = path.join(__dirname, '..', '.env');
  const env = {};
  for (const linea of fs.readFileSync(ruta, 'utf8').split(/\r?\n/)) {
    const m = linea.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
  return env;
}

function requerir(env, claves) {
  const faltan = claves.filter((c) => !env[c]);
  if (faltan.length) {
    console.error('Faltan en el .env: ' + faltan.join(', '));
    process.exit(1);
  }
}

async function contar(origen, destino) {
  const filas = [];
  for (const [tabla] of TABLAS) {
    const [[{ n: enMysql }]] = await origen.query(`SELECT COUNT(*) AS n FROM \`${tabla}\``);
    const r = await destino.request().query(`SELECT COUNT(*) AS n FROM [dbo].[${tabla}]`);
    const enSql = r.recordset[0].n;
    filas.push({ tabla, mysql: Number(enMysql), sqlserver: enSql, ok: Number(enMysql) === enSql ? 'sí' : 'NO' });
  }
  console.table(filas);
  return filas.every((f) => f.ok === 'sí');
}

async function copiarTabla(origen, transaccion, tabla, id) {
  const [filas] = await origen.query(`SELECT * FROM \`${tabla}\` ORDER BY \`${id}\``);
  if (!filas.length) return 0;

  const columnas = Object.keys(filas[0]);
  const lista = columnas.map((c) => `[${c}]`).join(', ');

  await new sql.Request(transaccion).batch(`SET IDENTITY_INSERT [dbo].[${tabla}] ON;`);

  try {
    for (const fila of filas) {
      const req = new sql.Request(transaccion);
      columnas.forEach((c, i) => {
        let valor = fila[c];
        if (Buffer.isBuffer(valor)) valor = valor.toString('utf8');
        if (typeof valor === 'string') req.input('p' + i, sql.NVarChar(sql.MAX), valor);
        else if (valor instanceof Date) req.input('p' + i, sql.DateTime2(6), valor); // sin redondeo a 3 ms
        else req.input('p' + i, valor);
      });
      await req.query(
        `INSERT INTO [dbo].[${tabla}] (${lista}) VALUES (${columnas.map((_, i) => '@p' + i).join(', ')})`,
      );
    }
  } finally {
    await new sql.Request(transaccion).batch(`SET IDENTITY_INSERT [dbo].[${tabla}] OFF;`);
  }

  /* Los próximos id continúan después del último copiado. */
  const max = Math.max(...filas.map((f) => Number(f[id])));
  await new sql.Request(transaccion).batch(`DBCC CHECKIDENT ('dbo.${tabla}', RESEED, ${max}) WITH NO_INFOMSGS;`);

  return filas.length;
}

async function main() {
  const soloVerificar = process.argv.includes('--verificar');
  const env = leerEnv();

  requerir(env, ['DB_HOST', 'DB_USERNAME', 'DB_DATABASE']);
  requerir(env, ['MSSQL_HOST', 'MSSQL_USERNAME', 'MSSQL_PASSWORD', 'MSSQL_DATABASE']);

  const origen = await mysql.createConnection({
    host: env.DB_HOST,
    port: Number(env.DB_PORT || 3306),
    user: env.DB_USERNAME,
    password: env.DB_PASSWORD,
    database: env.DB_DATABASE,
    timezone: 'local',
    supportBigNumbers: true,
  });

  const destino = await sql.connect({
    server: env.MSSQL_HOST,
    port: Number(env.MSSQL_PORT || 1433),
    user: env.MSSQL_USERNAME,
    password: env.MSSQL_PASSWORD,
    database: env.MSSQL_DATABASE,
    options: {
      encrypt: env.MSSQL_ENCRYPT === 'true',
      trustServerCertificate: true,
      useUTC: false, // igual que TypeORM: las fechas se guardan en hora local
    },
  });

  console.log(`Origen:  MySQL ${env.DB_DATABASE}`);
  console.log(`Destino: SQL Server ${env.MSSQL_DATABASE}\n`);

  try {
    if (!soloVerificar) {
      const transaccion = new sql.Transaction(destino);
      await transaccion.begin();
      try {
        for (const [tabla] of [...TABLAS].reverse()) {
          await new sql.Request(transaccion).batch(`DELETE FROM [dbo].[${tabla}];`);
        }
        for (const [tabla, id] of TABLAS) {
          const n = await copiarTabla(origen, transaccion, tabla, id);
          console.log(`  ${tabla.padEnd(18)} ${n} filas`);
        }
        await transaccion.commit();
        console.log('\nCopia terminada.\n');
      } catch (error) {
        await transaccion.rollback();
        throw error;
      }
    }

    const iguales = await contar(origen, destino);
    console.log(iguales ? '\nTodos los conteos coinciden.' : '\nHAY DIFERENCIAS en los conteos.');
    process.exitCode = iguales ? 0 : 2;
  } finally {
    await origen.end();
    await destino.close();
  }
}

main().catch((error) => {
  console.error('Error: ' + (error && error.message ? error.message : error));
  process.exit(1);
});
