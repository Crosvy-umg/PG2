-- Soluciones creadas con el editor del sitio:
-- se guarda el contenido para poder verlo y editarlo después.
-- Ejecutar una sola vez sobre la base pg2.

ALTER TABLE soluciones
  ADD COLUMN origen VARCHAR(20) NOT NULL DEFAULT 'Archivo' AFTER descripcion,
  ADD COLUMN contenidoHtml LONGTEXT NULL AFTER origen;
