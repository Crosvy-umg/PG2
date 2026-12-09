/* ============================================================================
   Portal de Tickets – reglas de atención (diciembre 2026)
   ----------------------------------------------------------------------------
   Base: PORTAL_TICKETS. Se puede ejecutar más de una vez.

   1. Categorías: prioridad (urgencia) y técnico responsable por categoría.
      Las subcategorías heredan de su categoría principal.
   2. Estados: estados de espera que pausan el tiempo de atención, estados del
      sistema protegidos, y estados nuevos administrables.
   3. Tickets: control del tiempo hábil (pausas y escalamiento a Urgente).
   4. Datos: técnicos y urgencia por categoría, áreas y categorías en desuso.
   ========================================================================== */

USE [PORTAL_TICKETS];
GO

/* ---------------------------------------------------------------- 1. categorías */
IF COL_LENGTH('dbo.categorias', 'idPrioridad') IS NULL
    ALTER TABLE dbo.categorias ADD idPrioridad INT NULL
        CONSTRAINT FK_categorias_prioridad REFERENCES dbo.prioridades(idPrioridad);
IF COL_LENGTH('dbo.categorias', 'idTecnico') IS NULL
    ALTER TABLE dbo.categorias ADD idTecnico INT NULL
        CONSTRAINT FK_categorias_tecnico REFERENCES dbo.usuarios(id);
GO

/* ---------------------------------------------------------------- 2. estados */
IF COL_LENGTH('dbo.estados', 'pausaSla') IS NULL
    ALTER TABLE dbo.estados ADD pausaSla BIT NOT NULL CONSTRAINT DF_estados_pausaSla DEFAULT 0;
IF COL_LENGTH('dbo.estados', 'sistema') IS NULL
    ALTER TABLE dbo.estados ADD sistema BIT NOT NULL CONSTRAINT DF_estados_sistema DEFAULT 0;
IF COL_LENGTH('dbo.estados', 'activo') IS NULL
    ALTER TABLE dbo.estados ADD activo BIT NOT NULL CONSTRAINT DF_estados_activo DEFAULT 1;
IF COL_LENGTH('dbo.estados', 'orden') IS NULL
    ALTER TABLE dbo.estados ADD orden INT NOT NULL CONSTRAINT DF_estados_orden DEFAULT 0;
IF COL_LENGTH('dbo.estados', 'color') IS NULL
    ALTER TABLE dbo.estados ADD color NVARCHAR(20) NULL;
GO

/* Los 6 estados base los usa la lógica de la plataforma: no se borran ni renombran. */
UPDATE dbo.estados SET sistema = 1, orden = idEstado * 10 WHERE idEstado BETWEEN 1 AND 6;
UPDATE dbo.estados SET color = '#2563eb' WHERE idEstado = 1 AND color IS NULL;
UPDATE dbo.estados SET color = '#ea580c' WHERE idEstado = 2 AND color IS NULL;
UPDATE dbo.estados SET color = '#059669' WHERE idEstado = 3 AND color IS NULL;
UPDATE dbo.estados SET color = '#d97706' WHERE idEstado = 4 AND color IS NULL;
UPDATE dbo.estados SET color = '#db2777' WHERE idEstado = 5 AND color IS NULL;
UPDATE dbo.estados SET color = '#15803d' WHERE idEstado = 6 AND color IS NULL;

IF NOT EXISTS (SELECT 1 FROM dbo.estados WHERE nombre = N'Esperando respuesta del usuario')
    INSERT INTO dbo.estados (nombre, pausaSla, sistema, activo, orden, color)
    VALUES (N'Esperando respuesta del usuario', 1, 0, 1, 45, '#7c3aed');
IF NOT EXISTS (SELECT 1 FROM dbo.estados WHERE nombre = N'Esperando respuesta del proveedor')
    INSERT INTO dbo.estados (nombre, pausaSla, sistema, activo, orden, color)
    VALUES (N'Esperando respuesta del proveedor', 1, 0, 1, 46, '#0891b2');
GO

/* ---------------------------------------------------------------- 3. tickets */
IF COL_LENGTH('dbo.tickets', 'minutosPausa') IS NULL
    ALTER TABLE dbo.tickets ADD minutosPausa INT NOT NULL CONSTRAINT DF_tickets_minutosPausa DEFAULT 0;
IF COL_LENGTH('dbo.tickets', 'inicioPausa') IS NULL
    ALTER TABLE dbo.tickets ADD inicioPausa DATETIME NULL;
IF COL_LENGTH('dbo.tickets', 'fechaEscalado') IS NULL
    ALTER TABLE dbo.tickets ADD fechaEscalado DATETIME NULL;
GO

/* ---------------------------------------------------------------- 4. datos */

/* Categoría de prueba sin tickets. */
DELETE c FROM dbo.categorias c
WHERE c.nombre = N'Categoria_Prueba_Admin'
  AND NOT EXISTS (SELECT 1 FROM dbo.tickets t WHERE t.idCategoria = c.idCategoria)
  AND NOT EXISTS (SELECT 1 FROM dbo.categorias h WHERE h.idCategoriaPadre = c.idCategoria)
  AND NOT EXISTS (SELECT 1 FROM dbo.soluciones s WHERE s.idCategoria = c.idCategoria);

/* Mercadeo ya no se usa (se desactiva: conserva el historial). */
UPDATE dbo.areas SET activo = 0 WHERE nombre = N'Mercadeo';

/* Créditos y Cobros: solo queda Cajas. */
UPDATE c SET activo = 0
FROM dbo.categorias c
JOIN dbo.areas a ON a.idArea = c.idArea
WHERE a.nombre = N'Créditos y Cobros'
  AND (c.nombre IN (N'Créditos', N'Cobros')
       OR c.idCategoriaPadre IN (SELECT idCategoria FROM dbo.categorias
                                 WHERE nombre IN (N'Créditos', N'Cobros') AND idArea = a.idArea));

/* Urgencia por categoría: Urgente para las indicadas, Media para el resto. */
DECLARE @media INT = (SELECT idPrioridad FROM dbo.prioridades WHERE nombre = N'Media');
DECLARE @urgente INT = (SELECT idPrioridad FROM dbo.prioridades WHERE nombre = N'Urgente');

UPDATE dbo.categorias SET idPrioridad = @media
WHERE idCategoriaPadre IS NULL AND idPrioridad IS NULL;

UPDATE c SET idPrioridad = @urgente
FROM dbo.categorias c JOIN dbo.areas a ON a.idArea = c.idArea
WHERE a.nombre = N'IT' AND c.idCategoriaPadre IS NULL
  AND c.nombre IN (N'Catalogo Digital', N'Correo electrónico', N'Firewall', N'R1',
                   N'Sales Force', N'Sap', N'Tiendas');

/* Técnico responsable (autoasignación) por categoría de IT. */
UPDATE c SET idTecnico = u.id
FROM dbo.categorias c
JOIN dbo.areas a ON a.idArea = c.idArea AND a.nombre = N'IT'
JOIN (VALUES
        (N'Firewall', N'crosvy.zabala'), (N'Planta Telefónica', N'crosvy.zabala'),
        (N'Pricing', N'crosvy.zabala'), (N'Seguridad', N'crosvy.zabala'),
        (N'Catalogo Digital', N'justin.zacarias'), (N'Desarrollo', N'justin.zacarias'),
        (N'Sales Force', N'justin.zacarias'),
        (N'Impresoras', N'tito.gomez'), (N'R1', N'tito.gomez'),
        (N'Sistema Contraseñas', N'tito.gomez'), (N'Software', N'tito.gomez'),
        (N'Tiendas', N'tito.gomez'),
        (N'Sap', N'edy.canel'),
        (N'Camaras', N'carlos.carrillo'), (N'Correo electrónico', N'carlos.carrillo'),
        (N'Hardware', N'carlos.carrillo'), (N'Red', N'carlos.carrillo'),
        (N'Sistema Operativo', N'carlos.carrillo')
     ) AS m(categoria, usuario) ON m.categoria = c.nombre
JOIN dbo.usuarios u ON u.usuario = m.usuario
WHERE c.idCategoriaPadre IS NULL AND c.idTecnico IS NULL;
GO
