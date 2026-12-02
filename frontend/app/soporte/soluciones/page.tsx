'use client';

import Image from 'next/image';
import BotonTema from '../../../components/BotonTema';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';

import TarjetaSolucion, { Solucion } from '../../../components/TarjetaSolucion';

/*
 * Base de conocimiento pública: sin iniciar sesión.
 */
export default function SolucionesPublicasPage() {
  const [soluciones, setSoluciones] = useState<Solucion[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [filtroArea, setFiltroArea] = useState<number | null>(null);

  useEffect(() => {
    fetch(`${process.env.NEXT_PUBLIC_API_URL}/publico/soluciones`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data) => setSoluciones(Array.isArray(data) ? data : []))
      .catch(() => setError('No fue posible cargar las soluciones.'))
      .finally(() => setCargando(false));
  }, []);

  const areas = useMemo(() => {
    const m = new Map<number, { idArea: number; nombre: string; total: number }>();
    for (const s of soluciones) {
      if (!s.area) continue;
      const a = m.get(s.area.idArea) ?? { ...s.area, total: 0 };
      a.total++;
      m.set(s.area.idArea, a);
    }
    return [...m.values()].sort((a, b) => a.idArea - b.idArea);
  }, [soluciones]);

  const visibles = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    return soluciones.filter(
      (s) =>
        (!filtroArea || s.area?.idArea === filtroArea) &&
        (!texto ||
          [s.titulo, s.descripcion, s.nombreOriginal, s.categoria?.nombre, s.categoria?.padre?.nombre]
            .filter(Boolean)
            .some((v) => String(v).toLowerCase().includes(texto))),
    );
  }, [soluciones, busqueda, filtroArea]);

  return (
    <main className="min-h-screen bg-slate-100">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:py-4">
          <Link href="/soporte">
            <Image
              src="/Tickets/images/logo-master.png"
              alt="Grupo Master"
              width={170}
              height={36}
              className="h-8 w-auto object-contain sm:h-9"
              priority
            />
          </Link>
          <nav className="flex items-center gap-3 text-sm font-semibold sm:gap-4">
            <Link href="/soporte" className="rounded-lg bg-[#EC2328] px-3 py-2 text-white hover:bg-red-700">
              Nuevo ticket
            </Link>
            <Link href="/" className="hidden text-slate-600 hover:underline sm:inline">
              Iniciar sesión
            </Link>
            <BotonTema />
          </nav>
        </div>
      </header>

      <section className="bg-gradient-to-br from-[#1F4697] via-[#1c4a9e] to-[#0d366b] text-white">
        <div className="mx-auto max-w-5xl px-4 py-8 sm:py-12">
          <p className="text-sm font-semibold text-blue-100">Portal de Tickets · Grupo Master</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-4xl">¿En qué le podemos ayudar?</h1>
          <p className="mt-2 max-w-2xl text-sm text-blue-100 sm:text-base">
            Busque una solución entre nuestras guías. Si no la encuentra, cree un ticket y le daremos seguimiento.
          </p>
          <div className="relative mt-6">
            <svg className="pointer-events-none absolute left-4 top-3.5 h-5 w-5 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input
              type="search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Ej. contraseña, impresora, estado de cuenta…"
              className="w-full rounded-2xl border-0 bg-white py-3.5 pl-12 pr-4 text-slate-900 shadow-lg outline-none placeholder:text-slate-400 focus:ring-4 focus:ring-white/30"
            />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-6 sm:py-8">
        {areas.length > 0 && (
          <div className="-mx-4 mb-5 flex gap-2 overflow-x-auto px-4 pb-1">
            {[{ idArea: 0, nombre: 'Todas', total: soluciones.length }, ...areas].map((a) => {
              const activa = (filtroArea ?? 0) === a.idArea;
              return (
                <button
                  key={a.idArea}
                  type="button"
                  onClick={() => setFiltroArea(a.idArea || null)}
                  className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition ${
                    activa ? 'bg-[#1F4697] text-white shadow' : 'border border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  {a.nombre}
                  <span className={`ml-2 text-xs ${activa ? 'text-blue-100' : 'text-slate-400'}`}>{a.total}</span>
                </button>
              );
            })}
          </div>
        )}

        {cargando ? (
          <p className="py-10 text-center text-slate-500">Cargando…</p>
        ) : error ? (
          <p className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
        ) : visibles.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
            <p className="font-semibold text-slate-800">No encontramos soluciones</p>
            <p className="mt-1 text-sm text-slate-500">Cree un ticket y nuestro equipo lo atenderá.</p>
            <Link href="/soporte" className="mt-4 inline-block rounded-lg bg-[#EC2328] px-4 py-2.5 text-sm font-semibold text-white">
              Nuevo ticket de soporte
            </Link>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {visibles.map((s) => (
              <TarjetaSolucion key={s.idSolucion} solucion={s} publico />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
