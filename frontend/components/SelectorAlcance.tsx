'use client';

/*
 * Alcance de una solución:
 * - Todos: cualquier persona, también en el portal público.
 * - Solo el área: usuarios asignados al área de la solución.
 */
export default function SelectorAlcance({
  publica,
  onChange,
  nombreArea,
  compacto = false,
}: {
  publica: boolean;
  onChange: (publica: boolean) => void;
  nombreArea?: string;
  compacto?: boolean;
}) {
  const opciones = [
    {
      valor: true,
      titulo: 'Compartir con todos',
      detalle: 'Cualquier usuario y el portal público.',
    },
    {
      valor: false,
      titulo: nombreArea ? `Solo ${nombreArea}` : 'Solo el área',
      detalle: 'Únicamente los usuarios asignados a esa área.',
    },
  ];

  return (
    <div role="radiogroup" aria-label="Con quién se comparte" className={`grid gap-2 ${compacto ? 'grid-cols-2' : 'sm:grid-cols-2'}`}>
      {opciones.map((o) => {
        const activa = publica === o.valor;
        return (
          <button
            key={String(o.valor)}
            type="button"
            role="radio"
            aria-checked={activa}
            onClick={() => onChange(o.valor)}
            className={`flex items-start gap-2.5 rounded-xl border px-3 text-left transition ${compacto ? 'py-2' : 'py-2.5'} ${
              activa ? 'border-[#1F4697] bg-blue-50/70 ring-1 ring-[#1F4697]' : 'border-slate-200 bg-white hover:bg-slate-50'
            }`}
          >
            <span
              className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 ${
                activa ? 'border-[#1F4697]' : 'border-slate-300'
              }`}
            >
              {activa && <span className="h-2 w-2 rounded-full bg-[#1F4697]" />}
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-slate-800">{o.titulo}</span>
              {!compacto && <span className="block text-xs text-slate-500">{o.detalle}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}
