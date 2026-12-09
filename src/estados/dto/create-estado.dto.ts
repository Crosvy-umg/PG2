import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class CreateEstadoDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  nombre: string;

  /* Estado de espera: el tiempo hábil de atención no corre. */
  @IsOptional()
  @IsBoolean()
  pausaSla?: boolean;

  @IsOptional()
  @Matches(/^#[0-9a-fA-F]{6}$/, { message: 'El color debe tener el formato #RRGGBB' })
  color?: string;
}
