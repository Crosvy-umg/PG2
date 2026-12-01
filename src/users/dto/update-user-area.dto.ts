import { IsInt, IsOptional, Min } from 'class-validator';

export class UpdateUserAreaDto {
  /* null quita el área asignada. */
  @IsOptional()
  @IsInt({ message: 'Seleccione un área válida' })
  @Min(1)
  idArea?: number | null;
}
