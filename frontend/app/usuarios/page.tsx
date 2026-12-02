'use client';

import {
  FormEvent,
  useCallback,
  useEffect,
  useState,
} from 'react';

import { useRouter } from 'next/navigation';

import AppShell from '../../components/AppShell';
import { Dialogo, useConfirmacion } from '../../components/DialogoConfirmacion';

interface Perfil {
  sub: number;
  usuario: string;
  idRol: number;
  rol: string;
}

interface Rol {
  idRol: number;
  nombre: string;
}

interface Usuario {
  id: number;
  usuario: string;
  correo?: string | null;
  activo: boolean;
  idRol: number;
  idArea?: number | null;
  fechaCreacion?: string;
  rol?: Rol;
  codigoMasterauto?: string | null;
  nombre?: string | null;
}

interface AreaOpcion {
  idArea: number;
  nombre: string;
}

interface NuevoUsuario {
  usuario: string;
  correo: string;
  contrasenia: string;
  idRol: number;
}

const nombresRoles: Record<number, string> = {
  1: 'Solicitante',
  2: 'Técnico',
  6: 'Supervisor',
  7: 'Administrador',
};

export default function UsuariosPage() {
  const router = useRouter();

  const [perfil, setPerfil] =
    useState<Perfil | null>(null);

  const [usuarios, setUsuarios] =
    useState<Usuario[]>([]);

  const [cargando, setCargando] =
    useState(true);

  const [guardando, setGuardando] =
    useState(false);

  const [cambiandoEstado, setCambiandoEstado] =
    useState<number | null>(null);

  const [mensaje, setMensaje] =
    useState('');

  const [error, setError] =
    useState('');

  const [formulario, setFormulario] =
    useState<NuevoUsuario>({
      usuario: '',
      correo: '',
      contrasenia: '',
      idRol: 1,
    });

  const [editandoCorreo, setEditandoCorreo] =
    useState<number | null>(null);

  const [correoEditado, setCorreoEditado] =
    useState('');

  const [areas, setAreas] =
    useState<AreaOpcion[]>([]);

  const [guardandoArea, setGuardandoArea] =
    useState<number | null>(null);

  const [confirmar, dialogoConfirmacion] =
    useConfirmacion();

  /* Cambio de contraseña */
  const [usuarioClave, setUsuarioClave] =
    useState<Usuario | null>(null);

  /* Enlace con el usuario de Comercial 360 (código MASTERAUTO). */
  const [usuarioCodigo, setUsuarioCodigo] = useState<Usuario | null>(null);
  const [codigoEditado, setCodigoEditado] = useState('');
  const [errorCodigo, setErrorCodigo] = useState('');
  const [guardandoCodigo, setGuardandoCodigo] = useState(false);

  /* Motivo por el que no se pudo eliminar (se muestra en una ventana). */
  const [rechazoEliminar, setRechazoEliminar] = useState<{
    usuario: Usuario;
    mensaje: string;
  } | null>(null);
  const [nuevaClave, setNuevaClave] = useState('');
  const [repetirClave, setRepetirClave] = useState('');
  const [verClave, setVerClave] = useState(false);
  const [errorClave, setErrorClave] = useState('');
  const [guardandoClave, setGuardandoClave] = useState(false);

  const [usuarioNombre, setUsuarioNombre] = useState<Usuario | null>(null);
  const [nombreNuevo, setNombreNuevo] = useState('');
  const [errorNombre, setErrorNombre] = useState('');
  const [guardandoNombre, setGuardandoNombre] = useState(false);

  const [guardandoRol, setGuardandoRol] =
    useState<number | null>(null);

  const cargarDatos = useCallback(
    async () => {
      const token =
        localStorage.getItem(
          'access_token',
        );

      if (!token) {
        router.replace('/');
        return;
      }

      try {
        const respuestaPerfil =
          await fetch(
            `${process.env.NEXT_PUBLIC_API_URL}/auth/perfil`,
            {
              headers: {
                Authorization:
                  `Bearer ${token}`,
              },
            },
          );

        if (!respuestaPerfil.ok) {
          localStorage.removeItem(
            'access_token',
          );

          router.replace('/');
          return;
        }

        const dataPerfil =
          await respuestaPerfil.json();

        const perfilNormalizado: Perfil =
          dataPerfil.usuario &&
          typeof dataPerfil.usuario ===
            'object'
            ? dataPerfil.usuario
            : dataPerfil;

        const esAdministrador =
          perfilNormalizado.idRol === 7 ||
          perfilNormalizado.rol?.trim() ===
            'Administrador';

        if (!esAdministrador) {
          router.replace('/dashboard');
          return;
        }

        setPerfil(perfilNormalizado);

        const respuestaUsuarios =
          await fetch(
            `${process.env.NEXT_PUBLIC_API_URL}/usuarios`,
            {
              headers: {
                Authorization:
                  `Bearer ${token}`,
              },
            },
          );

        if (
          respuestaUsuarios.status ===
          401
        ) {
          localStorage.removeItem(
            'access_token',
          );

          router.replace('/');
          return;
        }

        if (
          respuestaUsuarios.status ===
          403
        ) {
          router.replace('/dashboard');
          return;
        }

        if (!respuestaUsuarios.ok) {
          setError(
            'No fue posible cargar los usuarios.',
          );
          return;
        }

        const usuariosData: Usuario[] =
          await respuestaUsuarios.json();

        setUsuarios(usuariosData);

        const respuestaAreas = await fetch(
          `${process.env.NEXT_PUBLIC_API_URL}/categorias/areas`,
          { headers: { Authorization: `Bearer ${token}` } },
        ).catch(() => null);

        if (respuestaAreas?.ok) {
          const dataAreas: AreaOpcion[] =
            await respuestaAreas.json();
          setAreas(dataAreas);
        }
      } catch {
        setError(
          'No fue posible conectar con el servidor.',
        );
      } finally {
        setCargando(false);
      }
    },
    [router],
  );

  useEffect(() => {
    cargarDatos();
  }, [cargarDatos]);

  async function crearUsuario(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    setMensaje('');
    setError('');

    const usuarioLimpio =
      formulario.usuario.trim();

    if (!usuarioLimpio) {
      setError(
        'Debe ingresar un nombre de usuario.',
      );
      return;
    }

    if (
      formulario.contrasenia.length < 6
    ) {
      setError(
        'La contraseña debe tener al menos 6 caracteres.',
      );
      return;
    }

    const token =
      localStorage.getItem(
        'access_token',
      );

    if (!token) {
      router.replace('/');
      return;
    }

    try {
      setGuardando(true);

      const respuesta =
        await fetch(
          `${process.env.NEXT_PUBLIC_API_URL}/usuarios`,
          {
            method: 'POST',

            headers: {
              'Content-Type':
                'application/json',

              Authorization:
                `Bearer ${token}`,
            },

            body: JSON.stringify({
              usuario:
                usuarioLimpio,

              ...(formulario.correo.trim()
                ? {
                    correo:
                      formulario.correo.trim(),
                  }
                : {}),

              contrasenia:
                formulario.contrasenia,

              idRol:
                formulario.idRol,
            }),
          },
        );

      if (respuesta.status === 401) {
        localStorage.removeItem(
          'access_token',
        );

        router.replace('/');
        return;
      }

      if (respuesta.status === 403) {
        setError(
          'No tiene permisos para crear usuarios.',
        );
        return;
      }

      if (!respuesta.ok) {
        const dataError =
          await respuesta.json();

        const mensajeError =
          Array.isArray(
            dataError.message,
          )
            ? dataError.message.join(
                ', ',
              )
            : dataError.message;

        setError(
          mensajeError ||
            'No fue posible crear el usuario.',
        );

        return;
      }

      setMensaje(
        `El usuario ${usuarioLimpio} fue creado correctamente.`,
      );

      setFormulario({
        usuario: '',
        correo: '',
        contrasenia: '',
        idRol: 1,
      });

      await cargarDatos();
    } catch {
      setError(
        'No fue posible conectar con el servidor.',
      );
    } finally {
      setGuardando(false);
    }
  }

  async function guardarCorreo(
    usuario: Usuario,
  ) {
    const token =
      localStorage.getItem(
        'access_token',
      );

    if (!token) {
      router.replace('/');
      return;
    }

    setMensaje('');
    setError('');

    try {
      const respuesta = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/usuarios/${usuario.id}/correo`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type':
              'application/json',
            Authorization:
              `Bearer ${token}`,
          },
          body: JSON.stringify({
            correo:
              correoEditado.trim() || null,
          }),
        },
      );

      if (!respuesta.ok) {
        const dataError = await respuesta
          .json()
          .catch(() => null);

        setError(
          Array.isArray(dataError?.message)
            ? dataError.message.join(', ')
            : dataError?.message ??
                'No fue posible actualizar el correo.',
        );
        return;
      }

      setMensaje(
        `Correo de ${usuario.usuario} actualizado.`,
      );
      setEditandoCorreo(null);
      await cargarDatos();
    } catch {
      setError(
        'No fue posible conectar con el servidor.',
      );
    }
  }

  /*
   * Área del usuario: define qué soluciones
   * "solo del área" puede ver.
   */
  async function cambiarArea(
    usuario: Usuario,
    valor: string,
  ) {
    const token =
      localStorage.getItem('access_token');

    if (!token) {
      router.replace('/');
      return;
    }

    setMensaje('');
    setError('');
    setGuardandoArea(usuario.id);

    try {
      const idArea = valor ? Number(valor) : null;

      const respuesta = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/usuarios/${usuario.id}/area`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ idArea }),
        },
      );

      if (!respuesta.ok) {
        const dataError = await respuesta
          .json()
          .catch(() => null);

        setError(
          dataError?.message ??
            'No fue posible actualizar el área.',
        );
        return;
      }

      setUsuarios((lista) =>
        lista.map((u) =>
          u.id === usuario.id
            ? { ...u, idArea }
            : u,
        ),
      );

      const nombre = areas.find(
        (a) => a.idArea === idArea,
      )?.nombre;

      setMensaje(
        nombre
          ? `${usuario.usuario} ahora pertenece a ${nombre}.`
          : `${usuario.usuario} ya no tiene área asignada.`,
      );
    } catch {
      setError(
        'No fue posible conectar con el servidor.',
      );
    } finally {
      setGuardandoArea(null);
    }
  }

  function abrirCambioNombre(usuario: Usuario) {
    setUsuarioNombre(usuario);
    setNombreNuevo(usuario.usuario);
    setErrorNombre('');
  }

  async function guardarNombre() {
    if (!usuarioNombre) return;

    const nuevo = nombreNuevo.trim();

    if (nuevo.length < 3) {
      setErrorNombre('El nombre de usuario debe tener al menos 3 caracteres.');
      return;
    }

    if (/\s/.test(nuevo)) {
      setErrorNombre('El nombre de usuario no puede contener espacios.');
      return;
    }

    if (nuevo === usuarioNombre.usuario) {
      setUsuarioNombre(null);
      return;
    }

    const token = localStorage.getItem('access_token');
    if (!token) {
      router.replace('/');
      return;
    }

    setGuardandoNombre(true);
    setErrorNombre('');

    try {
      const respuesta = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/usuarios/${usuarioNombre.id}/usuario`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ usuario: nuevo }),
        },
      );

      const data = await respuesta.json().catch(() => null);

      if (!respuesta.ok) {
        setErrorNombre(
          Array.isArray(data?.message)
            ? data.message.join(', ')
            : data?.message ?? 'No fue posible cambiar el nombre de usuario.',
        );
        return;
      }

      const esPropia = perfil?.sub === usuarioNombre.id;

      setUsuarios((lista) =>
        lista.map((u) => (u.id === usuarioNombre.id ? { ...u, usuario: data?.usuario ?? nuevo } : u)),
      );
      setMensaje(
        esPropia
          ? `Su nombre de usuario ahora es ${nuevo}. Úselo la próxima vez que inicie sesión.`
          : `El usuario ${usuarioNombre.usuario} ahora se llama ${nuevo}. Debe usar el nombre nuevo para iniciar sesión.`,
      );
      setError('');
      setUsuarioNombre(null);
    } catch {
      setErrorNombre('No fue posible conectar con el servidor.');
    } finally {
      setGuardandoNombre(false);
    }
  }

  function abrirCambioClave(usuario: Usuario) {
    setUsuarioClave(usuario);
    setNuevaClave('');
    setRepetirClave('');
    setVerClave(false);
    setErrorClave('');
  }

  async function guardarClave() {
    if (!usuarioClave) return;

    if (nuevaClave.length < 6) {
      setErrorClave('La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    if (nuevaClave !== repetirClave) {
      setErrorClave('Las contraseñas no coinciden.');
      return;
    }

    const token = localStorage.getItem('access_token');
    if (!token) {
      router.replace('/');
      return;
    }

    setGuardandoClave(true);
    setErrorClave('');

    try {
      const respuesta = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/usuarios/${usuarioClave.id}/contrasenia`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ contrasenia: nuevaClave }),
        },
      );

      if (!respuesta.ok) {
        const dataError = await respuesta.json().catch(() => null);
        setErrorClave(
          Array.isArray(dataError?.message)
            ? dataError.message.join(', ')
            : dataError?.message ?? 'No fue posible cambiar la contraseña.',
        );
        return;
      }

      setMensaje(`Contraseña de ${usuarioClave.usuario} actualizada.`);
      setError('');
      setUsuarioClave(null);
    } catch {
      setErrorClave('No fue posible conectar con el servidor.');
    } finally {
      setGuardandoClave(false);
    }
  }

  async function cambiarRol(usuario: Usuario, valor: string) {
    const idRol = Number(valor);
    if (!idRol || idRol === usuario.idRol) return;

    const aceptado = await confirmar({
      titulo: '¿Cambiar el rol?',
      mensaje: `${usuario.usuario} pasará de ${nombreRol(usuario)} a ${nombresRoles[idRol]}. Los cambios aplican la próxima vez que inicie sesión.`,
      textoConfirmar: 'Cambiar rol',
    });

    if (!aceptado) return;

    const token = localStorage.getItem('access_token');
    if (!token) {
      router.replace('/');
      return;
    }

    setMensaje('');
    setError('');
    setGuardandoRol(usuario.id);

    try {
      const respuesta = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/usuarios/${usuario.id}/rol`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ idRol }),
        },
      );

      if (!respuesta.ok) {
        const dataError = await respuesta.json().catch(() => null);
        setError(
          Array.isArray(dataError?.message)
            ? dataError.message.join(', ')
            : dataError?.message ?? 'No fue posible cambiar el rol.',
        );
        return;
      }

      setUsuarios((lista) =>
        lista.map((u) =>
          u.id === usuario.id ? { ...u, idRol, rol: undefined } : u,
        ),
      );
      setMensaje(`${usuario.usuario} ahora es ${nombresRoles[idRol]}.`);
    } catch {
      setError('No fue posible conectar con el servidor.');
    } finally {
      setGuardandoRol(null);
    }
  }

  async function cambiarEstadoUsuario(
    usuario: Usuario,
  ) {
    setMensaje('');
    setError('');

    if (
      perfil &&
      usuario.id === perfil.sub &&
      usuario.activo
    ) {
      setError(
        'No puede desactivar su propia cuenta.',
      );
      return;
    }

    const nuevoEstado =
      !usuario.activo;

    const accion =
      nuevoEstado
        ? 'activar'
        : 'desactivar';

    const confirmado = await confirmar({
      titulo: nuevoEstado
        ? '¿Activar usuario?'
        : '¿Desactivar usuario?',
      mensaje: nuevoEstado
        ? `${usuario.usuario} podrá volver a iniciar sesión.`
        : `${usuario.usuario} ya no podrá iniciar sesión hasta que lo active de nuevo.`,
      textoConfirmar: nuevoEstado ? 'Activar' : 'Desactivar',
      peligro: !nuevoEstado,
    });

    void accion;

    if (!confirmado) {
      return;
    }

    const token =
      localStorage.getItem(
        'access_token',
      );

    if (!token) {
      router.replace('/');
      return;
    }

    try {
      setCambiandoEstado(
        usuario.id,
      );

      const respuesta =
        await fetch(
          `${process.env.NEXT_PUBLIC_API_URL}/usuarios/${usuario.id}/estado`,
          {
            method: 'PATCH',

            headers: {
              'Content-Type':
                'application/json',

              Authorization:
                `Bearer ${token}`,
            },

            body: JSON.stringify({
              activo: nuevoEstado,
            }),
          },
        );

      if (respuesta.status === 401) {
        localStorage.removeItem(
          'access_token',
        );

        router.replace('/');
        return;
      }

      if (respuesta.status === 403) {
        setError(
          'No tiene permisos para cambiar el estado de usuarios.',
        );
        return;
      }

      if (!respuesta.ok) {
        const dataError =
          await respuesta.json();

        const mensajeError =
          Array.isArray(
            dataError.message,
          )
            ? dataError.message.join(
                ', ',
              )
            : dataError.message;

        setError(
          mensajeError ||
            'No fue posible cambiar el estado del usuario.',
        );

        return;
      }

      setMensaje(
        nuevoEstado
          ? `El usuario ${usuario.usuario} fue activado correctamente.`
          : `El usuario ${usuario.usuario} fue desactivado correctamente.`,
      );

      await cargarDatos();
    } catch {
      setError(
        'No fue posible conectar con el servidor.',
      );
    } finally {
      setCambiandoEstado(null);
    }
  }

  function abrirCodigo360(usuario: Usuario) {
    setCodigoEditado(usuario.codigoMasterauto ?? '');
    setErrorCodigo('');
    setUsuarioCodigo(usuario);
  }

  async function guardarCodigo360() {
    if (!usuarioCodigo) return;
    const token = localStorage.getItem('access_token');
    if (!token) {
      router.replace('/');
      return;
    }

    setGuardandoCodigo(true);
    setErrorCodigo('');
    const codigo = codigoEditado.trim();

    try {
      const respuesta = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/usuarios/${usuarioCodigo.id}/codigo-masterauto`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ codigoMasterauto: codigo || null }),
        },
      );
      if (!respuesta.ok) {
        const dataError = await respuesta.json().catch(() => null);
        setErrorCodigo(
          Array.isArray(dataError?.message)
            ? dataError.message.join(', ')
            : dataError?.message ?? 'No fue posible guardar el código.',
        );
        return;
      }

      setUsuarios((lista) =>
        lista.map((u) =>
          u.id === usuarioCodigo.id ? { ...u, codigoMasterauto: codigo || null } : u,
        ),
      );
      setMensaje(
        codigo
          ? `${usuarioCodigo.usuario} quedó enlazado con el usuario ${codigo} de Comercial 360.`
          : `Se quitó el enlace de ${usuarioCodigo.usuario} con Comercial 360.`,
      );
      setError('');
      setUsuarioCodigo(null);
    } catch {
      setErrorCodigo('No fue posible conectar con el servidor.');
    } finally {
      setGuardandoCodigo(false);
    }
  }

  async function eliminarUsuario(usuario: Usuario) {
    setMensaje('');
    setError('');

    const confirmado = await confirmar({
      titulo: '¿Eliminar usuario?',
      mensaje: `Se eliminará definitivamente a ${usuario.usuario}. Solo es posible si no tiene tickets creados o asignados ni participación en el historial; en ese caso, desactívelo. Esta acción no se puede deshacer.`,
      textoConfirmar: 'Eliminar',
      peligro: true,
    });
    if (!confirmado) return;

    const token = localStorage.getItem('access_token');
    if (!token) {
      router.replace('/');
      return;
    }

    setCambiandoEstado(usuario.id);

    try {
      const respuesta = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/usuarios/${usuario.id}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        },
      );

      if (respuesta.status === 401) {
        localStorage.removeItem('access_token');
        router.replace('/');
        return;
      }

      if (!respuesta.ok) {
        const dataError = await respuesta.json().catch(() => null);
        setRechazoEliminar({
          usuario,
          mensaje: Array.isArray(dataError?.message)
            ? dataError.message.join(', ')
            : dataError?.message ?? 'No fue posible eliminar el usuario.',
        });
        return;
      }

      setMensaje(`El usuario ${usuario.usuario} fue eliminado.`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      await cargarDatos();
    } catch {
      setRechazoEliminar({
        usuario,
        mensaje: 'No fue posible conectar con el servidor.',
      });
    } finally {
      setCambiandoEstado(null);
    }
  }

  function nombreRol(
    usuario: Usuario,
  ) {
    return (
      usuario.rol?.nombre ??
      nombresRoles[usuario.idRol] ??
      `Rol ${usuario.idRol}`
    );
  }

  function formatearFecha(
    fecha?: string,
  ) {
    if (!fecha) {
      return '-';
    }

    return new Date(
      fecha,
    ).toLocaleString('es-GT');
  }

  if (cargando) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F5F6F8]">
        <p className="text-[#61605E]">
          Cargando...
        </p>
      </main>
    );
  }

  if (!perfil) {
    return null;
  }

  return (
    <AppShell perfil={perfil}>
      {dialogoConfirmacion}

      {usuarioNombre && (
        <Dialogo
          titulo="Cambiar nombre de usuario"
          onCerrar={() => !guardandoNombre && setUsuarioNombre(null)}
          pie={
            <>
              <button
                type="button"
                onClick={() => setUsuarioNombre(null)}
                disabled={guardandoNombre}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={guardarNombre}
                disabled={guardandoNombre}
                className="rounded-lg bg-[#1F4697] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-900 disabled:opacity-60"
              >
                {guardandoNombre ? 'Guardando…' : 'Guardar'}
              </button>
            </>
          }
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              guardarNombre();
            }}
            className="space-y-3"
          >
            <p className="text-sm text-slate-600">
              El usuario deberá usar el nombre nuevo para iniciar sesión. Su contraseña, rol, área y tickets no cambian.
            </p>
            <div>
              <label htmlFor="nombreUsuarioNuevo" className="mb-1 block text-sm font-semibold text-slate-700">
                Nombre de usuario
              </label>
              <input
                id="nombreUsuarioNuevo"
                autoFocus
                autoComplete="off"
                value={nombreNuevo}
                onChange={(e) => setNombreNuevo(e.target.value)}
                maxLength={100}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none focus:border-[#1F4697] focus:ring-2 focus:ring-blue-100"
              />
            </div>
            {errorNombre && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{errorNombre}</p>}
            <button type="submit" className="hidden" />
          </form>
        </Dialogo>
      )}

      {usuarioCodigo && (
        <Dialogo
          titulo="Enlace con Comercial 360"
          onCerrar={() => !guardandoCodigo && setUsuarioCodigo(null)}
          pie={
            <>
              <button
                type="button"
                onClick={() => setUsuarioCodigo(null)}
                disabled={guardandoCodigo}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={guardarCodigo360}
                disabled={guardandoCodigo}
                className="rounded-lg bg-[#1F4697] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-900 disabled:opacity-60"
              >
                {guardandoCodigo ? 'Guardando…' : 'Guardar'}
              </button>
            </>
          }
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              guardarCodigo360();
            }}
            className="space-y-3"
          >
            <p className="text-sm text-slate-600">
              Con este código, <strong>{usuarioCodigo.usuario}</strong> entra a la plataforma desde
              Comercial 360 sin volver a iniciar sesión. Déjelo vacío para quitar el enlace.
            </p>
            <div>
              <label htmlFor="codigo360" className="mb-1 block text-sm font-semibold text-slate-700">
                Usuario de Comercial 360 (código MASTERAUTO)
              </label>
              <input
                id="codigo360"
                autoFocus
                autoComplete="off"
                value={codigoEditado}
                onChange={(e) => setCodigoEditado(e.target.value)}
                maxLength={50}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none focus:border-[#1F4697] focus:ring-2 focus:ring-blue-100"
              />
            </div>
            {errorCodigo && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{errorCodigo}</p>}
            <button type="submit" className="hidden" />
          </form>
        </Dialogo>
      )}

      {rechazoEliminar && (
        <Dialogo
          titulo="No se puede eliminar el usuario"
          onCerrar={() => setRechazoEliminar(null)}
          pie={
            <>
              <button
                type="button"
                onClick={() => setRechazoEliminar(null)}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cerrar
              </button>
              {rechazoEliminar.usuario.activo && (
                <button
                  type="button"
                  onClick={() => {
                    const u = rechazoEliminar.usuario;
                    setRechazoEliminar(null);
                    cambiarEstadoUsuario(u);
                  }}
                  className="rounded-lg bg-[#EC2328] px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
                >
                  Desactivar usuario
                </button>
              )}
            </>
          }
        >
          <p className="text-sm leading-6 text-slate-600">{rechazoEliminar.mensaje}</p>
          {!rechazoEliminar.usuario.activo && (
            <p className="mt-2 text-sm text-slate-500">
              El usuario ya está desactivado, así que no puede iniciar sesión.
            </p>
          )}
        </Dialogo>
      )}

      {usuarioClave && (
        <Dialogo
          titulo="Cambiar contraseña"
          onCerrar={() => !guardandoClave && setUsuarioClave(null)}
          pie={
            <>
              <button
                type="button"
                onClick={() => setUsuarioClave(null)}
                disabled={guardandoClave}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={guardarClave}
                disabled={guardandoClave}
                className="rounded-lg bg-[#1F4697] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-900 disabled:opacity-60"
              >
                {guardandoClave ? 'Guardando…' : 'Guardar contraseña'}
              </button>
            </>
          }
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              guardarClave();
            }}
            className="space-y-3"
          >
            <p className="text-sm text-slate-600">
              Nueva contraseña para <span className="font-semibold text-slate-900">{usuarioClave.usuario}</span>.
            </p>
            <div>
              <label htmlFor="nuevaClave" className="mb-1 block text-sm font-semibold text-slate-700">Nueva contraseña</label>
              <input
                id="nuevaClave"
                type={verClave ? 'text' : 'password'}
                autoComplete="new-password"
                autoFocus
                value={nuevaClave}
                onChange={(e) => setNuevaClave(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none focus:border-[#1F4697] focus:ring-2 focus:ring-blue-100"
              />
            </div>
            <div>
              <label htmlFor="repetirClave" className="mb-1 block text-sm font-semibold text-slate-700">Confirmar contraseña</label>
              <input
                id="repetirClave"
                type={verClave ? 'text' : 'password'}
                autoComplete="new-password"
                value={repetirClave}
                onChange={(e) => setRepetirClave(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none focus:border-[#1F4697] focus:ring-2 focus:ring-blue-100"
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <input type="checkbox" checked={verClave} onChange={(e) => setVerClave(e.target.checked)} className="h-4 w-4 accent-[#1F4697]" />
              Mostrar contraseña
            </label>
            {errorClave && (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{errorClave}</p>
            )}
            <button type="submit" className="hidden" />
          </form>
        </Dialogo>
      )}

      <section className="mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-8 lg:px-8">
        <div className="mb-8">
          <p className="mb-1 text-sm font-semibold text-[#EC2328]">
            Administración
          </p>

          <h1 className="text-2xl font-bold text-[#1F4697] sm:text-3xl">
            Usuarios
          </h1>

          <p className="mt-2 text-[#61605E]">
            Cree usuarios y administre las
            cuentas registradas en el sistema.
          </p>
        </div>

        {mensaje && (
          <div className="mb-6 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-700">
            {mensaje}
          </div>
        )}

        {error && (
          <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
            {error}
          </div>
        )}

        <div className="grid gap-6 2xl:grid-cols-[340px_1fr]">
          {/* CREAR USUARIO */}
          <div>
            <form
              onSubmit={crearUsuario}
              autoComplete="off"
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
            >
              <div className="mb-5 h-1 w-12 rounded-full bg-[#EC2328]" />

              <h2 className="text-xl font-bold text-[#1F4697]">
                Crear usuario
              </h2>

              <p className="mt-1 text-sm text-[#61605E]">
                Ingrese los datos de la
                nueva cuenta.
              </p>

              <div className="mt-6">
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Usuario
                </label>

                <input
                  type="text"
                  name="nuevo-usuario"
                  autoComplete="off"
                  value={
                    formulario.usuario
                  }
                  onChange={(event) =>
                    setFormulario({
                      ...formulario,

                      usuario:
                        event.target
                          .value,
                    })
                  }
                  placeholder="Ejemplo: tecnico2"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none transition focus:border-[#1F4697] focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div className="mt-4">
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Correo electrónico
                </label>

                <input
                  type="email"
                  name="nuevo-correo"
                  autoComplete="off"
                  value={
                    formulario.correo
                  }
                  onChange={(event) =>
                    setFormulario({
                      ...formulario,
                      correo:
                        event.target
                          .value,
                    })
                  }
                  placeholder="nombre@grupomaster.com.gt"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none transition focus:border-[#1F4697] focus:ring-2 focus:ring-blue-100"
                />

                <p className="mt-1 text-xs text-slate-500">
                  Se usa para enviar las
                  notificaciones de tickets.
                </p>
              </div>

              <div className="mt-4">
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Contraseña
                </label>

                <input
                  type="password"
                  name="nueva-contrasenia"
                  autoComplete="new-password"
                  value={
                    formulario.contrasenia
                  }
                  onChange={(event) =>
                    setFormulario({
                      ...formulario,

                      contrasenia:
                        event.target
                          .value,
                    })
                  }
                  placeholder="Mínimo 6 caracteres"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none transition focus:border-[#1F4697] focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div className="mt-4">
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Rol
                </label>

                <select
                  value={
                    formulario.idRol
                  }
                  onChange={(event) =>
                    setFormulario({
                      ...formulario,

                      idRol: Number(
                        event.target
                          .value,
                      ),
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none transition focus:border-[#1F4697]"
                >
                  <option value={1}>
                    Solicitante
                  </option>

                  <option value={2}>
                    Técnico
                  </option>

                  <option value={6}>
                    Supervisor
                  </option>

                  <option value={7}>
                    Administrador
                  </option>
                </select>
              </div>

              <button
                type="submit"
                disabled={guardando}
                className="mt-6 w-full rounded-lg bg-[#1F4697] px-4 py-3 font-semibold text-white transition hover:bg-blue-900 disabled:cursor-not-allowed disabled:bg-slate-400"
              >
                {guardando
                  ? 'Creando...'
                  : 'Crear usuario'}
              </button>
            </form>

            <div className="mt-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-sm font-semibold text-[#1F4697]">
                Roles disponibles
              </p>

              <p className="mt-2 text-sm leading-6 text-[#61605E]">
                Solicitante, Técnico,
                Supervisor y Administrador.
              </p>
            </div>
          </div>

          {/* LISTADO */}
          <div>
            <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-[#1F4697]">
                  Usuarios registrados
                </h2>

                <p className="mt-1 text-sm text-[#61605E]">
                  Consulte y administre el
                  acceso de los usuarios.
                </p>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white px-4 py-2 shadow-sm">
                <p className="text-xs text-[#61605E]">
                  Total de usuarios
                </p>

                <p className="text-xl font-bold text-[#1F4697]">
                  {usuarios.length}
                </p>
              </div>
            </div>

            {usuarios.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-10 text-center shadow-sm">
                <p className="text-[#61605E]">
                  No hay usuarios
                  registrados.
                </p>
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px]">
                    <thead className="border-b border-slate-200 bg-slate-50">
                      <tr>
                        <th className="hidden whitespace-nowrap px-4 py-3.5 text-left text-sm font-semibold text-[#1F4697]">
                          ID
                        </th>

                        <th className="px-4 py-3.5 text-left text-sm font-semibold text-[#1F4697]">
                          Usuario
                        </th>

                        <th className="px-4 py-3.5 text-left text-sm font-semibold text-[#1F4697]">
                          Correo
                        </th>

                        <th className="px-4 py-3.5 text-left text-sm font-semibold text-[#1F4697]">
                          Rol
                        </th>

                        <th className="px-4 py-3.5 text-left text-sm font-semibold text-[#1F4697]">
                          Área
                        </th>

                        <th className="px-4 py-3.5 text-left text-sm font-semibold text-[#1F4697]">
                          Estado
                        </th>

                        <th className="hidden whitespace-nowrap px-4 py-3.5 text-left text-sm font-semibold text-[#1F4697]">
                          Fecha de creación
                        </th>

                        <th className="px-4 py-3.5 text-left text-sm font-semibold text-[#1F4697]">
                          Acciones
                        </th>
                      </tr>
                    </thead>

                    <tbody>
                      {usuarios.map(
                        (usuario) => {
                          const esCuentaActual =
                            perfil.sub ===
                            usuario.id;

                          return (
                            <tr
                              key={
                                usuario.id
                              }
                              className="border-b border-slate-100 transition hover:bg-slate-50 last:border-0"
                            >
                              <td className="hidden px-4 py-3.5 font-medium text-slate-600">
                                {
                                  usuario.id
                                }
                              </td>

                              <td
                                className="px-4 py-3.5 font-semibold text-slate-900"
                                title={`Creado: ${formatearFecha(usuario.fechaCreacion)}`}
                              >
                                {
                                  usuario.usuario
                                }

                                <button
                                  type="button"
                                  onClick={() => abrirCambioNombre(usuario)}
                                  title="Cambiar nombre de usuario"
                                  aria-label={`Cambiar nombre de usuario de ${usuario.usuario}`}
                                  className="ml-1.5 inline-flex h-6 w-6 items-center justify-center rounded-md align-middle text-slate-400 transition hover:bg-blue-50 hover:text-[#1F4697]"
                                >
                                  <svg viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5" aria-hidden="true">
                                    <path d="M13.586 3.586a2 2 0 1 1 2.828 2.828l-.793.793-2.828-2.828.793-.793ZM11.379 5.793 3 14.172V17h2.828l8.38-8.379-2.83-2.828Z" />
                                  </svg>
                                </button>

                                {esCuentaActual && (
                                  <span className="ml-2 rounded-full bg-blue-50 px-2 py-1 text-xs font-medium text-[#1F4697]">
                                    Usted
                                  </span>
                                )}

                                {usuario.nombre && (
                                  <span className="mt-0.5 block text-xs font-normal text-slate-500">
                                    {usuario.nombre}
                                  </span>
                                )}

                                {usuario.codigoMasterauto && (
                                  <span
                                    title="Usuario enlazado con Comercial 360"
                                    className="mt-1 inline-block rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700"
                                  >
                                    360: {usuario.codigoMasterauto}
                                  </span>
                                )}
                              </td>

                              <td className="px-4 py-3.5 text-sm text-slate-700">
                                {editandoCorreo ===
                                usuario.id ? (
                                  <div className="flex min-w-64 items-center gap-2">
                                    <input
                                      type="email"
                                      value={
                                        correoEditado
                                      }
                                      onChange={(event) =>
                                        setCorreoEditado(
                                          event.target
                                            .value,
                                        )
                                      }
                                      placeholder="correo@grupomaster.com.gt"
                                      className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm outline-none focus:border-[#1F4697]"
                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        guardarCorreo(
                                          usuario,
                                        )
                                      }
                                      className="rounded-lg bg-[#1F4697] px-3 py-1.5 text-xs font-semibold text-white"
                                    >
                                      Guardar
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setEditandoCorreo(
                                          null,
                                        )
                                      }
                                      className="text-xs text-slate-500 hover:underline"
                                    >
                                      Cancelar
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditandoCorreo(
                                        usuario.id,
                                      );
                                      setCorreoEditado(
                                        usuario.correo ??
                                          '',
                                      );
                                    }}
                                    className="text-left hover:underline"
                                    title="Editar correo"
                                  >
                                    {usuario.correo || (
                                      <span className="text-amber-600">
                                        Agregar correo
                                      </span>
                                    )}
                                  </button>
                                )}
                              </td>

                              <td className="px-4 py-3.5 text-slate-700">
                                {esCuentaActual ? (
                                  <span title="No puede cambiar el rol de su propia cuenta">
                                    {nombreRol(usuario)}
                                  </span>
                                ) : (
                                  <select
                                    aria-label={`Rol de ${usuario.usuario}`}
                                    value={usuario.idRol}
                                    disabled={guardandoRol === usuario.id}
                                    onChange={(e) =>
                                      cambiarRol(usuario, e.target.value)
                                    }
                                    className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-700 outline-none focus:border-[#1F4697] disabled:opacity-50"
                                  >
                                    {Object.entries(nombresRoles).map(([id, nombre]) => (
                                      <option key={id} value={id}>
                                        {nombre}
                                      </option>
                                    ))}
                                  </select>
                                )}
                              </td>

                              <td className="px-4 py-3.5">
                                <select
                                  aria-label={`Área de ${usuario.usuario}`}
                                  value={usuario.idArea ?? ''}
                                  disabled={guardandoArea === usuario.id}
                                  onChange={(e) =>
                                    cambiarArea(
                                      usuario,
                                      e.target.value,
                                    )
                                  }
                                  className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-700 outline-none focus:border-[#1F4697] disabled:opacity-50"
                                >
                                  <option value="">Sin área</option>
                                  {areas.map((a) => (
                                    <option key={a.idArea} value={a.idArea}>
                                      {a.nombre}
                                    </option>
                                  ))}
                                </select>
                              </td>

                              <td className="px-4 py-3.5">
                                {usuario.activo ? (
                                  <span className="rounded-full bg-green-50 px-3 py-1 text-xs font-semibold text-green-700">
                                    Activo
                                  </span>
                                ) : (
                                  <span className="rounded-full bg-red-50 px-3 py-1 text-xs font-semibold text-red-700">
                                    Inactivo
                                  </span>
                                )}
                              </td>

                              <td className="hidden whitespace-nowrap px-4 py-3.5 text-sm text-[#61605E]">
                                {formatearFecha(
                                  usuario.fechaCreacion,
                                )}
                              </td>

                              <td className="px-4 py-3.5">
                                <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => abrirCambioClave(usuario)}
                                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-[#1F4697] transition hover:bg-blue-50"
                                >
                                  Contraseña
                                </button>
                                {esCuentaActual &&
                                usuario.activo ? (
                                  <span className="text-xs font-medium text-slate-400">
                                    Cuenta actual
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={
                                      cambiandoEstado ===
                                      usuario.id
                                    }
                                    onClick={() =>
                                      cambiarEstadoUsuario(
                                        usuario,
                                      )
                                    }
                                    className={
                                      usuario.activo
                                        ? 'rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-semibold text-[#EC2328] transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50'
                                        : 'rounded-lg border border-green-200 bg-white px-4 py-2 text-sm font-semibold text-green-700 transition hover:bg-green-50 disabled:cursor-not-allowed disabled:opacity-50'
                                    }
                                  >
                                    {cambiandoEstado ===
                                    usuario.id
                                      ? 'Procesando...'
                                      : usuario.activo
                                        ? 'Desactivar'
                                        : 'Activar'}
                                  </button>
                                )}
                                {!esCuentaActual && (
                                  <button
                                    type="button"
                                    disabled={cambiandoEstado === usuario.id}
                                    onClick={() => eliminarUsuario(usuario)}
                                    className="rounded-lg border border-red-600 bg-red-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                                  >
                                    Eliminar
                                  </button>
                                )}
                                </div>
                              </td>
                            </tr>
                          );
                        },
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    </AppShell>
  );
}