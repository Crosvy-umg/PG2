'use client';

export const POR_PAGINA = 10;

/* Recorta una lista a la página pedida (10 por página). */
export function paginar<T>(lista: T[], pagina: number, porPagina = POR_PAGINA) {
  const totalPaginas = Math.max(1, Math.ceil(lista.length / porPagina));
  const paginaActual = Math.min(Math.max(1, pagina), totalPaginas);
  const desde = (paginaActual - 1) * porPagina;
  return {
    items: lista.slice(desde, desde + porPagina),
    totalPaginas,
    paginaActual,
    desde,
  };
}

/* Números de página a mostrar: 1 … 4 5 6 … 12 (null = separador). */
function numerosPagina(actual: number, total: number): (number | null)[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const paginas = new Set([1, total, actual - 1, actual, actual + 1]);
  const lista = [...paginas].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
  const salida: (number | null)[] = [];
  lista.forEach((n, i) => {
    if (i > 0 && n - lista[i - 1] > 1) salida.push(null);
    salida.push(n);
  });
  return salida;
}

export default function Paginacion({
  paginaActual,
  totalPaginas,
  onCambiar,
}: {
  paginaActual: number;
  totalPaginas: number;
  onCambiar: (pagina: number) => void;
}) {
  if (totalPaginas <= 1) return null;

  return (
    <nav aria-label="Paginación" className="mt-4 flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-[#64748b]">
        Página <strong>{paginaActual}</strong> de <strong>{totalPaginas}</strong>
      </p>

      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          onClick={() => onCambiar(paginaActual - 1)}
          disabled={paginaActual === 1}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-[#1d4ed8] transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          ‹ Anterior
        </button>

        {numerosPagina(paginaActual, totalPaginas).map((n, i) =>
          n === null ? (
            <span key={`sep-${i}`} className="px-1 text-slate-400">
              …
            </span>
          ) : (
            <button
              type="button"
              key={n}
              onClick={() => onCambiar(n)}
              aria-current={n === paginaActual ? 'page' : undefined}
              className={`min-w-[2.25rem] rounded-lg border px-3 py-2 text-sm font-semibold transition ${
                n === paginaActual
                  ? 'border-[#1d4ed8] bg-[#1d4ed8] text-white'
                  : 'border-slate-300 bg-white text-[#1d4ed8] hover:bg-slate-50'
              }`}
            >
              {n}
            </button>
          ),
        )}

        <button
          type="button"
          onClick={() => onCambiar(paginaActual + 1)}
          disabled={paginaActual === totalPaginas}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-[#1d4ed8] transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Siguiente ›
        </button>
      </div>
    </nav>
  );
}
