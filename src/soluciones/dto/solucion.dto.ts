import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  Matches,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

/*
 * Los formularios multipart envían todo como texto:
 * se convierten números y booleanos.
 */
const aBooleano = ({ value }: { value: unknown }) =>
  value === true || value === 'true' || value === '1' || value === 1
    ? true
    : value === false || value === 'false' || value === '0' || value === 0
      ? false
      : value;

const aNumeroONull = ({ value }: { value: unknown }) =>
  value === '' || value === null || value === undefined || value === 'null'
    ? null
    : Number(value);

export class CreateSolucionDto {
  @IsString()
  @IsNotEmpty({ message: 'El título es obligatorio' })
  @MaxLength(150)
  titulo: string;

  @IsOptional()
  @IsString()
  @MaxLength(3000)
  descripcion?: string;

  @Type(() => Number)
  @IsInt({ message: 'Seleccione el área' })
  @Min(1)
  idArea: number;

  @IsOptional()
  @Transform(aNumeroONull)
  @IsInt()
  @Min(1)
  idCategoria?: number | null;

  @IsOptional()
  @Transform(aNumeroONull)
  @IsInt()
  @Min(1)
  idCarpeta?: number | null;

  @IsOptional()
  @Transform(aBooleano)
  @IsBoolean()
  publica?: boolean;

  /* HTML del editor (solo documentos creados en el sitio). */
  @IsOptional()
  @IsString()
  @MaxLength(25 * 1024 * 1024)
  contenidoHtml?: string;
}

/*
 * Reemplazo del documento (nueva versión desde el editor
 * o un archivo nuevo). Los demás campos son opcionales.
 */
export class ReemplazarDocumentoDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  titulo?: string;

  @IsOptional()
  @IsString()
  @MaxLength(3000)
  descripcion?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  idArea?: number;

  @IsOptional()
  @Transform(aNumeroONull)
  @IsInt()
  @Min(1)
  idCategoria?: number | null;

  @IsOptional()
  @Transform(aNumeroONull)
  @IsInt()
  @Min(1)
  idCarpeta?: number | null;

  @IsOptional()
  @Transform(aBooleano)
  @IsBoolean()
  publica?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(25 * 1024 * 1024)
  contenidoHtml?: string;
}

export class UpdateSolucionDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  titulo?: string;

  @IsOptional()
  @IsString()
  @MaxLength(3000)
  descripcion?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  idArea?: number;

  @IsOptional()
  @Transform(aNumeroONull)
  @IsInt()
  @Min(1)
  idCategoria?: number | null;

  @IsOptional()
  @Transform(aNumeroONull)
  @IsInt()
  @Min(1)
  idCarpeta?: number | null;

  @IsOptional()
  @Transform(aBooleano)
  @IsBoolean()
  publica?: boolean;

  @IsOptional()
  @Transform(aBooleano)
  @IsBoolean()
  activo?: boolean;
}

export class CarpetaSolucionDto {
  @IsString()
  @IsNotEmpty({ message: 'El nombre de la carpeta es obligatorio' })
  @MaxLength(100)
  nombre: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  descripcion?: string;

  @IsOptional()
  @Matches(/^#[0-9a-fA-F]{6}$/, { message: 'Color inválido' })
  color?: string;
}

export class UpdateCarpetaSolucionDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  nombre?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  descripcion?: string;

  @IsOptional()
  @Matches(/^#[0-9a-fA-F]{6}$/, { message: 'Color inválido' })
  color?: string;
}
