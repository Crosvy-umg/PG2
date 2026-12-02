/*
 * Portal de Tickets – tablas en SQL Server (base PORTAL_TICKETS)
 *
 * Equivalente exacto del esquema MySQL actual (12 tablas).
 * Lo puede ejecutar TI o el propio login pg2_app (tiene db_ddladmin).
 *
 * Conversión de tipos MySQL -> SQL Server:
 *   int AUTO_INCREMENT      -> INT IDENTITY(1,1)
 *   varchar(n) utf8mb4      -> NVARCHAR(n)        (acentos, ñ y emojis)
 *   text / longtext         -> NVARCHAR(MAX)
 *   tinyint (booleano)      -> BIT
 *   datetime(6)             -> DATETIME2(6)  DEFAULT SYSDATETIME()
 *   datetime                -> DATETIME2(0)
 *   ON UPDATE CURRENT_TIMESTAMP -> lo hace la aplicación (@UpdateDateColumn)
 *
 * Diferencia importante: en SQL Server un UNIQUE permite un solo NULL.
 * tickets.tokenPublico es NULL en todos los tickets creados desde la
 * plataforma, por eso se usa un índice único filtrado.
 */

USE [PORTAL_TICKETS];
GO

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

/* ---------- Catálogos ---------- */

CREATE TABLE [dbo].[roles] (
    [idRol]   INT IDENTITY(1,1) NOT NULL,
    [nombre]  NVARCHAR(50)      NOT NULL,
    CONSTRAINT [PK_roles] PRIMARY KEY ([idRol]),
    CONSTRAINT [UQ_roles_nombre] UNIQUE ([nombre])
);

CREATE TABLE [dbo].[areas] (
    [idArea]      INT IDENTITY(1,1) NOT NULL,
    [nombre]      NVARCHAR(100)     NOT NULL,
    [descripcion] NVARCHAR(255)     NULL,
    [activo]      BIT               NOT NULL CONSTRAINT [DF_areas_activo] DEFAULT (1),
    [orden]       INT               NOT NULL CONSTRAINT [DF_areas_orden]  DEFAULT (0),
    CONSTRAINT [PK_areas] PRIMARY KEY ([idArea]),
    CONSTRAINT [UQ_areas_nombre] UNIQUE ([nombre])
);

CREATE TABLE [dbo].[estados] (
    [idEstado] INT IDENTITY(1,1) NOT NULL,
    [nombre]   NVARCHAR(50)      NOT NULL,
    CONSTRAINT [PK_estados] PRIMARY KEY ([idEstado]),
    CONSTRAINT [UQ_estados_nombre] UNIQUE ([nombre])
);

CREATE TABLE [dbo].[prioridades] (
    [idPrioridad] INT IDENTITY(1,1) NOT NULL,
    [nombre]      NVARCHAR(50)      NOT NULL,
    [nivel]       INT               NOT NULL,
    [activo]      BIT               NOT NULL CONSTRAINT [DF_prioridades_activo] DEFAULT (1),
    CONSTRAINT [PK_prioridades] PRIMARY KEY ([idPrioridad]),
    CONSTRAINT [UQ_prioridades_nombre] UNIQUE ([nombre]),
    CONSTRAINT [UQ_prioridades_nivel]  UNIQUE ([nivel])
);
GO

/* ---------- Usuarios ---------- */

CREATE TABLE [dbo].[usuarios] (
    [id]            INT IDENTITY(1,1) NOT NULL,
    [usuario]       NVARCHAR(100)     NOT NULL,
    [correo]        NVARCHAR(150)     NULL,
    [contrasenia]   NVARCHAR(255)     NOT NULL,
    [activo]        BIT               NOT NULL CONSTRAINT [DF_usuarios_activo] DEFAULT (1),
    [fechaCreacion] DATETIME2(6)      NOT NULL CONSTRAINT [DF_usuarios_fechaCreacion] DEFAULT (SYSDATETIME()),
    [idRol]         INT               NULL,
    [idArea]        INT               NULL,
    [codigoMasterauto] NVARCHAR(50)   NULL,   -- usuario de Comercial 360 (MASTERAUTO.users.codigo)
    CONSTRAINT [PK_usuarios] PRIMARY KEY ([id]),
    CONSTRAINT [UQ_usuarios_usuario] UNIQUE ([usuario]),
    CONSTRAINT [FK_usuarios_rol]  FOREIGN KEY ([idRol])  REFERENCES [dbo].[roles] ([idRol]),
    CONSTRAINT [FK_usuarios_area] FOREIGN KEY ([idArea]) REFERENCES [dbo].[areas] ([idArea])
);
CREATE INDEX [IX_usuarios_rol]  ON [dbo].[usuarios] ([idRol]);
CREATE UNIQUE INDEX [UQ_usuarios_codigoMasterauto] ON [dbo].[usuarios] ([codigoMasterauto]) WHERE [codigoMasterauto] IS NOT NULL;
CREATE INDEX [IX_usuarios_area] ON [dbo].[usuarios] ([idArea]);
GO

/* ---------- Categorías (con subcategorías) ---------- */

CREATE TABLE [dbo].[categorias] (
    [idCategoria]      INT IDENTITY(1,1) NOT NULL,
    [idArea]           INT               NOT NULL,
    [idCategoriaPadre] INT               NULL,
    [nombre]           NVARCHAR(100)     NOT NULL,
    [descripcion]      NVARCHAR(255)     NULL,
    [activo]           BIT               NOT NULL CONSTRAINT [DF_categorias_activo] DEFAULT (1),
    [orden]            INT               NOT NULL CONSTRAINT [DF_categorias_orden]  DEFAULT (0),
    CONSTRAINT [PK_categorias] PRIMARY KEY ([idCategoria]),
    CONSTRAINT [FK_categorias_area]  FOREIGN KEY ([idArea])           REFERENCES [dbo].[areas] ([idArea]),
    CONSTRAINT [FK_categorias_padre] FOREIGN KEY ([idCategoriaPadre]) REFERENCES [dbo].[categorias] ([idCategoria])
);
CREATE INDEX [IX_categorias_area]  ON [dbo].[categorias] ([idArea]);
CREATE INDEX [IX_categorias_padre] ON [dbo].[categorias] ([idCategoriaPadre]);
GO

/* ---------- Tickets ---------- */

CREATE TABLE [dbo].[tickets] (
    [idTicket]           INT IDENTITY(1,1) NOT NULL,
    [codigo]             NVARCHAR(20)      NOT NULL,
    [titulo]             NVARCHAR(150)     NOT NULL,
    [descripcion]        NVARCHAR(MAX)     NOT NULL,
    [impacto]            NVARCHAR(50)      NOT NULL,
    [urgencia]           NVARCHAR(50)      NOT NULL,
    [fechaCreacion]      DATETIME2(6)      NOT NULL CONSTRAINT [DF_tickets_fechaCreacion]      DEFAULT (SYSDATETIME()),
    [fechaActualizacion] DATETIME2(6)      NOT NULL CONSTRAINT [DF_tickets_fechaActualizacion] DEFAULT (SYSDATETIME()),
    [fechaCierre]        DATETIME2(0)      NULL,
    [idSolicitante]      INT               NULL,
    [correoSolicitante]  NVARCHAR(150)     NULL,
    [origen]             NVARCHAR(20)      NOT NULL CONSTRAINT [DF_tickets_origen] DEFAULT (N'Plataforma'),
    [tokenPublico]       NVARCHAR(64)      NULL,
    [idTecnico]          INT               NULL,
    [idCategoria]        INT               NOT NULL,
    [idArea]             INT               NOT NULL,
    [idPrioridad]        INT               NULL,
    [idEstado]           INT               NOT NULL,
    [resolucion]         NVARCHAR(MAX)     NULL,
    [fechaResolucion]    DATETIME2(0)      NULL,
    CONSTRAINT [PK_tickets] PRIMARY KEY ([idTicket]),
    CONSTRAINT [UQ_tickets_codigo] UNIQUE ([codigo]),
    CONSTRAINT [FK_tickets_solicitante] FOREIGN KEY ([idSolicitante]) REFERENCES [dbo].[usuarios]    ([id]),
    CONSTRAINT [FK_tickets_tecnico]     FOREIGN KEY ([idTecnico])     REFERENCES [dbo].[usuarios]    ([id]),
    CONSTRAINT [FK_tickets_categoria]   FOREIGN KEY ([idCategoria])   REFERENCES [dbo].[categorias]  ([idCategoria]),
    CONSTRAINT [FK_tickets_area]        FOREIGN KEY ([idArea])        REFERENCES [dbo].[areas]       ([idArea]),
    CONSTRAINT [FK_tickets_prioridad]   FOREIGN KEY ([idPrioridad])   REFERENCES [dbo].[prioridades] ([idPrioridad]),
    CONSTRAINT [FK_tickets_estado]      FOREIGN KEY ([idEstado])      REFERENCES [dbo].[estados]     ([idEstado])
);
CREATE UNIQUE INDEX [UQ_tickets_tokenPublico] ON [dbo].[tickets] ([tokenPublico]) WHERE [tokenPublico] IS NOT NULL;
CREATE INDEX [IX_tickets_solicitante] ON [dbo].[tickets] ([idSolicitante]);
CREATE INDEX [IX_tickets_tecnico]     ON [dbo].[tickets] ([idTecnico]);
CREATE INDEX [IX_tickets_categoria]   ON [dbo].[tickets] ([idCategoria]);
CREATE INDEX [IX_tickets_area]        ON [dbo].[tickets] ([idArea]);
CREATE INDEX [IX_tickets_prioridad]   ON [dbo].[tickets] ([idPrioridad]);
CREATE INDEX [IX_tickets_estado]      ON [dbo].[tickets] ([idEstado]);
GO

/* ---------- Seguimiento del ticket ---------- */

CREATE TABLE [dbo].[bitacora_tickets] (
    [idBitacora] INT IDENTITY(1,1) NOT NULL,
    [idTicket]   INT               NOT NULL,
    [idUsuario]  INT               NULL,
    [accion]     NVARCHAR(100)     NOT NULL,
    [detalle]    NVARCHAR(MAX)     NULL,
    [fecha]      DATETIME2(6)      NOT NULL CONSTRAINT [DF_bitacora_fecha] DEFAULT (SYSDATETIME()),
    CONSTRAINT [PK_bitacora_tickets] PRIMARY KEY ([idBitacora]),
    CONSTRAINT [FK_bitacora_ticket]  FOREIGN KEY ([idTicket])  REFERENCES [dbo].[tickets]  ([idTicket]),
    CONSTRAINT [FK_bitacora_usuario] FOREIGN KEY ([idUsuario]) REFERENCES [dbo].[usuarios] ([id])
);
CREATE INDEX [IX_bitacora_ticket]  ON [dbo].[bitacora_tickets] ([idTicket]);
CREATE INDEX [IX_bitacora_usuario] ON [dbo].[bitacora_tickets] ([idUsuario]);

CREATE TABLE [dbo].[comentarios] (
    [idComentario]  INT IDENTITY(1,1) NOT NULL,
    [idTicket]      INT               NOT NULL,
    [idUsuario]     INT               NOT NULL,
    [mensaje]       NVARCHAR(MAX)     NOT NULL,
    [fechaCreacion] DATETIME2(6)      NOT NULL CONSTRAINT [DF_comentarios_fechaCreacion] DEFAULT (SYSDATETIME()),
    CONSTRAINT [PK_comentarios] PRIMARY KEY ([idComentario]),
    CONSTRAINT [FK_comentarios_ticket]  FOREIGN KEY ([idTicket])  REFERENCES [dbo].[tickets]  ([idTicket]) ON DELETE CASCADE,
    CONSTRAINT [FK_comentarios_usuario] FOREIGN KEY ([idUsuario]) REFERENCES [dbo].[usuarios] ([id])
);
CREATE INDEX [IX_comentarios_ticket]  ON [dbo].[comentarios] ([idTicket]);
CREATE INDEX [IX_comentarios_usuario] ON [dbo].[comentarios] ([idUsuario]);

CREATE TABLE [dbo].[ticket_adjuntos] (
    [idAdjunto]      INT IDENTITY(1,1) NOT NULL,
    [idTicket]       INT               NOT NULL,
    [nombreOriginal] NVARCHAR(255)     NOT NULL,
    [nombreArchivo]  NVARCHAR(255)     NOT NULL,
    [tipoMime]       NVARCHAR(150)     NOT NULL,
    [tamano]         INT               NOT NULL,
    [ruta]           NVARCHAR(500)     NOT NULL,
    [idUsuario]      INT               NULL,
    [fechaCreacion]  DATETIME2(6)      NOT NULL CONSTRAINT [DF_adjuntos_fechaCreacion] DEFAULT (SYSDATETIME()),
    CONSTRAINT [PK_ticket_adjuntos] PRIMARY KEY ([idAdjunto]),
    CONSTRAINT [FK_ticket_adjuntos_ticket]  FOREIGN KEY ([idTicket])  REFERENCES [dbo].[tickets]  ([idTicket]) ON DELETE CASCADE,
    CONSTRAINT [FK_ticket_adjuntos_usuario] FOREIGN KEY ([idUsuario]) REFERENCES [dbo].[usuarios] ([id])
);
CREATE INDEX [IX_ticket_adjuntos_ticket]  ON [dbo].[ticket_adjuntos] ([idTicket]);
CREATE INDEX [IX_ticket_adjuntos_usuario] ON [dbo].[ticket_adjuntos] ([idUsuario]);

CREATE TABLE [dbo].[notificaciones] (
    [idNotificacion] INT IDENTITY(1,1) NOT NULL,
    [idUsuario]      INT               NOT NULL,
    [idTicket]       INT               NULL,
    [titulo]         NVARCHAR(150)     NOT NULL,
    [mensaje]        NVARCHAR(MAX)     NOT NULL,
    [leida]          BIT               NOT NULL CONSTRAINT [DF_notificaciones_leida] DEFAULT (0),
    [fechaCreacion]  DATETIME2(6)      NOT NULL CONSTRAINT [DF_notificaciones_fechaCreacion] DEFAULT (SYSDATETIME()),
    CONSTRAINT [PK_notificaciones] PRIMARY KEY ([idNotificacion]),
    CONSTRAINT [FK_notificaciones_usuario] FOREIGN KEY ([idUsuario]) REFERENCES [dbo].[usuarios] ([id]),
    CONSTRAINT [FK_notificaciones_ticket]  FOREIGN KEY ([idTicket])  REFERENCES [dbo].[tickets]  ([idTicket]) ON DELETE CASCADE
);
CREATE INDEX [IX_notificaciones_usuario] ON [dbo].[notificaciones] ([idUsuario], [leida]);
CREATE INDEX [IX_notificaciones_ticket]  ON [dbo].[notificaciones] ([idTicket]);
GO

/* ---------- Base de conocimiento ---------- */

CREATE TABLE [dbo].[soluciones] (
    [idSolucion]         INT IDENTITY(1,1) NOT NULL,
    [titulo]             NVARCHAR(150)     NOT NULL,
    [descripcion]        NVARCHAR(MAX)     NULL,
    [origen]             NVARCHAR(20)      NOT NULL CONSTRAINT [DF_soluciones_origen] DEFAULT (N'Archivo'),
    [contenidoHtml]      NVARCHAR(MAX)     NULL,
    [idArea]             INT               NOT NULL,
    [idCategoria]        INT               NULL,
    [nombreOriginal]     NVARCHAR(255)     NOT NULL,
    [nombreArchivo]      NVARCHAR(255)     NOT NULL,
    [tipoMime]           NVARCHAR(150)     NOT NULL,
    [tamano]             INT               NOT NULL,
    [ruta]               NVARCHAR(500)     NOT NULL,
    [publica]            BIT               NOT NULL CONSTRAINT [DF_soluciones_publica]   DEFAULT (1),
    [activo]             BIT               NOT NULL CONSTRAINT [DF_soluciones_activo]    DEFAULT (1),
    [descargas]          INT               NOT NULL CONSTRAINT [DF_soluciones_descargas] DEFAULT (0),
    [idUsuario]          INT               NULL,
    [fechaCreacion]      DATETIME2(6)      NOT NULL CONSTRAINT [DF_soluciones_fechaCreacion]      DEFAULT (SYSDATETIME()),
    [fechaActualizacion] DATETIME2(6)      NOT NULL CONSTRAINT [DF_soluciones_fechaActualizacion] DEFAULT (SYSDATETIME()),
    CONSTRAINT [PK_soluciones] PRIMARY KEY ([idSolucion]),
    CONSTRAINT [FK_soluciones_area]      FOREIGN KEY ([idArea])      REFERENCES [dbo].[areas]      ([idArea]),
    CONSTRAINT [FK_soluciones_categoria] FOREIGN KEY ([idCategoria]) REFERENCES [dbo].[categorias] ([idCategoria]),
    CONSTRAINT [FK_soluciones_usuario]   FOREIGN KEY ([idUsuario])   REFERENCES [dbo].[usuarios]   ([id])
);
CREATE INDEX [IX_soluciones_area]      ON [dbo].[soluciones] ([idArea]);
CREATE INDEX [IX_soluciones_categoria] ON [dbo].[soluciones] ([idCategoria]);
CREATE INDEX [IX_soluciones_usuario]   ON [dbo].[soluciones] ([idUsuario]);
GO

/* ---------- Comprobación: deben aparecer 12 tablas ---------- */
SELECT COUNT(*) AS tablas_creadas FROM sys.tables WHERE schema_id = SCHEMA_ID(N'dbo');
GO
