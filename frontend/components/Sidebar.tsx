'use client';

import Image from 'next/image';
import { useEffect } from 'react';

import { usePathname, useRouter } from 'next/navigation';

interface SidebarProps {
  rol: string;
  idRol: number;
  /* Escritorio: solo íconos. */
  colapsado: boolean;
  /* Escritorio: menú completamente oculto. */
  oculto: boolean;
  /* Móvil: panel deslizable abierto. */
  abiertoMovil: boolean;
  onCerrarMovil: () => void;
  onAlternar: () => void;
}

interface OpcionMenu {
  nombre: string;
  ruta: string;
  icono: string;
  visible: boolean;
  seccion: 'principal' | 'soporte' | 'admin';
}

function IconoMenu({ nombre }: { nombre: string }) {
  const p = {
    width: 20,
    height: 20,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };

  switch (nombre) {
    case 'inicio':
      return (
        <svg {...p}>
          <path d="M3 11.5 12 4l9 7.5" />
          <path d="M5 10v10h14V10" />
        </svg>
      );
    case 'crear':
      return (
        <svg {...p}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 8v8M8 12h8" />
        </svg>
      );
    case 'mis':
      return (
        <svg {...p}>
          <path d="M4 5h16v14H4z" />
          <path d="M8 9h8M8 13h5" />
        </svg>
      );
    case 'asignados':
      return (
        <svg {...p}>
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21a8 8 0 0 1 16 0" />
        </svg>
      );
    case 'disponibles':
      return (
        <svg {...p}>
          <path d="M3 13h5l1.5 3h5L16 13h5" />
          <path d="M5 5h14l2 8v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-5z" />
        </svg>
      );
    case 'gestion':
      return (
        <svg {...p}>
          <path d="M16 3h5v5M21 3l-7 7M8 21H3v-5M3 21l7-7" />
        </svg>
      );
    case 'todos':
      return (
        <svg {...p}>
          <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
        </svg>
      );
    case 'soluciones':
      return (
        <svg {...p}>
          <path d="M4 19.5V5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2z" />
          <path d="M18 17v4H6" />
          <path d="M9 8h6M9 11h4" />
        </svg>
      );
    case 'analitica':
      return (
        <svg {...p}>
          <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
        </svg>
      );
    case 'usuarios':
      return (
        <svg {...p}>
          <circle cx="9" cy="8" r="3.5" />
          <path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6" />
        </svg>
      );
    case 'categorias':
      return (
        <svg {...p}>
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
    case 'prioridades':
      return (
        <svg {...p}>
          <path d="M5 21V4M5 4h11l-2 4 2 4H5" />
        </svg>
      );
    case 'estados':
      return (
        <svg {...p}>
          <circle cx="12" cy="12" r="9" />
          <path d="m8 12 3 3 5-6" />
        </svg>
      );
    default:
      return null;
  }
}

export default function Sidebar({
  rol,
  idRol,
  colapsado,
  oculto,
  abiertoMovil,
  onCerrarMovil,
  onAlternar,
}: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();

  const esTecnico = idRol === 2 || rol?.trim() === 'Técnico';
  const esSupervisor = idRol === 6 || rol?.trim() === 'Supervisor';
  const esAdministrador = idRol === 7 || rol?.trim() === 'Administrador';
  const esAdministrativo = esSupervisor || esAdministrador;
  const esAgente = esTecnico || esAdministrativo;

  const opciones: OpcionMenu[] = [
    { nombre: 'Inicio', ruta: '/dashboard', icono: 'inicio', visible: true, seccion: 'principal' },
    { nombre: 'Crear ticket', ruta: '/tickets/nuevo', icono: 'crear', visible: true, seccion: 'principal' },
    { nombre: 'Mis tickets', ruta: '/tickets/mis-tickets', icono: 'mis', visible: true, seccion: 'principal' },
    { nombre: 'Soluciones', ruta: '/soluciones', icono: 'soluciones', visible: esAgente, seccion: 'soporte' },
    { nombre: 'Mis asignados', ruta: '/tickets/asignados', icono: 'asignados', visible: esAgente, seccion: 'soporte' },
    { nombre: 'Tickets disponibles', ruta: '/tickets/disponibles', icono: 'disponibles', visible: esAgente, seccion: 'soporte' },
    { nombre: 'Gestionar tickets', ruta: '/tickets/gestion', icono: 'gestion', visible: esAgente, seccion: 'soporte' },
    { nombre: 'Todos los tickets', ruta: '/tickets/todos', icono: 'todos', visible: esAgente, seccion: 'soporte' },
    { nombre: 'Analítica', ruta: '/analitica', icono: 'analitica', visible: esAdministrativo, seccion: 'soporte' },
    { nombre: 'Usuarios', ruta: '/usuarios', icono: 'usuarios', visible: esAdministrador, seccion: 'admin' },
    { nombre: 'Áreas y categorías', ruta: '/categorias', icono: 'categorias', visible: esAdministrador, seccion: 'admin' },
    { nombre: 'Prioridades', ruta: '/prioridades', icono: 'prioridades', visible: esAdministrador, seccion: 'admin' },
    { nombre: 'Estados', ruta: '/estados', icono: 'estados', visible: esAdministrador, seccion: 'admin' },
  ];

  const secciones: { id: OpcionMenu['seccion']; titulo: string }[] = [
    { id: 'principal', titulo: 'Menú principal' },
    { id: 'soporte', titulo: 'Soporte' },
    { id: 'admin', titulo: 'Administración' },
  ];

  function estaActivo(ruta: string) {
    if (ruta === '/dashboard') return pathname === '/dashboard';
    if (pathname === ruta || pathname.startsWith(`${ruta}/`)) {
      return ruta !== '/tickets/nuevo' || pathname === ruta;
    }
    if (/^\/tickets\/\d+$/.test(pathname)) {
      return esAgente ? ruta === '/tickets/todos' : ruta === '/tickets/mis-tickets';
    }
    return false;
  }

  /* Carga por adelantado las pantallas del menú: cambiar de opción es inmediato. */
  const rutasVisibles = opciones.filter((o) => o.visible).map((o) => o.ruta).join('|');
  useEffect(() => {
    rutasVisibles.split('|').forEach((ruta) => router.prefetch(ruta));
  }, [rutasVisibles, router]);

  function navegar(ruta: string) {
    onCerrarMovil();
    router.push(ruta);
  }

  /* En móvil siempre se muestra completo. */
  const angosto = colapsado && !abiertoMovil;

  return (
    <>
      {/* Fondo oscuro en móvil */}
      <div
        className={`fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-sm transition-opacity lg:hidden ${
          abiertoMovil ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
        onClick={onCerrarMovil}
        aria-hidden
      />

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex flex-col border-r border-slate-200 bg-white transition-all duration-200 lg:sticky lg:top-0 lg:z-30 lg:h-screen lg:translate-x-0 ${
          oculto ? 'lg:hidden' : ''
        } ${
          abiertoMovil ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
        } ${angosto ? 'w-[76px]' : 'w-64'} shrink-0`}
        aria-label="Menú lateral"
      >
        <div className={`flex h-20 shrink-0 items-center border-b border-slate-200 ${angosto ? 'justify-center px-2' : 'justify-between px-5'}`}>
          <div className="flex min-w-0 items-center gap-3">
            <Image
              src="/Tickets/images/logo-master-icon.png"
              alt="Master Auto"
              width={40}
              height={40}
              className="h-10 w-10 shrink-0 object-contain"
            />
            {!angosto && (
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-slate-900">Portal de Tickets</p>
                <p className="truncate text-xs text-[#64748b]">Grupo Master</p>
              </div>
            )}
          </div>

          {/* Cerrar en móvil */}
          <button
            type="button"
            onClick={onCerrarMovil}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"
            aria-label="Cerrar menú"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        <nav className={`flex-1 overflow-y-auto py-5 ${angosto ? 'px-3' : 'px-4'}`}>
          {secciones.map((s) => {
            const items = opciones.filter((o) => o.visible && o.seccion === s.id);
            if (items.length === 0) return null;

            return (
              <div key={s.id} className="mb-5">
                {angosto ? (
                  <div className="mx-auto mb-2 h-px w-8 bg-slate-200 first:hidden" />
                ) : (
                  <p className="mb-2 px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    {s.titulo}
                  </p>
                )}

                <div className="space-y-1">
                  {items.map((o) => {
                    const activo = estaActivo(o.ruta);
                    return (
                      <button
                        key={o.ruta}
                        type="button"
                        onClick={() => navegar(o.ruta)}
                        title={angosto ? o.nombre : undefined}
                        aria-current={activo ? 'page' : undefined}
                        className={`group relative flex w-full items-center gap-3 rounded-xl text-sm font-medium transition ${
                          angosto ? 'justify-center px-0 py-3' : 'px-3 py-2.5'
                        } ${
                          activo
                            ? 'bg-[#1d4ed8] text-white shadow-sm'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-[#1d4ed8]'
                        }`}
                      >
                        <span className="shrink-0">
                          <IconoMenu nombre={o.icono} />
                        </span>
                        {!angosto && <span className="truncate">{o.nombre}</span>}

                        {angosto && (
                          <span className="pointer-events-none absolute left-full z-50 ml-3 hidden whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white shadow-lg group-hover:block">
                            {o.nombre}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        <div className={`shrink-0 border-t border-slate-200 ${angosto ? 'p-3' : 'p-4'}`}>
          {!angosto && (
            <div className="mb-3 rounded-xl bg-slate-50 px-4 py-3">
              <p className="text-xs text-slate-500">Rol actual</p>
              <p className="mt-0.5 text-sm font-semibold text-[#1d4ed8]">{rol}</p>
            </div>
          )}

          <button
            type="button"
            onClick={onAlternar}
            className={`hidden w-full items-center gap-2 rounded-xl py-2 text-xs font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 lg:flex ${
              angosto ? 'justify-center' : 'px-3'
            }`}
            aria-label={angosto ? 'Expandir menú' : 'Contraer menú'}
            title={angosto ? 'Expandir menú' : 'Contraer menú'}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              className={`transition-transform ${angosto ? 'rotate-180' : ''}`}
              aria-hidden
            >
              <path d="M11 17l-5-5 5-5M18 17l-5-5 5-5" />
            </svg>
            {!angosto && 'Contraer menú'}
          </button>
        </div>
      </aside>
    </>
  );
}
