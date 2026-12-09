'use client';

import { ReactNode, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import Header from './Header';
import Sidebar from './Sidebar';
import { nombreSesion } from '../lib/nombreVisible';
import { enModo360 } from '../lib/modo360';
import NavegacionModo360 from './NavegacionModo360';

interface Perfil {
  sub: number;
  usuario: string;
  idRol: number;
  rol: string;
}

interface AppShellProps {
  perfil: Perfil;
  children: ReactNode;
}

const CLAVE_MENU = 'pg2_menu_lateral';

type EstadoMenu = 'abierto' | 'compacto' | 'oculto';

function leerEstado(): EstadoMenu {
  try {
    const valor = localStorage.getItem(CLAVE_MENU);
    if (valor === 'compacto' || valor === 'oculto') return valor;
  } catch {
    /* almacenamiento no disponible */
  }
  return 'abierto';
}

function guardarEstado(estado: EstadoMenu) {
  try {
    localStorage.setItem(CLAVE_MENU, estado);
  } catch {
    /* almacenamiento no disponible */
  }
}

export default function AppShell({ perfil, children }: AppShellProps) {
  const router = useRouter();

  const [estadoMenu, setEstadoMenu] = useState<EstadoMenu>('abierto');
  const [abiertoMovil, setAbiertoMovil] = useState(false);
  const [modo360, setModo360] = useState(false);

  useEffect(() => {
    setEstadoMenu(leerEstado());
    setModo360(enModo360());
  }, []);

  function cambiar(estado: EstadoMenu) {
    setEstadoMenu(estado);
    guardarEstado(estado);
  }

  /*
   * Botón de la barra superior:
   * - Móvil: abre/cierra el panel deslizable.
   * - Escritorio: muestra u oculta el menú.
   */
  function alternarDesdeEncabezado() {
    if (window.matchMedia('(max-width: 1023px)').matches) {
      setAbiertoMovil((v) => !v);
      return;
    }
    cambiar(estadoMenu === 'oculto' ? 'abierto' : 'oculto');
  }

  function cerrarSesion() {
    localStorage.removeItem('access_token');
    router.replace('/');
  }

  /*
   * Dentro de Comercial 360: sin barra lateral ni barra superior (360 ya
   * tiene menú, usuario y cierre de sesión). El personal de soporte
   * conserva una barra compacta con sus pantallas de trabajo.
   */
  if (modo360) {
    return (
      <div className="min-h-screen w-full max-w-full bg-[#f4f6f9]">
        <NavegacionModo360 rol={perfil.rol} idRol={perfil.idRol} />
        <main className="min-w-0 max-w-full overflow-x-hidden">{children}</main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen w-full max-w-full bg-[#f4f6f9]">
      <Sidebar
        rol={perfil.rol}
        idRol={perfil.idRol}
        colapsado={estadoMenu === 'compacto'}
        oculto={estadoMenu === 'oculto'}
        abiertoMovil={abiertoMovil}
        onCerrarMovil={() => setAbiertoMovil(false)}
        onAlternar={() =>
          cambiar(estadoMenu === 'compacto' ? 'abierto' : 'compacto')
        }
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-x-hidden">
        <Header
          usuario={nombreSesion() ?? perfil.usuario}
          rol={perfil.rol}
          onCerrarSesion={cerrarSesion}
          menuVisible={estadoMenu !== 'oculto'}
          onAlternarMenu={alternarDesdeEncabezado}
          mostrarTitulo={estadoMenu !== 'abierto'}
        />

        <main className="min-w-0 max-w-full flex-1 overflow-x-hidden">
          {children}
        </main>
      </div>
    </div>
  );
}
