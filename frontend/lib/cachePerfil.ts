/*
 * Cada pantalla consulta /auth/perfil antes de mostrarse. Para que
 * cambiar de menú sea inmediato, la respuesta se reutiliza durante
 * unos minutos mientras el token sea el mismo (al cerrar sesión o
 * entrar con otro usuario el token cambia y se vuelve a consultar).
 *
 * El backend sigue validando el token en cada petición de datos.
 */
const VIGENCIA_MS = 5 * 60 * 1000;

interface Guardado {
  token: string;
  momento: number;
  cuerpo: string;
}

declare global {
  interface Window {
    __pg2CachePerfil?: boolean;
  }
}

function leerToken(init?: RequestInit, input?: RequestInfo | URL) {
  const cabeceras = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
  return cabeceras.get('Authorization') ?? '';
}

export function instalarCachePerfil() {
  if (typeof window === 'undefined' || window.__pg2CachePerfil) return;
  window.__pg2CachePerfil = true;

  const original = window.fetch.bind(window);
  let guardado: Guardado | null = null;
  let enCurso: { token: string; promesa: Promise<Response> } | null = null;

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const metodo = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();

    if (metodo !== 'GET' || !/\/auth\/perfil(\?|$)/.test(url)) {
      return original(input, init);
    }

    const token = leerToken(init, input);

    if (guardado && guardado.token === token && Date.now() - guardado.momento < VIGENCIA_MS) {
      return new Response(guardado.cuerpo, {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    /* Varias pantallas a la vez comparten la misma consulta. */
    if (enCurso && enCurso.token === token) {
      return (await enCurso.promesa).clone();
    }

    const promesa = original(input, init);
    enCurso = { token, promesa };

    try {
      const respuesta = await promesa;
      if (respuesta.ok) {
        guardado = { token, momento: Date.now(), cuerpo: await respuesta.clone().text() };
      } else {
        guardado = null;
      }
      return respuesta.clone();
    } finally {
      enCurso = null;
    }
  };
}
