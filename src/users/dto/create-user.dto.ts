import {
  IsEmail,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateUserDto {
  @IsString()
  @IsNotEmpty()
  usuario: string;

  @IsOptional()
  @IsEmail({}, { message: 'El correo electrónico no es válido' })
  @MaxLength(150)
  correo?: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(6)
  contrasenia: string;

  @IsInt()
  @Min(1)
  idRol: number;
}
