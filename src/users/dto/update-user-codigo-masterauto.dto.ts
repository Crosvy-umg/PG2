import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateUserCodigoMasterautoDto {
  /* Vacío o null quita el enlace con Comercial 360. */
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() || null : value ?? null))
  @IsOptional()
  @IsString()
  @MaxLength(50)
  codigoMasterauto: string | null;
}
