import { IsEmail, IsOptional, MaxLength, ValidateIf } from 'class-validator';

export class UpdateUserCorreoDto {
  /*
   * Enviar null o cadena vacía para quitar el correo.
   */
  @IsOptional()
  @ValidateIf((o) => o.correo !== null && o.correo !== '')
  @IsEmail({}, { message: 'El correo electrónico no es válido' })
  @MaxLength(150)
  correo?: string | null;
}
