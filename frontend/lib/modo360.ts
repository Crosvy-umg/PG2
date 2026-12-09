/*
 * Modo 360: el portal se muestra dentro de Comercial 360 (iframe).
 * En ese modo 360 ya pone el menú, el usuario y el cierre de sesión,
 * así que el portal oculta su barra lateral, su barra superior y el
 * modo nocturno.
 */
export function enModo360(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    /* acceso bloqueado al padre: está dentro de otro sitio */
    return true;
  }
}

/* Se ejecuta antes de pintar: dentro de 360 siempre tema claro. */
export const SCRIPT_MODO_360 = `(function(){try{var f=window.self!==window.top;}catch(e){f=true;}if(f){var h=document.documentElement;h.classList.remove('dark');h.classList.add('modo-360');}})();`;
