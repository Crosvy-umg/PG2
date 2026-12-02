import { Type } from 'class-transformer';
import {
  IsEmail,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateTicketPublicoDto {
  @IsEmail({}, { message: 'Ingrese un correo electrónico válido' })
  @MaxLength(150)
  correo: string;

  @IsString()
  @IsNotEmpty({ message: 'El asunto es obligatorio' })
  @MaxLength(150)
  asunto: string;

  @Type(() => Number)
  @IsInt({ message: 'Seleccione el área' })
  @Min(1, { message: 'Seleccione el área' })
  idCategoria: number;

  @IsString()
  @IsNotEmpty({ message: 'La descripción es obligatoria' })
  @MaxLength(5000)
  descripcion: string;

  /*
   * Campo trampa (honeypot) para bots: debe venir vacío.
   */
  @IsOptional()
  @IsString()
  sitioWeb?: string;
}
