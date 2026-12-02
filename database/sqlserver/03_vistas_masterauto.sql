/*
 * Portal de Tickets – vistas de solo lectura hacia MASTERAUTO
 *
 * La plataforma consulta estas vistas como si fueran tablas propias.
 * Los datos no se copian: siempre se leen al día desde MASTERAUTO.
 * Solo exponen las columnas que la plataforma necesita.
 *
 * Requisito: 01_crear_base_y_permisos.sql ya otorgó SELECT sobre
 * estas columnas a pg2_app en MASTERAUTO.
 *
 * Si algún día MASTERAUTO se mueve a otro servidor, solo hay que
 * cambiar aquí MASTERAUTO.dbo.x por [SERVIDOR_VINCULADO].MASTERAUTO.dbo.x.
 */

USE [PORTAL_TICKETS];
GO

CREATE OR ALTER VIEW [dbo].[v_vendedores]
AS
SELECT
    v.[codvendedor],
    v.[vendedor],
    v.[correo]
FROM [MASTERAUTO].[dbo].[vendedores] AS v;
GO

CREATE OR ALTER VIEW [dbo].[v_sucursales]
AS
SELECT
    s.[codigosucursal],
    s.[sucursal],
    s.[correo],
    s.[idDistrito]
FROM [MASTERAUTO].[dbo].[sucursales] AS s;
GO

CREATE OR ALTER VIEW [dbo].[v_sucursales_gm]
AS
SELECT
    s.[codigosucursal],
    s.[sucursal],
    s.[correo]
FROM [MASTERAUTO].[dbo].[sucursales_GM] AS s;
GO

/*
 * Usuarios de MASTERAUTO. Ojo: en dbo.users el código NO es único
 * (hay códigos repetidos y algunos vacíos), así que para relacionarlo
 * con un usuario de la plataforma conviene usar código + correo y
 * revisar los duplicados antes.
 */
CREATE OR ALTER VIEW [dbo].[v_usuarios_masterauto]
AS
SELECT
    u.[codigo],
    u.[nombre],
    u.[correo]
FROM [MASTERAUTO].[dbo].[users] AS u;
GO

/* Comprobación: deben devolver 287, 58, 41 y 466 aproximadamente */
SELECT
    (SELECT COUNT(*) FROM [dbo].[v_vendedores])          AS vendedores,
    (SELECT COUNT(*) FROM [dbo].[v_sucursales])          AS sucursales,
    (SELECT COUNT(*) FROM [dbo].[v_sucursales_gm])       AS sucursales_gm,
    (SELECT COUNT(*) FROM [dbo].[v_usuarios_masterauto]) AS usuarios;
GO
