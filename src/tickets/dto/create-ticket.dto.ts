import {
  IsEmail,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateTicketDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  titulo: string;

  @IsString()
  @IsNotEmpty()
  descripcion: string;

  /* Ya no se pide en el formulario; se conserva por compatibilidad. */
  @IsOptional()
  @IsString()
  @MaxLength(50)
  impacto?: string;

  /* La urgencia la define la categoría; se conserva por compatibilidad. */
  @IsOptional()
  @IsString()
  @MaxLength(50)
  urgencia?: string;

  /* Correo de contacto del ticket (puede ser distinto al del usuario). */
  @IsOptional()
  @IsEmail({}, { message: 'El correo no es válido' })
  @MaxLength(150)
  correo?: string;

  @IsInt()
  @Min(1)
  idCategoria: number;
}