import { IsInt, Min } from 'class-validator';

export class ReclasificarTicketDto {
  @IsInt()
  @Min(1)
  idCategoria: number;
}
