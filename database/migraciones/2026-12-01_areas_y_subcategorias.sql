-- Áreas de servicio y categorías jerárquicas.
--   Área (IT, Mantenimiento, Créditos y Cobros, Mercadeo)
--     └─ Categoría
--          └─ Subcategoría (opcional, p. ej. Créditos › Apertura de código nuevo)
-- Ejecutar una sola vez sobre la base pg2.

SET NAMES utf8mb4;

-- 1. Tabla de áreas.
CREATE TABLE areas (
  idArea INT NOT NULL AUTO_INCREMENT,
  nombre VARCHAR(100) NOT NULL,
  descripcion VARCHAR(255) NULL,
  activo TINYINT NOT NULL DEFAULT 1,
  orden INT NOT NULL DEFAULT 0,
  PRIMARY KEY (idArea),
  UNIQUE KEY UQ_areas_nombre (nombre)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO areas (idArea, nombre, descripcion, orden) VALUES
  (1, 'IT', 'Tecnología de la información', 1),
  (2, 'Mantenimiento', 'Mobiliario, equipo e inmuebles', 2),
  (3, 'Créditos y Cobros', 'Créditos, cobros y cajas', 3),
  (4, 'Mercadeo', 'Material publicitario y comunicación', 4);

-- 2. Categorías: pertenecen a un área y pueden tener una categoría padre.
ALTER TABLE categorias
  DROP INDEX IDX_ccdf6cd1a34ea90a7233325063,
  ADD COLUMN idArea INT NULL AFTER idCategoria,
  ADD COLUMN idCategoriaPadre INT NULL AFTER idArea,
  ADD COLUMN orden INT NOT NULL DEFAULT 0 AFTER activo;

-- Las categorías existentes son de IT.
UPDATE categorias SET idArea = 1 WHERE idArea IS NULL;

ALTER TABLE categorias
  MODIFY idArea INT NOT NULL,
  ADD KEY IX_categorias_area (idArea),
  ADD KEY IX_categorias_padre (idCategoriaPadre),
  ADD CONSTRAINT FK_categorias_area FOREIGN KEY (idArea) REFERENCES areas (idArea),
  ADD CONSTRAINT FK_categorias_padre FOREIGN KEY (idCategoriaPadre) REFERENCES categorias (idCategoria);

-- 3. Mantenimiento.
INSERT INTO categorias (idArea, idCategoriaPadre, nombre, activo, orden) VALUES
  (2, NULL, 'Mobiliario', 1, 1),
  (2, NULL, 'Equipo', 1, 2),
  (2, NULL, 'Inmueble', 1, 3);

-- 4. Créditos y Cobros: tres categorías con subcategorías.
INSERT INTO categorias (idArea, idCategoriaPadre, nombre, activo, orden) VALUES (3, NULL, 'Créditos', 1, 1);
SET @creditos = LAST_INSERT_ID();
INSERT INTO categorias (idArea, idCategoriaPadre, nombre, activo, orden) VALUES (3, NULL, 'Cobros', 1, 2);
SET @cobros = LAST_INSERT_ID();
INSERT INTO categorias (idArea, idCategoriaPadre, nombre, activo, orden) VALUES (3, NULL, 'Cajas', 1, 3);
SET @cajas = LAST_INSERT_ID();

INSERT INTO categorias (idArea, idCategoriaPadre, nombre, activo, orden) VALUES
  (3, @creditos, 'Apertura de código nuevo', 1, 1),
  (3, @creditos, 'Reconciliación de saldos', 1, 2),
  (3, @creditos, 'Solicitud de facturas PDF', 1, 3),
  (3, @creditos, 'Estado de cuenta PDF', 1, 4),
  (3, @creditos, 'Créditos express', 1, 5),
  (3, @creditos, 'Otros', 1, 99),

  (3, @cobros, 'Cambio de fecha de cheque', 1, 1),
  (3, @cobros, 'Retención de cheque posfechado', 1, 2),
  (3, @cobros, 'Solicitud de carta de cobro', 1, 3),
  (3, @cobros, 'Solicitud de contraseña de pago', 1, 4),
  (3, @cobros, 'Gestión de cobros', 1, 5),
  (3, @cobros, 'Cuenta por cobrar asignada a cobros', 1, 6),
  (3, @cobros, 'Otros', 1, 99),

  (3, @cajas, 'Liberación de facturas', 1, 1),
  (3, @cajas, 'Otros', 1, 99);

-- 5. Mercadeo.
INSERT INTO categorias (idArea, idCategoriaPadre, nombre, activo, orden) VALUES
  (4, NULL, 'Afiche', 1, 1),
  (4, NULL, 'Animación', 1, 2),
  (4, NULL, 'Anuncio de revista/prensa', 1, 3),
  (4, NULL, 'Banner web', 1, 4),
  (4, NULL, 'Branding de oficina', 1, 5),
  (4, NULL, 'Comunicado digital', 1, 6),
  (4, NULL, 'Bifoliar', 1, 7),
  (4, NULL, 'Trifoliar', 1, 8),
  (4, NULL, 'Logotipo', 1, 9),
  (4, NULL, 'Infografía', 1, 10),
  (4, NULL, 'Promocional', 1, 11),
  (4, NULL, 'Otros', 1, 99);

-- 6. Tickets: área de servicio (se toma de la categoría).
ALTER TABLE tickets
  ADD COLUMN idArea INT NULL AFTER idCategoria;

UPDATE tickets t
  JOIN categorias c ON c.idCategoria = t.idCategoria
   SET t.idArea = c.idArea
 WHERE t.idArea IS NULL;

ALTER TABLE tickets
  MODIFY idArea INT NOT NULL,
  ADD KEY IX_tickets_area (idArea),
  ADD CONSTRAINT FK_tickets_area FOREIGN KEY (idArea) REFERENCES areas (idArea);
