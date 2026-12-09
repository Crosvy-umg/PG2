'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

/*
 * Barra compacta para el personal de soporte cuando el portal se usa
 * dentro de Comercial 360. Los solicitantes no la ven: sus opciones
 * (nuevo ticket, seguimiento, plataforma) ya están en el menú de 360.
 */
export default function NavegacionModo360({ rol, idRol }: { rol: string; idRol: number }) {
  const pathname = usePathname();

  const esSupervisor = idRol === 6 || rol?.trim() === 'Supervisor';
  const esAdministrador = idRol === 7 || rol?.trim() === 'Administrador';
  const esAgente = esSupervisor || esAdministrador || idRol === 2 || rol?.trim() === 'Técnico';

  if (!esAgente) return null;

  const opciones = [
    { nombre: 'Inicio', ruta: '/dashboard', visible: true },
    { nombre: 'Mis asignados', ruta: '/tickets/asignados', visible: true },
    { nombre: 'Disponibles', ruta: '/tickets/disponibles', visible: true },
    { nombre: 'Gestionar', ruta: '/tickets/gestion', visible: true },
    { nombre: 'Todos', ruta: '/tickets/todos', visible: true },
    { nombre: 'Soluciones', ruta: '/soluciones', visible: true },
    { nombre: 'Analítica', ruta: '/analitica', visible: esSupervisor || esAdministrador },
    { nombre: 'Usuarios', ruta: '/usuarios', visible: esAdministrador },
    { nombre: 'Áreas y categorías', ruta: '/categorias', visible: esAdministrador },
    { nombre: 'Prioridades', ruta: '/prioridades', visible: esAdministrador },
    { nombre: 'Estados', ruta: '/estados', visible: esAdministrador },
  ].filter((o) => o.visible);

  const activa = (ruta: string) =>
    ruta === '/dashboard' ? pathname === ruta : pathname === ruta || pathname.startsWith(`${ruta}/`);

  return (
    <nav
      aria-label="Pantallas de soporte"
      className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur"
    >
      <div className="flex gap-1 overflow-x-auto px-3 py-2 sm:px-6">
        {opciones.map((o) => (
          <Link
            key={o.ruta}
            href={o.ruta}
            className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition ${
              activa(o.ruta)
                ? 'bg-[#1d4ed8] text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-[#1d4ed8]'
            }`}
          >
            {o.nombre}
          </Link>
        ))}
      </div>
    </nav>
  );
}
