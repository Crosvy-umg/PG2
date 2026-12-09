import { IsInt, IsOptional, Min, ValidateIf } from 'class-validator';

/*
 * Reglas de la categoría: urgencia con la que entran los tickets y técnico
 * al que se autoasignan. null quita la regla (la subcategoría hereda de su
 * categoría principal).
 */
export class UpdateCategoriaReglasDto {
  @IsOptional()
  @ValidateIf((_o, v) => v !== null)
  @IsInt()
  @Min(1)
  idPrioridad?: number | null;

  @IsOptional()
  @ValidateIf((_o, v) => v !== null)
  @IsInt()
  @Min(1)
  idTecnico?: number | null;
}
