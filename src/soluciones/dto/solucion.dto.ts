import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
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
  @Transform(aBooleano)
  @IsBoolean()
  publica?: boolean;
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
  @Transform(aBooleano)
  @IsBoolean()
  publica?: boolean;

  @IsOptional()
  @Transform(aBooleano)
  @IsBoolean()
  activo?: boolean;
}
