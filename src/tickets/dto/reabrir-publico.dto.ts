import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class ReabrirPublicoDto {
  @IsString()
  @IsNotEmpty()
  token: string;

  @IsString()
  @IsNotEmpty({ message: 'Indique por qué el problema continúa' })
  @MaxLength(1000)
  motivo: string;
}
