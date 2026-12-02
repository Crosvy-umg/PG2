# Portal de Tickets en SQL Server (PORTAL_TICKETS)

Scripts para pasar la plataforma de MySQL a una base nueva en el mismo
servidor de SQL Server donde está MASTERAUTO.

| Orden | Script | Lo ejecuta | Qué hace |
|---|---|---|---|
| 1 | `01_crear_base_y_permisos.sql` | TI / DBA (sysadmin) | Crea la base `PORTAL_TICKETS`, el login `pg2_app` y sus permisos. En MASTERAUTO solo da lectura de las columnas necesarias de vendedores y sucursales. |
| 2 | `02_tablas.sql` | TI o `pg2_app` | Crea las 12 tablas de la plataforma (equivalentes a las de MySQL). |
| 3 | `03_vistas_masterauto.sql` | TI o `pg2_app` | Crea las vistas `v_vendedores`, `v_sucursales`, `v_sucursales_gm` y `v_usuarios_masterauto` (de `dbo.users`), que leen de MASTERAUTO. |

## Después de ejecutarlos

1. Avisar al equipo de la plataforma que la base está lista.
2. Se copian los datos de MySQL a SQL Server y se comparan los conteos.
3. Se cambia la conexión del backend a SQL Server (`.env`) y se prueba.
4. En una ventana corta se hace la copia final y se cambia la plataforma.

La contraseña de `pg2_app` la define TI y solo se escribe en el `.env`
del servidor de la plataforma. No se guarda en el repositorio.

## Seguridad

- `pg2_app` no puede modificar nada en MASTERAUTO: solo tiene `SELECT`
  sobre columnas específicas.
- No tiene acceso a `presupuesto` de `sucursales`, a las columnas
  `usuario` y `contraseña` de `sucursales_GM`, ni a `password`,
  `telefono` y `tlmk` de `users`.
