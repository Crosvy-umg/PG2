/* ============================================================================
   Portal de Tickets – carpetas de soluciones (diciembre 2026)
   ----------------------------------------------------------------------------
   Base: PORTAL_TICKETS. Se puede ejecutar más de una vez.

   Las soluciones se pueden ordenar en carpetas (un nivel). Una solución sin
   carpeta queda en la raíz ("Sin carpeta").
   ========================================================================== */

USE [PORTAL_TICKETS];
GO

IF OBJECT_ID('dbo.carpetas_soluciones', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.carpetas_soluciones (
        idCarpeta          INT IDENTITY(1,1) NOT NULL,
        nombre             NVARCHAR(100)     NOT NULL,
        descripcion        NVARCHAR(500)     NULL,
        color              NVARCHAR(7)       NULL,
        idUsuario          INT               NULL,
        fechaCreacion      DATETIME2(6)      NOT NULL CONSTRAINT DF_carpetas_soluciones_fechaCreacion DEFAULT (SYSDATETIME()),
        fechaActualizacion DATETIME2(6)      NOT NULL CONSTRAINT DF_carpetas_soluciones_fechaActualizacion DEFAULT (SYSDATETIME()),
        CONSTRAINT PK_carpetas_soluciones PRIMARY KEY (idCarpeta),
        CONSTRAINT UQ_carpetas_soluciones_nombre UNIQUE (nombre),
        CONSTRAINT FK_carpetas_soluciones_usuario FOREIGN KEY (idUsuario) REFERENCES dbo.usuarios(id)
    );
END
GO

IF COL_LENGTH('dbo.soluciones', 'idCarpeta') IS NULL
    ALTER TABLE dbo.soluciones ADD idCarpeta INT NULL
        CONSTRAINT FK_soluciones_carpeta REFERENCES dbo.carpetas_soluciones(idCarpeta);
GO
