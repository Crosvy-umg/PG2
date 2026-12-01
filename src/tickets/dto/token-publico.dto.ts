import { IsNotEmpty, IsString } from 'class-validator';

export class TokenPublicoDto {
  @IsString()
  @IsNotEmpty()
  token: string;
}
