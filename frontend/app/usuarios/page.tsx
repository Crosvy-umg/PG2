'use client';

import {
  FormEvent,
  useCallback,
  useEffect,
  useState,
} from 'react';

import { useRouter } from 'next/navigation';

import AppShell from '../../components/AppShell';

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

    const confirmado =
      window.confirm(
        `¿Está seguro de ${accion} al usuario ${usuario.usuario}?`,
      );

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

        <div className="grid gap-6 xl:grid-cols-[360px_1fr]">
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
                  <table className="w-full min-w-[860px]">
                    <thead className="border-b border-slate-200 bg-slate-50">
                      <tr>
                        <th className="whitespace-nowrap px-5 py-4 text-left text-sm font-semibold text-[#1F4697]">
                          ID
                        </th>

                        <th className="px-5 py-4 text-left text-sm font-semibold text-[#1F4697]">
                          Usuario
                        </th>

                        <th className="px-5 py-4 text-left text-sm font-semibold text-[#1F4697]">
                          Correo
                        </th>

                        <th className="px-5 py-4 text-left text-sm font-semibold text-[#1F4697]">
                          Rol
                        </th>

                        <th className="px-5 py-4 text-left text-sm font-semibold text-[#1F4697]">
                          Área
                        </th>

                        <th className="px-5 py-4 text-left text-sm font-semibold text-[#1F4697]">
                          Estado
                        </th>

                        <th className="whitespace-nowrap px-5 py-4 text-left text-sm font-semibold text-[#1F4697]">
                          Fecha de creación
                        </th>

                        <th className="px-5 py-4 text-left text-sm font-semibold text-[#1F4697]">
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
                              <td className="px-5 py-4 font-medium text-slate-600">
                                {
                                  usuario.id
                                }
                              </td>

                              <td className="px-5 py-4 font-semibold text-slate-900">
                                {
                                  usuario.usuario
                                }

                                {esCuentaActual && (
                                  <span className="ml-2 rounded-full bg-blue-50 px-2 py-1 text-xs font-medium text-[#1F4697]">
                                    Usted
                                  </span>
                                )}
                              </td>

                              <td className="px-5 py-4 text-sm text-slate-700">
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

                              <td className="px-5 py-4 text-slate-700">
                                {nombreRol(
                                  usuario,
                                )}
                              </td>

                              <td className="px-5 py-4">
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

                              <td className="px-5 py-4">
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

                              <td className="whitespace-nowrap px-5 py-4 text-sm text-[#61605E]">
                                {formatearFecha(
                                  usuario.fechaCreacion,
                                )}
                              </td>

                              <td className="px-5 py-4">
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