-- Área a la que pertenece cada usuario (para soluciones visibles solo a su área).
ALTER TABLE usuarios
  ADD COLUMN idArea INT NULL AFTER idRol,
  ADD CONSTRAINT fk_usuarios_area FOREIGN KEY (idArea) REFERENCES areas (idArea);
