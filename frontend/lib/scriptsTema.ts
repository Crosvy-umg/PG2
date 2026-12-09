/* Scripts que corren antes de pintar (sin 'use client': los usa el layout del servidor). */
export const CLAVE_TEMA = 'pg2_tema';

/*
 * Script que se ejecuta antes de pintar la página para evitar
 * el destello claro: aplica el tema guardado o el del sistema.
 */
export const SCRIPT_TEMA = `(function(){try{var t=localStorage.getItem('${CLAVE_TEMA}');var o=t?t==='oscuro':window.matchMedia('(prefers-color-scheme: dark)').matches;if(o)document.documentElement.classList.add('dark');}catch(e){}})();`;


export { SCRIPT_MODO_360 } from './modo360';
