/* ============================================================================
   Portal de Tickets – validar el código y la contraseña de Comercial 360
   ----------------------------------------------------------------------------
   Ejecutar UNA VEZ con un usuario administrador de SQL Server (sysadmin o
   db_owner de MASTERAUTO).

   Qué hace:
     1. Crea en MASTERAUTO el procedimiento dbo.pg2_validar_usuario.
        Recibe código y contraseña, y si coinciden con dbo.users devuelve
        SOLO codigo, nombre y correo. Nunca devuelve la contraseña.
        Rechaza contraseñas vacías.
     2. Da a pg2_app permiso SOLO para ejecutar ese procedimiento.
        pg2_app sigue sin poder leer la columna password.

   Mayúsculas: la columna password usa la intercalación CI (no distingue
   mayúsculas), igual que el inicio de sesión de 360. Aquí se compara
   DISTINGUIENDO mayúsculas ("Abc" <> "abc"), que es más seguro. Si se prefiere
   el mismo comportamiento que 360, cambiar Latin1_General_CS_AS por
   SQL_Latin1_General_CP1_CI_AS en la línea marcada con <<<.

   Para deshacer:
     USE [MASTERAUTO];
     DROP PROCEDURE IF EXISTS dbo.pg2_validar_usuario;
   ========================================================================== */

USE [MASTERAUTO];
GO

CREATE OR ALTER PROCEDURE dbo.pg2_validar_usuario
    @codigo   NVARCHAR(50),
    @password NVARCHAR(50)
AS
BEGIN
    SET NOCOUNT ON;

    IF @codigo IS NULL OR @password IS NULL
       OR LEN(LTRIM(RTRIM(@codigo))) = 0 OR LEN(@password) = 0
        RETURN;

    SELECT TOP (1)
           u.codigo,
           u.nombre,
           u.correo
    FROM dbo.users AS u
    WHERE u.codigo = LTRIM(RTRIM(@codigo))
      AND u.password IS NOT NULL
      AND LEN(u.password) > 0
      AND u.password COLLATE Latin1_General_CS_AS = @password COLLATE Latin1_General_CS_AS;   -- <<<
END
GO

GRANT EXECUTE ON dbo.pg2_validar_usuario TO [pg2_app];
GO

/* ---------------------------------------------------------------------------
   Verificación (debe mostrar: puede_ejecutar = 1, puede_leer_password = 0,
   y una consulta sin filas para un usuario inexistente).
   --------------------------------------------------------------------------- */
EXECUTE AS USER = 'pg2_app';
SELECT
    HAS_PERMS_BY_NAME('dbo.pg2_validar_usuario', 'OBJECT', 'EXECUTE')          AS puede_ejecutar,
    HAS_PERMS_BY_NAME('dbo.users', 'OBJECT', 'SELECT', 'password', 'COLUMN')   AS puede_leer_password;
EXEC dbo.pg2_validar_usuario N'__no_existe__', N'x';
REVERT;
GO
