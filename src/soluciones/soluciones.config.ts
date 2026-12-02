import { BadRequestException } from '@nestjs/common';
import type { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';
import { diskStorage } from 'multer';
import { extname } from 'path';
import { existsSync, mkdirSync } from 'fs';

export const CARPETA_SOLUCIONES = './uploads/soluciones';

if (!existsSync(CARPETA_SOLUCIONES)) {
  mkdirSync(CARPETA_SOLUCIONES, { recursive: true });
}

const TIPOS_PERMITIDOS = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
];

/*
 * Un documento por solución, hasta 20 MB:
 * PDF, Word, Excel o PowerPoint.
 */
export const opcionesDocumentoSolucion: MulterOptions = {
  storage: diskStorage({
    destination: (_req, _file, callback) => {
      callback(null, CARPETA_SOLUCIONES);
    },
    filename: (_req, file, callback) => {
      const extension = extname(file.originalname).toLowerCase();
      callback(
        null,
        `${Date.now()}-${Math.round(Math.random() * 1000000000)}${extension}`,
      );
    },
  }),
  limits: {
    fileSize: 20 * 1024 * 1024,
    files: 1,
    /* El HTML del editor puede incluir imágenes. */
    fieldSize: 25 * 1024 * 1024,
  },
  fileFilter: (_req, file, callback) => {
    if (!TIPOS_PERMITIDOS.includes(file.mimetype)) {
      return callback(
        new BadRequestException(
          'Formato no permitido. Use PDF, Word, Excel o PowerPoint.',
        ),
        false,
      );
    }
    callback(null, true);
  },
};
