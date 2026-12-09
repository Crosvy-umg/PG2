'use client';

import { ReactNode, useCallback, useEffect, useRef, useState } from 'react';

/*
 * Confirmación dentro del portal (reemplaza window.confirm,
 * que el navegador puede bloquear si el usuario marcó
 * "Impedir que esta página cree cuadros de diálogo").
 *
 * Uso:
 *   const [confirmar, dialogo] = useConfirmacion();
 *   if (!(await confirmar({ titulo: '…', mensaje: '…' }))) return;
 *   …
 *   return <>{dialogo} …</>;
 */
export interface OpcionesConfirmacion {
  titulo: string;
  mensaje?: ReactNode;
  textoConfirmar?: string;
  textoCancelar?: string;
  peligro?: boolean;
}

export function useConfirmacion(): [
  (opciones: OpcionesConfirmacion) => Promise<boolean>,
  ReactNode,
] {
  const [opciones, setOpciones] = useState<OpcionesConfirmacion | null>(null);
  const resolver = useRef<((valor: boolean) => void) | null>(null);

  const confirmar = useCallback((o: OpcionesConfirmacion) => {
    resolver.current?.(false);
    setOpciones(o);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const cerrar = useCallback((valor: boolean) => {
    resolver.current?.(valor);
    resolver.current = null;
    setOpciones(null);
  }, []);

  const dialogo = opciones ? (
    <Dialogo
      titulo={opciones.titulo}
      onCerrar={() => cerrar(false)}
      pie={
        <>
          <button
            type="button"
            onClick={() => cerrar(false)}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            {opciones.textoCancelar ?? 'Cancelar'}
          </button>
          <button
            type="button"
            autoFocus
            onClick={() => cerrar(true)}
            className={`rounded-lg px-4 py-2 text-sm font-semibold text-white ${
              opciones.peligro ? 'bg-[#dc2626] hover:bg-red-700' : 'bg-[#1d4ed8] hover:bg-blue-900'
            }`}
          >
            {opciones.textoConfirmar ?? 'Confirmar'}
          </button>
        </>
      }
    >
      {opciones.mensaje && <div className="text-sm leading-6 text-slate-600">{opciones.mensaje}</div>}
    </Dialogo>
  ) : null;

  return [confirmar, dialogo];
}

/*
 * Ventana modal genérica.
 */
export function Dialogo({
  titulo,
  children,
  pie,
  onCerrar,
}: {
  titulo: string;
  children?: ReactNode;
  pie?: ReactNode;
  onCerrar: () => void;
}) {
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCerrar();
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [onCerrar]);

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={titulo}>
      <button type="button" aria-label="Cerrar" onClick={onCerrar} className="absolute inset-0 bg-slate-900/50 backdrop-blur-[2px]" />
      <div className="relative w-full max-w-md rounded-t-2xl bg-white p-5 shadow-2xl sm:rounded-2xl sm:p-6">
        <h2 className="text-lg font-bold text-slate-900">{titulo}</h2>
        {children && <div className="mt-2">{children}</div>}
        {pie && <div className="mt-6 flex flex-wrap justify-end gap-2">{pie}</div>}
      </div>
    </div>
  );
}
