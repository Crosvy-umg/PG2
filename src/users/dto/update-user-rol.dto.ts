import { IsIn, IsInt } from 'class-validator';

export class UpdateUserRolDto {
  /* 1 Solicitante, 2 Técnico, 6 Supervisor, 7 Administrador */
  @IsInt({ message: 'Seleccione un rol válido' })
  @IsIn([1, 2, 6, 7], { message: 'El rol seleccionado no existe' })
  idRol: number;
}
