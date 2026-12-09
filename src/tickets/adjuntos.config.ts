import { BadRequestException } from '@nestjs/common';
import type { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';
import { diskStorage } from 'multer';
import { extname } from 'path';
import { existsSync, mkdirSync } from 'fs';

/*
 * Carpeta de los archivos adjuntos de los tickets.
 * ADJUNTOS_CARPETA en el .env la cambia; por defecto C:\FOTOS\DEPOSITOS.
 * Los archivos se guardan con el prefijo TICKET_ para distinguirlos.
 */
export const CARPETA_ADJUNTOS =
  process.env.ADJUNTOS_CARPETA?.trim() || 'C:/FOTOS/DEPOSITOS';

if (!existsSync(CARPETA_ADJUNTOS)) {
  mkdirSync(CARPETA_ADJUNTOS, { recursive: true });
}

export const MAX_ADJUNTOS = 5;

const TIPOS_PERMITIDOS = [
  'image/jpeg',
  'image/png',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
];

/*
 * Configuración común de carga de archivos:
 * máximo 5 archivos de 10 MB (imágenes, PDF, Word y Excel).
 */
export const opcionesAdjuntos: MulterOptions = {
  storage: diskStorage({
    destination: (_req, _file, callback) => {
      callback(null, CARPETA_ADJUNTOS);
    },
    filename: (_req, file, callback) => {
      const extension = extname(file.originalname).toLowerCase();
      callback(
        null,
        `TICKET_${Date.now()}-${Math.round(Math.random() * 1000000000)}${extension}`,
      );
    },
  }),
  limits: {
    fileSize: 10 * 1024 * 1024,
    files: MAX_ADJUNTOS,
  },
  fileFilter: (_req, file, callback) => {
    if (!TIPOS_PERMITIDOS.includes(file.mimetype)) {
      return callback(
        new BadRequestException(
          'Tipo de archivo no permitido. Use imágenes JPG/PNG, PDF, Word o Excel.',
        ),
        false,
      );
    }
    callback(null, true);
  },
};
