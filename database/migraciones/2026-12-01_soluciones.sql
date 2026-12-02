-- Base de soluciones: documentos (PDF, Word...) que resuelven
-- problemas frecuentes, organizados por área y categoría.
-- Ejecutar una sola vez sobre la base pg2.

SET NAMES utf8mb4;

CREATE TABLE soluciones (
  idSolucion INT NOT NULL AUTO_INCREMENT,
  titulo VARCHAR(150) NOT NULL,
  descripcion TEXT NULL,
  idArea INT NOT NULL,
  idCategoria INT NULL,
  nombreOriginal VARCHAR(255) NOT NULL,
  nombreArchivo VARCHAR(255) NOT NULL,
  tipoMime VARCHAR(150) NOT NULL,
  tamano INT NOT NULL,
  ruta VARCHAR(500) NOT NULL,
  publica TINYINT NOT NULL DEFAULT 1,
  activo TINYINT NOT NULL DEFAULT 1,
  descargas INT NOT NULL DEFAULT 0,
  idUsuario INT NULL,
  fechaCreacion DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  fechaActualizacion DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (idSolucion),
  KEY IX_soluciones_area (idArea),
  KEY IX_soluciones_categoria (idCategoria),
  CONSTRAINT FK_soluciones_area FOREIGN KEY (idArea) REFERENCES areas (idArea),
  CONSTRAINT FK_soluciones_categoria FOREIGN KEY (idCategoria) REFERENCES categorias (idCategoria),
  CONSTRAINT FK_soluciones_usuario FOREIGN KEY (idUsuario) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
