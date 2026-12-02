/*
 * Nombre para mostrar de un usuario: su nombre real si lo tiene
 * (p. ej. usuarios de Comercial 360, cuyo usuario es un código),
 * o su nombre de usuario.
 */
export function nombreVisible(
  u?: { usuario?: string | null; nombre?: string | null } | null,
): string | undefined {
  const nombre = u?.nombre?.trim();
  if (nombre) return nombre;
  return u?.usuario ?? undefined;
}

/* Nombre de quien tiene la sesión abierta, leído del token guardado. */
export function nombreSesion(): string | null {
  try {
    const token = localStorage.getItem('access_token');
    const parte = token?.split('.')[1];
    if (!parte) return null;
    const base64 = parte.replace(/-/g, '+').replace(/_/g, '/');
    const texto = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0'))
        .join(''),
    );
    const datos = JSON.parse(texto) as { nombre?: string | null };
    return datos.nombre?.trim() || null;
  } catch {
    return null;
  }
}
