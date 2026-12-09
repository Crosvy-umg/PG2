'use client';

import { useEffect, useMemo, useState } from 'react';

export interface NodoCategoria {
  idCategoria: number;
  nombre: string;
  descripcion?: string | null;
  activo?: boolean;
  /* Solo en la administración: urgencia y técnico de autoasignación. */
  idPrioridad?: number | null;
  idTecnico?: number | null;
  subcategorias: NodoCategoria[];
}

export interface NodoArea {
  idArea: number;
  nombre: string;
  descripcion?: string | null;
  activo?: boolean;
  categorias: NodoCategoria[];
}

/*
 * Íconos lineales por área (24x24, trazo 1.8).
 */
function IconoArea({ nombre }: { nombre: string }) {
  const n = nombre.toLowerCase();
  const props = {
    width: 22,
    height: 22,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };

  if (n === 'it' || n.includes('tecnolog')) {
    return (
      <svg {...props}>
        <rect x="3" y="4" width="18" height="12" rx="2" />
        <path d="M8 20h8M12 16v4" />
      </svg>
    );
  }

  if (n.includes('manten')) {
    return (
      <svg {...props}>
        <path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z" />
      </svg>
    );
  }

  if (n.includes('crédito') || n.includes('credito') || n.includes('cobro')) {
    return (
      <svg {...props}>
        <rect x="2.5" y="5" width="19" height="14" rx="2" />
        <path d="M2.5 10h19M6.5 15h4" />
      </svg>
    );
  }

  if (n.includes('mercad')) {
    return (
      <svg {...props}>
        <path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z" />
        <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" />
      </svg>
    );
  }

  return (
    <svg {...props}>
      <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    </svg>
  );
}

/*
 * Busca la ruta (área, categoría, subcategoría) de una categoría final.
 */
function ubicar(arbol: NodoArea[], idCategoria: number | null) {
  if (!idCategoria) return null;

  for (const area of arbol) {
    for (const cat of area.categorias) {
      if (cat.idCategoria === idCategoria) {
        return { idArea: area.idArea, idCat: cat.idCategoria, idSub: null };
      }
      for (const sub of cat.subcategorias) {
        if (sub.idCategoria === idCategoria) {
          return {
            idArea: area.idArea,
            idCat: cat.idCategoria,
            idSub: sub.idCategoria,
          };
        }
      }
    }
  }

  return null;
}

interface SelectorCategoriaProps {
  arbol: NodoArea[];
  /* Categoría final seleccionada (o null). */
  valor: number | null;
  onChange: (idCategoria: number | null) => void;
  /* Opcional: avisa el área seleccionada. */
  onAreaChange?: (idArea: number | null) => void;
  /* Tarjetas grandes (formularios) o selects compactos (paneles). */
  compacto?: boolean;
  deshabilitado?: boolean;
}

/*
 * Selección guiada: Área › Categoría › Subcategoría.
 * Solo entrega el id cuando se llega a una categoría final.
 */
export default function SelectorCategoria({
  arbol,
  valor,
  onChange,
  onAreaChange,
  compacto = false,
  deshabilitado = false,
}: SelectorCategoriaProps) {
  const inicial = useMemo(() => ubicar(arbol, valor), [arbol, valor]);

  const [idArea, setIdArea] = useState<number | null>(inicial?.idArea ?? null);
  const [idCat, setIdCat] = useState<number | null>(inicial?.idCat ?? null);
  const [idSub, setIdSub] = useState<number | null>(inicial?.idSub ?? null);

  /*
   * Sincroniza cuando el valor llega desde fuera.
   * Para limpiar el selector, el padre lo vuelve a
   * montar cambiando su `key`.
   */
  useEffect(() => {
    if (valor === null) return;
    const u = ubicar(arbol, valor);
    if (u) {
      setIdArea(u.idArea);
      setIdCat(u.idCat);
      setIdSub(u.idSub);
    }
  }, [valor, arbol]);

  const area = arbol.find((a) => a.idArea === idArea) ?? null;
  const categoria = area?.categorias.find((c) => c.idCategoria === idCat) ?? null;
  const tieneSub = !!categoria && categoria.subcategorias.length > 0;

  function elegirArea(id: number) {
    setIdArea(id);
    onAreaChange?.(id);
    setIdCat(null);
    setIdSub(null);
    onChange(null);
  }

  function elegirCategoria(id: number | null) {
    setIdCat(id);
    setIdSub(null);
    const cat = area?.categorias.find((c) => c.idCategoria === id);
    onChange(cat && cat.subcategorias.length === 0 ? cat.idCategoria : null);
  }

  function elegirSub(id: number | null) {
    setIdSub(id);
    onChange(id);
  }

  const claseSelect =
    'w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none transition focus:border-[#1d4ed8] focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500';

  return (
    <div className="space-y-4">
      {/* Área */}
      <div>
        <p className="mb-2 block text-sm font-semibold text-slate-700">
          Área a la que va dirigido *
        </p>

        {compacto ? (
          <select
            value={idArea ?? ''}
            onChange={(e) => e.target.value && elegirArea(Number(e.target.value))}
            disabled={deshabilitado}
            className={claseSelect}
          >
            <option value="">Seleccione un área</option>
            {arbol.map((a) => (
              <option key={a.idArea} value={a.idArea}>
                {a.nombre}
              </option>
            ))}
          </select>
        ) : (
          <div
            role="radiogroup"
            aria-label="Área"
            className="grid grid-cols-2 gap-3 sm:grid-cols-4"
          >
            {arbol.map((a) => {
              const activa = a.idArea === idArea;
              return (
                <button
                  key={a.idArea}
                  type="button"
                  role="radio"
                  aria-checked={activa}
                  disabled={deshabilitado}
                  onClick={() => elegirArea(a.idArea)}
                  className={`group flex flex-col items-start gap-2 rounded-xl border p-4 text-left transition ${
                    activa
                      ? 'border-[#1d4ed8] bg-[#1d4ed8] text-white shadow-md'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-[#1d4ed8] hover:shadow-sm'
                  }`}
                >
                  <span
                    className={`flex h-10 w-10 items-center justify-center rounded-lg ${
                      activa
                        ? 'bg-white/15 text-white'
                        : 'bg-blue-50 text-[#1d4ed8]'
                    }`}
                  >
                    <IconoArea nombre={a.nombre} />
                  </span>
                  <span className="text-sm font-semibold leading-tight">
                    {a.nombre}
                  </span>
                  {a.descripcion && (
                    <span
                      className={`text-xs leading-snug ${
                        activa ? 'text-blue-100' : 'text-slate-500'
                      }`}
                    >
                      {a.descripcion}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Categoría y subcategoría */}
      {area && (
        <div className={`grid gap-4 ${tieneSub ? 'md:grid-cols-2' : ''}`}>
          <div>
            <label
              htmlFor={`categoria-${area.idArea}`}
              className="mb-2 block text-sm font-semibold text-slate-700"
            >
              Categoría *
            </label>
            <select
              id={`categoria-${area.idArea}`}
              value={idCat ?? ''}
              onChange={(e) =>
                elegirCategoria(e.target.value ? Number(e.target.value) : null)
              }
              disabled={deshabilitado || area.categorias.length === 0}
              className={claseSelect}
            >
              <option value="">
                {area.categorias.length === 0
                  ? 'Esta área no tiene categorías'
                  : 'Seleccione una categoría'}
              </option>
              {area.categorias.map((c) => (
                <option key={c.idCategoria} value={c.idCategoria}>
                  {c.nombre}
                </option>
              ))}
            </select>
          </div>

          {tieneSub && categoria && (
            <div>
              <label
                htmlFor={`sub-${categoria.idCategoria}`}
                className="mb-2 block text-sm font-semibold text-slate-700"
              >
                Tipo de solicitud ({categoria.nombre}) *
              </label>
              <select
                id={`sub-${categoria.idCategoria}`}
                value={idSub ?? ''}
                onChange={(e) =>
                  elegirSub(e.target.value ? Number(e.target.value) : null)
                }
                disabled={deshabilitado}
                className={claseSelect}
              >
                <option value="">Seleccione una opción</option>
                {categoria.subcategorias.map((s) => (
                  <option key={s.idCategoria} value={s.idCategoria}>
                    {s.nombre}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
