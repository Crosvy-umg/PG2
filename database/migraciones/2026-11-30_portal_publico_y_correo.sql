-- Portal público de soporte, correo de usuarios y notificaciones por correo.
-- Ejecutar una sola vez sobre la base pg2.

-- 1. Correo electrónico de los usuarios de la plataforma.
ALTER TABLE usuarios
  ADD COLUMN correo VARCHAR(150) NULL AFTER usuario;

-- 2. Tickets creados desde el formulario público (sin cuenta).
ALTER TABLE tickets
  MODIFY idSolicitante INT NULL,
  ADD COLUMN correoSolicitante VARCHAR(150) NULL AFTER idSolicitante,
  ADD COLUMN origen VARCHAR(20) NOT NULL DEFAULT 'Plataforma' AFTER correoSolicitante,
  ADD COLUMN tokenPublico VARCHAR(64) NULL AFTER origen,
  ADD UNIQUE KEY UQ_tickets_tokenPublico (tokenPublico);

-- 3. La bitácora y los adjuntos pueden venir del solicitante externo (sin usuario).
ALTER TABLE bitacora_tickets
  MODIFY idUsuario INT NULL,
  MODIFY detalle TEXT NULL;

ALTER TABLE ticket_adjuntos
  MODIFY idUsuario INT NULL;

-- 4. Usuarios existentes que ya usan su correo como nombre de usuario.
UPDATE usuarios
   SET correo = usuario
 WHERE correo IS NULL
   AND usuario LIKE '%@%.%';
