import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateCategoriaDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  nombre: string;

  @IsString()
  @IsOptional()
  @MaxLength(255)
  descripcion?: string;

  @IsInt()
  @Min(1)
  idArea: number;

  /*
   * Opcional: categoría padre para crear una subcategoría.
   */
  @IsOptional()
  @IsInt()
  @Min(1)
  idCategoriaPadre?: number;
}
