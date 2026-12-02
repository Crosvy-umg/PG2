'use client';

import { useEffect, useState } from 'react';

export const CLAVE_TEMA = 'pg2_tema';

/*
 * Script que se ejecuta antes de pintar la página para evitar
 * el destello claro: aplica el tema guardado o el del sistema.
 */
export const SCRIPT_TEMA = `(function(){try{var t=localStorage.getItem('${CLAVE_TEMA}');var o=t?t==='oscuro':window.matchMedia('(prefers-color-scheme: dark)').matches;if(o)document.documentElement.classList.add('dark');}catch(e){}})();`;

function aplicarTema(oscuro: boolean) {
  const html = document.documentElement;
  html.classList.add('cambiando-tema');
  html.classList.toggle('dark', oscuro);
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', oscuro ? '#0b1220' : '#1F4697');
  window.setTimeout(() => html.classList.remove('cambiando-tema'), 250);
}

/*
 * Botón de modo claro / oscuro.
 * variante "claro": para fondos de marca (azul).
 */
export default function BotonTema({
  className = '',
  variante = 'normal',
}: {
  className?: string;
  variante?: 'normal' | 'claro';
}) {
  const [oscuro, setOscuro] = useState<boolean | null>(null);

  useEffect(() => {
    setOscuro(document.documentElement.classList.contains('dark'));
  }, []);

  function alternar() {
    const nuevo = !oscuro;
    setOscuro(nuevo);
    aplicarTema(nuevo);
    try {
      localStorage.setItem(CLAVE_TEMA, nuevo ? 'oscuro' : 'claro');
    } catch {
      /* sin almacenamiento: solo dura esta visita */
    }
  }

  const etiqueta = oscuro ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro';

  return (
    <button
      type="button"
      onClick={alternar}
      aria-label={etiqueta}
      title={etiqueta}
      className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition ${
        variante === 'claro'
          ? 'text-white hover:bg-white/15'
          : 'border border-slate-300 bg-white text-slate-600 hover:border-[#1F4697] hover:text-[#1F4697]'
      } ${className}`}
    >
      {oscuro === null ? (
        <span className="h-5 w-5" />
      ) : oscuro ? (
        /* Sol */
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
        </svg>
      ) : (
        /* Luna */
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        </svg>
      )}
    </button>
  );
}
