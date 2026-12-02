/*
 * Portal de Tickets – creación de la base PORTAL_TICKETS en SQL Server
 *
 * Quién lo ejecuta: TI / DBA, con un login que tenga permiso de
 * crear bases y logins (sysadmin o dbcreator + securityadmin), en el
 * mismo servidor donde está MASTERAUTO.
 *
 * Antes de ejecutar:
 *   1. Cambie <CONTRASENIA_SEGURA> por una contraseña robusta.
 *      No la guarde en este archivo: después de ejecutarlo, deje el
 *      marcador como estaba. La contraseña solo va en el .env del
 *      servidor de la plataforma.
 *   2. Si los archivos de datos deben ir en otra unidad, agregue
 *      ON PRIMARY (...) LOG ON (...) al CREATE DATABASE.
 *
 * Qué hace:
 *   - Crea la base PORTAL_TICKETS con la misma colación de MASTERAUTO
 *     (SQL_Latin1_General_CP1_CI_AS) para que los JOIN de texto entre
 *     ambas bases no den error de colación.
 *   - Crea el login pg2_app, exclusivo de la plataforma.
 *   - En PORTAL_TICKETS: puede crear y modificar tablas y leer/escribir datos.
 *   - En MASTERAUTO: SOLO LECTURA y solo de las columnas necesarias de
 *     vendedores, sucursales y users (no del presupuesto, ni de las
 *     credenciales de sucursales_GM, ni del password/teléfono de users).
 */

USE [master];
GO

/* ---------- 1. Base de datos ---------- */
IF DB_ID(N'PORTAL_TICKETS') IS NULL
BEGIN
    CREATE DATABASE [PORTAL_TICKETS]
        COLLATE SQL_Latin1_General_CP1_CI_AS;
END
GO

ALTER DATABASE [PORTAL_TICKETS] SET RECOVERY FULL;          -- igual que una base productiva; ajuste según su política de respaldos
ALTER DATABASE [PORTAL_TICKETS] SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE;  -- lecturas sin bloquear escrituras
GO

/* ---------- 2. Login de la aplicación ---------- */
IF SUSER_ID(N'pg2_app') IS NULL
BEGIN
    CREATE LOGIN [pg2_app]
        WITH PASSWORD = N'<CONTRASENIA_SEGURA>',
             DEFAULT_DATABASE = [PORTAL_TICKETS],
             CHECK_POLICY = ON,
             CHECK_EXPIRATION = OFF;   -- una cuenta de servicio no debe vencer sin aviso
END
GO

/* ---------- 3. Permisos en PORTAL_TICKETS ---------- */
USE [PORTAL_TICKETS];
GO

IF USER_ID(N'pg2_app') IS NULL
    CREATE USER [pg2_app] FOR LOGIN [pg2_app] WITH DEFAULT_SCHEMA = [dbo];
GO

ALTER ROLE [db_datareader] ADD MEMBER [pg2_app];
ALTER ROLE [db_datawriter] ADD MEMBER [pg2_app];
ALTER ROLE [db_ddladmin]   ADD MEMBER [pg2_app];   -- para aplicar las migraciones de la plataforma
GRANT EXECUTE TO [pg2_app];
GO

/* ---------- 4. Solo lectura en MASTERAUTO ---------- */
USE [MASTERAUTO];
GO

IF USER_ID(N'pg2_app') IS NULL
    CREATE USER [pg2_app] FOR LOGIN [pg2_app];
GO

GRANT SELECT ON [dbo].[vendedores]    ([codvendedor], [vendedor], [correo])                     TO [pg2_app];
GRANT SELECT ON [dbo].[sucursales]    ([codigosucursal], [sucursal], [correo], [idDistrito])    TO [pg2_app];
GRANT SELECT ON [dbo].[sucursales_GM] ([codigosucursal], [sucursal], [correo])                  TO [pg2_app];
GRANT SELECT ON [dbo].[users]         ([codigo], [nombre], [correo])                            TO [pg2_app];   -- sin password, telefono ni tlmk
GO

/* ---------- 5. Comprobación ---------- */
EXECUTE AS LOGIN = N'pg2_app';
    SELECT
        DB_NAME()                                                          AS base_actual,
        HAS_PERMS_BY_NAME(N'dbo.vendedores', N'OBJECT', N'SELECT', N'codvendedor', N'COLUMN') AS lee_vendedores,   -- debe ser 1
        HAS_PERMS_BY_NAME(N'dbo.vendedores', N'OBJECT', N'UPDATE')         AS modifica_vendedores;   -- debe ser 0
REVERT;
GO
