'use client';

import {
  ChangeEvent,
  ClipboardEvent,
  DragEvent,
  useCallback,
  useEffect,
  useState,
} from 'react';

import {
  useParams,
  useRouter,
} from 'next/navigation';

import AppShell from '../../../components/AppShell';

import PanelAsignacion from '@/components/PanelAsignacion';

import PanelClasificacion from '@/components/PanelClasificacion';

import { rutaCategoria } from '@/lib/categoria';

import SolucionesSugeridas from '@/components/SolucionesSugeridas';

interface Perfil {
  sub: number;
  usuario: string;
  idRol: number;
  rol: string;
}

interface Ticket {
  idTicket: number;
  codigo: string;
  titulo: string;
  descripcion: string;
  impacto: string;
  urgencia: string;

  fechaCreacion: string;
  fechaActualizacion: string;
  fechaCierre: string | null;

  resolucion: string | null;
  fechaResolucion: string | null;

  solicitante: {
    id: number;
    usuario: string;
  } | null;

  correoSolicitante?: string | null;

  origen?: string;

  tecnico: {
    id: number;
    usuario: string;
  } | null;

  area?: {
    idArea: number;
    nombre: string;
  } | null;

  categoria: {
    padre?: { nombre: string } | null;
    idCategoria: number;
    nombre: string;
  };

  prioridad: {
    idPrioridad: number;
    nombre: string;
    nivel: number;
  } | null;

  estado: {
    idEstado: number;
    nombre: string;
  };
}

interface Bitacora {
  idBitacora: number;
  idTicket: number;
  idUsuario: number;
  accion: string;
  detalle: string;
  fecha: string;

  usuario: {
    id: number;
    usuario: string;
  };
}

interface Comentario {
  idComentario: number;
  idTicket: number;
  idUsuario: number;
  mensaje: string;
  fechaCreacion: string;

  usuario: {
    id: number;
    usuario: string;

    rol?: {
      idRol: number;
      nombre: string;
    };
  };
}

interface Adjunto {
  idAdjunto: number;
  idTicket: number;
  nombreOriginal: string;
  nombreArchivo: string;
  tipoMime: string;
  tamano: number;
  ruta: string;
  idUsuario: number;
  fechaCreacion: string;

  usuario?: {
    id: number;
    usuario: string;
  };
}

interface OpcionEstado {
  idEstado: number;
  nombre: string;
}

export default function DetalleTicketPage() {
  const router = useRouter();

  const params =
    useParams<{ id: string }>();

  const idTicket = params.id;

  const [perfil, setPerfil] =
    useState<Perfil | null>(null);

  const [ticket, setTicket] =
    useState<Ticket | null>(null);

  const [bitacora, setBitacora] =
    useState<Bitacora[]>([]);

  const [comentarios, setComentarios] =
    useState<Comentario[]>([]);

  const [adjuntos, setAdjuntos] =
    useState<Adjunto[]>([]);

  const [
    abriendoAdjunto,
    setAbriendoAdjunto,
  ] = useState<number | null>(null);

  const [
    adjuntoVista,
    setAdjuntoVista,
  ] = useState<Adjunto | null>(null);

  const [
    urlVistaAdjunto,
    setUrlVistaAdjunto,
  ] = useState('');

  const [
    archivosPendientes,
    setArchivosPendientes,
  ] = useState<File[]>([]);

  const [
    subiendoAdjuntos,
    setSubiendoAdjuntos,
  ] = useState(false);

  const [
    arrastrandoAdjunto,
    setArrastrandoAdjunto,
  ] = useState(false);

  const [
    mensajeAdjuntos,
    setMensajeAdjuntos,
  ] = useState('');

  const [
    mensajeAdjuntosExito,
    setMensajeAdjuntosExito,
  ] = useState('');

  const [cargando, setCargando] =
    useState(true);

  const [actualizando, setActualizando] =
    useState(false);

  const [
    enviandoComentario,
    setEnviandoComentario,
  ] = useState(false);

  const [
    procesandoConfirmacion,
    setProcesandoConfirmacion,
  ] = useState(false);

  const [mensaje, setMensaje] =
    useState('');

  const [mensajeExito, setMensajeExito] =
    useState('');

  const [
    nuevoComentario,
    setNuevoComentario,
  ] = useState('');

  const [
    mensajeComentario,
    setMensajeComentario,
  ] = useState('');

  const [
    mensajeComentarioExito,
    setMensajeComentarioExito,
  ] = useState('');

  const [
    estadoSeleccionado,
    setEstadoSeleccionado,
  ] = useState('');

  const [
    resolucionTecnica,
    setResolucionTecnica,
  ] = useState('');

  const [
    mostrarReapertura,
    setMostrarReapertura,
  ] = useState(false);

  const [
    motivoReapertura,
    setMotivoReapertura,
  ] = useState('');

  function rutaListadoPorRol(
    perfilActual: Perfil,
  ) {
    if (
      perfilActual.idRol === 1 ||
      perfilActual.rol?.trim() ===
        'Solicitante'
    ) {
      return '/tickets/mis-tickets';
    }

    if (
      perfilActual.idRol === 2 ||
      perfilActual.rol?.trim() ===
        'Técnico'
    ) {
      return '/tickets/asignados';
    }

    if (
      perfilActual.idRol === 6 ||
      perfilActual.rol?.trim() ===
        'Supervisor'
    ) {
      return '/tickets/todos';
    }

    if (
      perfilActual.idRol === 7 ||
      perfilActual.rol?.trim() ===
        'Administrador'
    ) {
      return '/tickets/todos';
    }

    return '/dashboard';
  }

  const cargarInformacion = useCallback(
    async (mostrarCarga = true) => {
      if (mostrarCarga) {
        setCargando(true);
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
        /*
         * 1. Consultar perfil
         */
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

        setPerfil(
          perfilNormalizado,
        );

        /*
         * 2. Consultar:
         *
         * - Ticket
         * - Bitácora
         * - Comentarios
         * - Adjuntos
         */
        const [
          respuestaTicket,
          respuestaBitacora,
          respuestaComentarios,
          respuestaAdjuntos,
        ] = await Promise.all([
          fetch(
            `${process.env.NEXT_PUBLIC_API_URL}/tickets/${idTicket}`,
            {
              headers: {
                Authorization:
                  `Bearer ${token}`,
              },
            },
          ),

          fetch(
            `${process.env.NEXT_PUBLIC_API_URL}/tickets/${idTicket}/bitacora`,
            {
              headers: {
                Authorization:
                  `Bearer ${token}`,
              },
            },
          ),

          fetch(
            `${process.env.NEXT_PUBLIC_API_URL}/tickets/${idTicket}/comentarios`,
            {
              headers: {
                Authorization:
                  `Bearer ${token}`,
              },
            },
          ),

          fetch(
            `${process.env.NEXT_PUBLIC_API_URL}/tickets/${idTicket}/adjuntos`,
            {
              headers: {
                Authorization:
                  `Bearer ${token}`,
              },
            },
          ),
        ]);

        if (
          respuestaTicket.status === 401
        ) {
          localStorage.removeItem(
            'access_token',
          );

          router.replace('/');
          return;
        }

        if (
          respuestaTicket.status === 403
        ) {
          router.replace(
            rutaListadoPorRol(
              perfilNormalizado,
            ),
          );

          return;
        }

        if (!respuestaTicket.ok) {
          setMensaje(
            'No fue posible cargar el ticket.',
          );

          return;
        }

        const ticketData: Ticket =
          await respuestaTicket.json();

        setTicket(ticketData);

        if (respuestaBitacora.ok) {
          const bitacoraData: Bitacora[] =
            await respuestaBitacora.json();

          setBitacora(
            bitacoraData,
          );
        } else {
          setBitacora([]);
        }

        if (respuestaComentarios.ok) {
          const comentariosData:
            Comentario[] =
            await respuestaComentarios.json();

          setComentarios(
            comentariosData,
          );
        } else {
          setComentarios([]);
        }

        if (respuestaAdjuntos.ok) {
          const adjuntosData:
            Adjunto[] =
            await respuestaAdjuntos.json();

          setAdjuntos(
            adjuntosData,
          );
        } else {
          setAdjuntos([]);
        }
      } catch {
        setMensaje(
          'No fue posible conectar con el servidor.',
        );
      } finally {
        if (mostrarCarga) {
          setCargando(false);
        }
      }
    },
    [idTicket, router],
  );

  useEffect(() => {
    cargarInformacion();
  }, [cargarInformacion]);

  function obtenerEstadosPermitidos(
    idEstadoActual: number,
  ): OpcionEstado[] {
    const nombres: Record<number, string> = {
      2: 'En revisión',
      3: 'En atención',
      4: 'Pendiente',
      5: 'Resuelto',
      6: 'Cerrado',
    };

    /*
     * Cualquier agente puede mover el ticket:
     * abiertos -> revisión / atención / pendiente / resuelto
     * Resuelto -> Cerrado o reabrir (En atención)
     * Cerrado  -> reabrir (En atención)
     */
    const transiciones: Record<number, number[]> = {
      1: [2, 3, 4, 5],
      2: [3, 4, 5],
      3: [2, 4, 5],
      4: [2, 3, 5],
      5: [6, 3],
      6: [3],
    };

    return (transiciones[idEstadoActual] ?? []).map(
      (idEstado) => ({
        idEstado,
        nombre:
          idEstado === 3 &&
          [5, 6].includes(idEstadoActual)
            ? 'Reabrir (En atención)'
            : nombres[idEstado],
      }),
    );
  }

  async function actualizarEstado() {
    if (!ticket) {
      return;
    }

    if (!estadoSeleccionado) {
      setMensaje(
        'Seleccione el nuevo estado del ticket.',
      );

      return;
    }

    const idEstadoNuevo =
      Number(estadoSeleccionado);

    /*
     * Para marcar como Resuelto,
     * el técnico debe explicar
     * qué solución aplicó.
     */
    if (
      idEstadoNuevo === 5 &&
      !resolucionTecnica.trim()
    ) {
      setMensaje(
        'Escriba la solución aplicada antes de marcar el ticket como Resuelto.',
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

    setActualizando(true);
    setMensaje('');
    setMensajeExito('');

    try {
      const body: {
        idEstado: number;
        resolucion?: string;
        motivo?: string;
      } = {
        idEstado: idEstadoNuevo,
      };

      const esReapertura =
        idEstadoNuevo === 3 &&
        !!ticket &&
        [5, 6].includes(
          ticket.estado.idEstado,
        );

      if (
        esReapertura &&
        resolucionTecnica.trim()
      ) {
        body.motivo =
          resolucionTecnica.trim();
      }

      if (idEstadoNuevo === 5) {
        body.resolucion =
          resolucionTecnica.trim();
      }

      const respuesta = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/tickets/${idTicket}/estado`,
        {
          method: 'PATCH',

          headers: {
            'Content-Type':
              'application/json',

            Authorization:
              `Bearer ${token}`,
          },

          body: JSON.stringify(body),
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
        setMensaje(
          'No tiene permisos para cambiar el estado de este ticket.',
        );

        return;
      }

      if (!respuesta.ok) {
        const errorData =
          await respuesta
            .json()
            .catch(() => null);

        if (errorData?.message) {
          setMensaje(
            Array.isArray(
              errorData.message,
            )
              ? errorData.message.join(
                  ', ',
                )
              : errorData.message,
          );
        } else {
          setMensaje(
            'No fue posible actualizar el estado.',
          );
        }

        return;
      }

      if (idEstadoNuevo === 5) {
        setMensajeExito(
          'El ticket fue marcado como Resuelto. Se notificó al solicitante para que confirme la solución.',
        );
      } else if (idEstadoNuevo === 6) {
        setMensajeExito(
          'El ticket fue cerrado.',
        );
      } else {
        setMensajeExito(
          'Estado actualizado correctamente.',
        );
      }

      setEstadoSeleccionado('');
      setResolucionTecnica('');

      await cargarInformacion(false);
    } catch {
      setMensaje(
        'No fue posible conectar con el servidor.',
      );
    } finally {
      setActualizando(false);
    }
  }

  async function confirmarResolucion() {
    const token =
      localStorage.getItem(
        'access_token',
      );

    if (!token) {
      router.replace('/');
      return;
    }

    setProcesandoConfirmacion(true);
    setMensaje('');
    setMensajeExito('');

    try {
      const respuesta = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/tickets/${idTicket}/confirmar-resolucion`,
        {
          method: 'PATCH',

          headers: {
            Authorization:
              `Bearer ${token}`,
          },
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
        setMensaje(
          'No tiene permisos para confirmar la resolución de este ticket.',
        );

        return;
      }

      if (!respuesta.ok) {
        const errorData =
          await respuesta
            .json()
            .catch(() => null);

        if (errorData?.message) {
          setMensaje(
            Array.isArray(
              errorData.message,
            )
              ? errorData.message.join(
                  ', ',
                )
              : errorData.message,
          );
        } else {
          setMensaje(
            'No fue posible confirmar la resolución.',
          );
        }

        return;
      }

      setMensajeExito(
        'Solución confirmada. El ticket fue cerrado correctamente.',
      );

      setMostrarReapertura(false);
      setMotivoReapertura('');

      await cargarInformacion(false);
    } catch {
      setMensaje(
        'No fue posible conectar con el servidor.',
      );
    } finally {
      setProcesandoConfirmacion(false);
    }
  }

  async function reabrirTicket() {
    const motivoLimpio =
      motivoReapertura.trim();

    if (!motivoLimpio) {
      setMensaje(
        'Indique por qué el problema continúa antes de reabrir el ticket.',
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

    setProcesandoConfirmacion(true);
    setMensaje('');
    setMensajeExito('');

    try {
      const respuesta = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/tickets/${idTicket}/reabrir`,
        {
          method: 'PATCH',

          headers: {
            'Content-Type':
              'application/json',

            Authorization:
              `Bearer ${token}`,
          },

          body: JSON.stringify({
            motivo: motivoLimpio,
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
        setMensaje(
          'No tiene permisos para reabrir este ticket.',
        );

        return;
      }

      if (!respuesta.ok) {
        const errorData =
          await respuesta
            .json()
            .catch(() => null);

        if (errorData?.message) {
          setMensaje(
            Array.isArray(
              errorData.message,
            )
              ? errorData.message.join(
                  ', ',
                )
              : errorData.message,
          );
        } else {
          setMensaje(
            'No fue posible reabrir el ticket.',
          );
        }

        return;
      }

      setMensajeExito(
        'El ticket fue reabierto y regresó a En atención.',
      );

      setMostrarReapertura(false);
      setMotivoReapertura('');

      await cargarInformacion(false);
    } catch {
      setMensaje(
        'No fue posible conectar con el servidor.',
      );
    } finally {
      setProcesandoConfirmacion(false);
    }
  }

  async function crearComentario() {
    const comentarioLimpio =
      nuevoComentario.trim();

    if (!comentarioLimpio) {
      setMensajeComentario(
        'Escriba un comentario antes de enviarlo.',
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

    setEnviandoComentario(true);
    setMensajeComentario('');
    setMensajeComentarioExito('');

    try {
      const respuesta = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/tickets/${idTicket}/comentarios`,
        {
          method: 'POST',

          headers: {
            'Content-Type':
              'application/json',

            Authorization:
              `Bearer ${token}`,
          },

          body: JSON.stringify({
            mensaje: comentarioLimpio,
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
        setMensajeComentario(
          'No tiene permisos para comentar en este ticket.',
        );

        return;
      }

      if (!respuesta.ok) {
        const errorData =
          await respuesta
            .json()
            .catch(() => null);

        if (errorData?.message) {
          setMensajeComentario(
            Array.isArray(
              errorData.message,
            )
              ? errorData.message.join(
                  ', ',
                )
              : errorData.message,
          );
        } else {
          setMensajeComentario(
            'No fue posible registrar el comentario.',
          );
        }

        return;
      }

      setNuevoComentario('');

      setMensajeComentarioExito(
        'Comentario agregado correctamente.',
      );

      await cargarInformacion(false);
    } catch {
      setMensajeComentario(
        'No fue posible conectar con el servidor.',
      );
    } finally {
      setEnviandoComentario(false);
    }
  }

  const tiposAdjuntosPermitidos = [
    'image/jpeg',
    'image/png',
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ];

  const tamanoMaximoAdjunto =
    10 * 1024 * 1024;

  function agregarArchivosPendientes(
    nuevosArchivos: File[],
  ) {
    setMensajeAdjuntos('');
    setMensajeAdjuntosExito('');

    if (nuevosArchivos.length === 0) {
      return;
    }

    const archivoNoPermitido =
      nuevosArchivos.find(
        (archivo) =>
          !tiposAdjuntosPermitidos.includes(
            archivo.type,
          ),
      );

    if (archivoNoPermitido) {
      setMensajeAdjuntos(
        `El archivo "${archivoNoPermitido.name}" tiene un formato no permitido.`,
      );

      return;
    }

    const archivoMuyGrande =
      nuevosArchivos.find(
        (archivo) =>
          archivo.size >
          tamanoMaximoAdjunto,
      );

    if (archivoMuyGrande) {
      setMensajeAdjuntos(
        `El archivo "${archivoMuyGrande.name}" supera el límite de 10 MB.`,
      );

      return;
    }

    const combinados = [
      ...archivosPendientes,
      ...nuevosArchivos,
    ];

    const unicos =
      combinados.filter(
        (archivo, indice, arreglo) =>
          indice ===
          arreglo.findIndex(
            (comparado) =>
              comparado.name ===
                archivo.name &&
              comparado.size ===
                archivo.size &&
              comparado.lastModified ===
                archivo.lastModified,
          ),
      );

    if (unicos.length > 5) {
      setMensajeAdjuntos(
        'Puede subir un máximo de 5 archivos a la vez.',
      );

      return;
    }

    setArchivosPendientes(
      unicos,
    );
  }

  function seleccionarAdjuntos(
    event: ChangeEvent<HTMLInputElement>,
  ) {
    agregarArchivosPendientes(
      Array.from(
        event.target.files ?? [],
      ),
    );

    event.target.value = '';
  }

  function soltarAdjuntos(
    event: DragEvent<HTMLDivElement>,
  ) {
    event.preventDefault();

    setArrastrandoAdjunto(false);

    agregarArchivosPendientes(
      Array.from(
        event.dataTransfer.files ?? [],
      ),
    );
  }

  function pegarAdjuntos(
    event: ClipboardEvent<HTMLDivElement>,
  ) {
    const archivosPegados =
      Array.from(
        event.clipboardData.items,
      )
        .filter(
          (item) =>
            item.kind === 'file',
        )
        .map(
          (item) =>
            item.getAsFile(),
        )
        .filter(
          (
            archivo,
          ): archivo is File =>
            archivo !== null,
        )
        .map((archivo) => {
          if (
            !archivo.type.startsWith(
              'image/',
            )
          ) {
            return archivo;
          }

          const extension =
            archivo.type ===
            'image/jpeg'
              ? 'jpg'
              : 'png';

          return new File(
            [archivo],
            `captura-${Date.now()}.${extension}`,
            {
              type: archivo.type,
              lastModified:
                Date.now(),
            },
          );
        });

    if (
      archivosPegados.length === 0
    ) {
      return;
    }

    event.preventDefault();

    agregarArchivosPendientes(
      archivosPegados,
    );
  }

  function quitarAdjuntoPendiente(
    indice: number,
  ) {
    setArchivosPendientes(
      (actuales) =>
        actuales.filter(
          (_, indiceActual) =>
            indiceActual !== indice,
        ),
    );

    setMensajeAdjuntos('');
    setMensajeAdjuntosExito('');
  }

  async function subirAdjuntos() {
    if (
      archivosPendientes.length === 0
    ) {
      setMensajeAdjuntos(
        'Seleccione al menos un archivo antes de subirlo.',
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

    setSubiendoAdjuntos(true);
    setMensajeAdjuntos('');
    setMensajeAdjuntosExito('');

    try {
      const formData =
        new FormData();

      archivosPendientes.forEach(
        (archivo) => {
          formData.append(
            'archivos',
            archivo,
          );
        },
      );

      const respuesta =
        await fetch(
          `${process.env.NEXT_PUBLIC_API_URL}/tickets/${idTicket}/adjuntos`,
          {
            method: 'POST',

            headers: {
              Authorization:
                `Bearer ${token}`,
            },

            body: formData,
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
        setMensajeAdjuntos(
          'No tiene permisos para agregar archivos a este ticket.',
        );

        return;
      }

      if (!respuesta.ok) {
        const errorData =
          await respuesta
            .json()
            .catch(() => null);

        setMensajeAdjuntos(
          errorData?.message
            ? Array.isArray(
                errorData.message,
              )
              ? errorData.message.join(
                  ', ',
                )
              : errorData.message
            : 'No fue posible subir los archivos adjuntos.',
        );

        return;
      }

      const cantidadSubida =
        archivosPendientes.length;

      setArchivosPendientes([]);

      setMensajeAdjuntosExito(
        cantidadSubida === 1
          ? 'Archivo adjunto agregado correctamente.'
          : `${cantidadSubida} archivos adjuntos agregados correctamente.`,
      );

      await cargarInformacion(
        false,
      );
    } catch {
      setMensajeAdjuntos(
        'No fue posible conectar con el servidor para subir los archivos.',
      );
    } finally {
      setSubiendoAdjuntos(false);
    }
  }

  async function abrirAdjunto(
    adjunto: Adjunto,
  ) {
    const token =
      localStorage.getItem(
        'access_token',
      );

    if (!token) {
      router.replace('/');
      return;
    }

    setAbriendoAdjunto(
      adjunto.idAdjunto,
    );

    setMensaje('');

    try {
      const respuesta =
        await fetch(
          `${process.env.NEXT_PUBLIC_API_URL}/tickets/${idTicket}/adjuntos/${adjunto.idAdjunto}/archivo`,
          {
            headers: {
              Authorization:
                `Bearer ${token}`,
            },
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
        setMensaje(
          'No tiene permisos para abrir este archivo adjunto.',
        );

        return;
      }

      if (!respuesta.ok) {
        const errorData =
          await respuesta
            .json()
            .catch(() => null);

        setMensaje(
          errorData?.message ??
            'No fue posible abrir el archivo adjunto.',
        );

        return;
      }

      const archivoBlob =
        await respuesta.blob();

      const urlArchivo =
        URL.createObjectURL(
          archivoBlob,
        );

      if (urlVistaAdjunto) {
        URL.revokeObjectURL(
          urlVistaAdjunto,
        );
      }

      setAdjuntoVista(
        adjunto,
      );

      setUrlVistaAdjunto(
        urlArchivo,
      );
    } catch {
      setMensaje(
        'No fue posible conectar con el servidor para abrir el archivo.',
      );
    } finally {
      setAbriendoAdjunto(null);
    }
  }

  function cerrarVistaAdjunto() {
    if (urlVistaAdjunto) {
      URL.revokeObjectURL(
        urlVistaAdjunto,
      );
    }

    setUrlVistaAdjunto('');
    setAdjuntoVista(null);
  }

  function descargarAdjunto() {
    if (
      !adjuntoVista ||
      !urlVistaAdjunto
    ) {
      return;
    }

    const enlace =
      document.createElement(
        'a',
      );

    enlace.href =
      urlVistaAdjunto;

    enlace.download =
      adjuntoVista.nombreOriginal;

    document.body.appendChild(
      enlace,
    );

    enlace.click();
    enlace.remove();
  }

  function formatearTamano(
    bytes: number,
  ) {
    if (bytes < 1024) {
      return `${bytes} B`;
    }

    if (bytes < 1024 * 1024) {
      return `${(
        bytes / 1024
      ).toFixed(1)} KB`;
    }

    return `${(
      bytes /
      1024 /
      1024
    ).toFixed(2)} MB`;
  }

  function formatearFecha(
    fecha: string,
  ) {
    return new Date(
      fecha,
    ).toLocaleString(
      'es-GT',
    );
  }

  function claseEstado(
    idEstado: number,
  ) {
    switch (idEstado) {
      case 1:
        return 'bg-blue-50 text-[#1F4697]';

      case 2:
        return 'bg-violet-50 text-violet-700';

      case 3:
        return 'bg-orange-50 text-orange-700';

      case 4:
        return 'bg-amber-50 text-amber-700';

      case 5:
        return 'bg-green-50 text-green-700';

      case 6:
        return 'bg-slate-100 text-slate-700';

      default:
        return 'bg-slate-100 text-slate-700';
    }
  }

  function clasePrioridad(
    nivel?: number,
  ) {
    switch (nivel) {
      case 1:
        return 'bg-green-50 text-green-700';

      case 2:
        return 'bg-amber-50 text-amber-700';

      case 3:
        return 'bg-red-50 text-[#EC2328]';

      case 4:
        return 'bg-red-100 text-red-800';

      default:
        return 'bg-slate-100 text-slate-700';
    }
  }

  if (cargando) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F5F6F8]">
        <p className="text-[#61605E]">
          Cargando información...
        </p>
      </main>
    );
  }

  if (!ticket || !perfil) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F5F6F8]">
        <div className="text-center">
          <p className="mb-4 text-red-600">
            {mensaje ||
              'No fue posible encontrar el ticket.'}
          </p>

          <button
            type="button"
            onClick={() =>
              router.push('/dashboard')
            }
            className="rounded-lg bg-[#1F4697] px-4 py-2 font-semibold text-white"
          >
            Volver
          </button>
        </div>
      </main>
    );
  }

  /*
   * Agente: Técnico, Supervisor o Administrador.
   */
  const esTecnico =
    [2, 6, 7].includes(
      Number(perfil.idRol),
    );

  /*
   * Solicitante: quien creó el ticket
   * (y no es agente).
   */
  const esSolicitante =
    !esTecnico &&
    ticket.solicitante?.id ===
      perfil.sub;

  const estadosPermitidos =
    esTecnico
      ? obtenerEstadosPermitidos(
          ticket.estado.idEstado,
        )
      : [];

  const seleccionaResuelto =
    Number(estadoSeleccionado) === 5;

  const seleccionaReapertura =
    Number(estadoSeleccionado) === 3 &&
    [5, 6].includes(
      ticket.estado.idEstado,
    );

  return (
    <AppShell perfil={perfil}>
      <section className="mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-8 lg:px-8">
        {/* ENCABEZADO */}
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-1 text-sm font-semibold text-[#EC2328]">
              Detalle del incidente
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-bold text-[#1F4697] sm:text-3xl">
                {ticket.codigo}
              </h1>

              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${claseEstado(
                  ticket.estado.idEstado,
                )}`}
              >
                {ticket.estado.nombre}
              </span>
            </div>

            <p className="mt-2 text-xl font-semibold text-slate-800">
              {ticket.titulo}
            </p>
          </div>

          <button
            type="button"
            onClick={() =>
              router.push(
                rutaListadoPorRol(perfil),
              )
            }
            className="rounded-lg border border-[#1F4697] bg-white px-5 py-2.5 text-sm font-semibold text-[#1F4697] transition hover:bg-blue-50"
          >
            Volver al listado
          </button>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          {/* COLUMNA PRINCIPAL */}
          <div className="space-y-6 lg:col-span-2">
            {/* INFORMACIÓN */}
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="h-1 bg-[#EC2328]" />

              <div className="p-6">
                <h2 className="text-xl font-bold text-[#1F4697]">
                  Información del incidente
                </h2>

                <p className="mt-4 whitespace-pre-wrap leading-6 text-slate-700">
                  {ticket.descripcion}
                </p>

                <div className="mt-6 grid gap-4 sm:grid-cols-2">
                  <div className="rounded-lg bg-slate-50 px-4 py-3">
                    <p className="text-xs text-[#61605E]">
                      Impacto
                    </p>

                    <p className="mt-1 font-semibold text-slate-900">
                      {ticket.impacto}
                    </p>
                  </div>

                  <div className="rounded-lg bg-slate-50 px-4 py-3">
                    <p className="text-xs text-[#61605E]">
                      Urgencia
                    </p>

                    <p className="mt-1 font-semibold text-slate-900">
                      {ticket.urgencia}
                    </p>
                  </div>

                  <div className="rounded-lg bg-slate-50 px-4 py-3">
                    <p className="text-xs text-[#61605E]">
                      Área · Categoría
                    </p>

                    <p className="mt-1 font-semibold text-slate-900">
                      {rutaCategoria(ticket)}
                    </p>
                  </div>

                  <div className="rounded-lg bg-slate-50 px-4 py-3">
                    <p className="text-xs text-[#61605E]">
                      Prioridad
                    </p>

                    <span
                      className={`mt-1 inline-block rounded-full px-3 py-1 text-xs font-semibold ${clasePrioridad(
                        ticket.prioridad
                          ?.nivel,
                      )}`}
                    >
                      {ticket.prioridad
                        ?.nombre ??
                        'Sin prioridad'}
                    </span>
                  </div>

                  <div className="rounded-lg bg-slate-50 px-4 py-3">
                    <p className="text-xs text-[#61605E]">
                      Solicitante
                    </p>

                    <p className="mt-1 font-semibold text-slate-900">
                      {ticket.solicitante?.usuario ??
                        ticket.correoSolicitante ??
                        'Sin solicitante'}
                    </p>
                  </div>

                  <div className="rounded-lg bg-slate-50 px-4 py-3">
                    <p className="text-xs text-[#61605E]">
                      Técnico asignado
                    </p>

                    <p className="mt-1 font-semibold text-slate-900">
                      {ticket.tecnico
                        ?.usuario ??
                        'Sin asignar'}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* SOLUCIONES RELACIONADAS */}
            {[1, 2, 3, 4].includes(ticket.estado.idEstado) && (
              <SolucionesSugeridas
                idCategoria={ticket.categoria.idCategoria}
                titulo={esTecnico ? 'Soluciones relacionadas' : 'Mientras atendemos su ticket'}
                subtitulo={
                  esTecnico
                    ? 'Documentos de la base de conocimiento para esta categoría.'
                    : 'Estos documentos podrían ayudarle a resolverlo de inmediato.'
                }
              />
            )}

            {/* ARCHIVOS ADJUNTOS */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
              <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-xl font-bold text-[#1F4697]">
                    Archivos adjuntos
                  </h2>

                  <p className="mt-1 text-sm text-[#61605E]">
                    Evidencias y documentos relacionados con el incidente.
                  </p>
                </div>

                <div className="rounded-lg bg-slate-50 px-4 py-2 text-center">
                  <p className="text-xs text-slate-500">
                    Adjuntos
                  </p>

                  <p className="text-lg font-bold text-[#1F4697]">
                    {adjuntos.length}
                  </p>
                </div>
              </div>

              {/* AGREGAR NUEVOS ARCHIVOS */}
              <div className="mb-6 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="font-semibold text-slate-800">
                  Agregar archivos
                </p>

                <p className="mt-1 text-sm leading-6 text-slate-500">
                  Puede elegir archivos, arrastrarlos a esta área o pegar una
                  captura de pantalla con Ctrl+V.
                </p>

                <div
                  tabIndex={0}
                  onPaste={pegarAdjuntos}
                  onDragEnter={(event) => {
                    event.preventDefault();
                    setArrastrandoAdjunto(
                      true,
                    );
                  }}
                  onDragOver={(event) => {
                    event.preventDefault();
                    setArrastrandoAdjunto(
                      true,
                    );
                  }}
                  onDragLeave={() =>
                    setArrastrandoAdjunto(
                      false,
                    )
                  }
                  onDrop={soltarAdjuntos}
                  className={`mt-4 rounded-xl border-2 border-dashed p-6 text-center outline-none transition ${
                    arrastrandoAdjunto
                      ? 'border-[#1F4697] bg-blue-50'
                      : 'border-slate-300 bg-white focus:border-[#1F4697] focus:ring-2 focus:ring-blue-100'
                  }`}
                >
                  <p className="font-semibold text-slate-700">
                    Arrastre archivos aquí
                  </p>

                  <p className="mt-1 text-sm text-slate-500">
                    o haga clic en esta área y use Ctrl+V para pegar una imagen
                  </p>

                  <label className="mt-4 inline-flex cursor-pointer rounded-lg border border-[#1F4697] bg-white px-4 py-2.5 text-sm font-semibold text-[#1F4697] transition hover:bg-blue-50">
                    Elegir archivos

                    <input
                      type="file"
                      multiple
                      accept=".jpg,.jpeg,.png,.pdf,.doc,.docx,.xls,.xlsx"
                      onChange={
                        seleccionarAdjuntos
                      }
                      className="hidden"
                    />
                  </label>

                  <p className="mt-3 text-xs leading-5 text-slate-400">
                    Máximo 5 archivos por carga y 10 MB por archivo. Formatos:
                    JPG, PNG, PDF, DOC, DOCX, XLS y XLSX.
                  </p>
                </div>

                {archivosPendientes.length >
                  0 && (
                  <div className="mt-4 space-y-2">
                    <p className="text-sm font-semibold text-slate-700">
                      Archivos listos para subir
                    </p>

                    {archivosPendientes.map(
                      (
                        archivo,
                        indice,
                      ) => (
                        <div
                          key={`${archivo.name}-${archivo.size}-${archivo.lastModified}`}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-800">
                              {
                                archivo.name
                              }
                            </p>

                            <p className="mt-1 text-xs text-slate-400">
                              {formatearTamano(
                                archivo.size,
                              )}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              quitarAdjuntoPendiente(
                                indice,
                              )
                            }
                            disabled={
                              subiendoAdjuntos
                            }
                            className="text-sm font-semibold text-red-600 transition hover:text-red-800 disabled:cursor-not-allowed disabled:text-slate-400"
                          >
                            Quitar
                          </button>
                        </div>
                      ),
                    )}

                    <div className="flex justify-end pt-2">
                      <button
                        type="button"
                        onClick={
                          subirAdjuntos
                        }
                        disabled={
                          subiendoAdjuntos
                        }
                        className="rounded-lg bg-[#EC2328] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-slate-400"
                      >
                        {subiendoAdjuntos
                          ? 'Subiendo...'
                          : archivosPendientes.length ===
                              1
                            ? 'Subir archivo'
                            : `Subir ${archivosPendientes.length} archivos`}
                      </button>
                    </div>
                  </div>
                )}

                {mensajeAdjuntosExito && (
                  <div className="mt-4 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">
                    {
                      mensajeAdjuntosExito
                    }
                  </div>
                )}

                {mensajeAdjuntos && (
                  <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                    {mensajeAdjuntos}
                  </div>
                )}
              </div>

              {/* LISTADO DE ARCHIVOS */}
              {adjuntos.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-300 px-5 py-8 text-center">
                  <p className="font-semibold text-slate-700">
                    No hay archivos adjuntos.
                  </p>

                  <p className="mt-1 text-sm text-slate-500">
                    Los archivos enviados con el ticket aparecerán en esta sección.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {adjuntos.map(
                    (adjunto) => (
                      <div
                        key={adjunto.idAdjunto}
                        className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-900">
                            {adjunto.nombreOriginal}
                          </p>

                          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500">
                            <span>
                              {formatearTamano(
                                adjunto.tamano,
                              )}
                            </span>

                            <span>
                              {formatearFecha(
                                adjunto.fechaCreacion,
                              )}
                            </span>

                            {adjunto.usuario
                              ?.usuario && (
                              <span>
                                Adjuntado por:{' '}
                                {
                                  adjunto.usuario
                                    .usuario
                                }
                              </span>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            abrirAdjunto(
                              adjunto,
                            )
                          }
                          disabled={
                            abriendoAdjunto ===
                            adjunto.idAdjunto
                          }
                          className="shrink-0 rounded-lg bg-[#1F4697] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-900 disabled:cursor-not-allowed disabled:bg-slate-400"
                        >
                          {abriendoAdjunto ===
                          adjunto.idAdjunto
                            ? 'Abriendo...'
                            : 'Ver archivo'}
                        </button>
                      </div>
                    ),
                  )}
                </div>
              )}
            </div>

            {/* SOLUCIÓN */}
            {ticket.resolucion && (
              <div className="overflow-hidden rounded-xl border border-green-200 bg-white shadow-sm">
                <div className="h-1 bg-green-500" />

                <div className="p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-green-700">
                        Solución técnica
                      </p>

                      <h2 className="mt-1 text-xl font-bold text-[#1F4697]">
                        Solución propuesta
                      </h2>
                    </div>

                    {ticket.fechaResolucion && (
                      <p className="text-xs text-slate-400">
                        {formatearFecha(
                          ticket.fechaResolucion,
                        )}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 rounded-lg bg-green-50 px-4 py-4">
                    <p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">
                      {ticket.resolucion}
                    </p>
                  </div>

                  {ticket.estado.idEstado ===
                    5 && (
                    <p className="mt-4 text-sm leading-6 text-slate-600">
                      El ticket se encuentra
                      pendiente de confirmación por
                      parte del solicitante.
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* BITÁCORA */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
              <div className="mb-5">
                <h2 className="text-xl font-bold text-[#1F4697]">
                  Bitácora
                </h2>

                <p className="mt-1 text-sm text-[#61605E]">
                  Historial de movimientos y cambios
                  realizados sobre el ticket.
                </p>
              </div>

              {bitacora.length === 0 ? (
                <div className="rounded-lg bg-slate-50 px-5 py-8 text-center">
                  <p className="text-[#61605E]">
                    No hay movimientos registrados.
                  </p>
                </div>
              ) : (
                <div className="space-y-5">
                  {bitacora.map(
                    (registro) => (
                      <div
                        key={
                          registro.idBitacora
                        }
                        className="border-l-4 border-[#1F4697] pl-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <p className="font-bold text-slate-900">
                            {
                              registro.accion
                            }
                          </p>

                          <p className="text-xs text-slate-400">
                            {formatearFecha(
                              registro.fecha,
                            )}
                          </p>
                        </div>

                        <p className="mt-1 text-sm leading-6 text-slate-600">
                          {
                            registro.detalle
                          }
                        </p>

                        <p className="mt-1 text-xs text-slate-400">
                          Realizado por:{' '}
                          {registro.usuario
                            ?.usuario ??
                            `Usuario ${registro.idUsuario}`}
                        </p>
                      </div>
                    ),
                  )}
                </div>
              )}
            </div>

            {/* COMENTARIOS */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
              <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-xl font-bold text-[#1F4697]">
                    Seguimiento / Comentarios
                  </h2>

                  <p className="mt-1 text-sm text-[#61605E]">
                    Registre observaciones,
                    avances o información
                    relacionada con la atención
                    del incidente.
                  </p>
                </div>

                <div className="rounded-lg bg-slate-50 px-4 py-2 text-center">
                  <p className="text-xs text-slate-500">
                    Comentarios
                  </p>

                  <p className="text-lg font-bold text-[#1F4697]">
                    {comentarios.length}
                  </p>
                </div>
              </div>

              {/* NUEVO COMENTARIO */}
              {ticket.estado.idEstado === 6 ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-200 text-lg text-slate-600">
                      🔒
                    </div>

                    <div>
                      <p className="font-semibold text-slate-800">
                        Ticket cerrado
                      </p>

                      <p className="mt-1 text-sm leading-6 text-slate-600">
                        El ticket se encuentra cerrado y
                        ya no admite nuevos comentarios.
                        Los comentarios registrados
                        anteriormente permanecen
                        disponibles para consulta.
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <label
                    htmlFor="comentario"
                    className="mb-2 block text-sm font-semibold text-slate-700"
                  >
                    Agregar comentario
                  </label>

                  <textarea
                    id="comentario"
                    rows={4}
                    value={nuevoComentario}
                    onChange={(event) => {
                      setNuevoComentario(
                        event.target.value,
                      );

                      setMensajeComentario('');

                      setMensajeComentarioExito(
                        '',
                      );
                    }}
                    placeholder="Escriba una actualización o seguimiento del ticket..."
                    className="w-full resize-none rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#1F4697] focus:ring-2 focus:ring-blue-100"
                  />

                  <div className="mt-3 flex justify-end">
                    <button
                      type="button"
                      onClick={
                        crearComentario
                      }
                      disabled={
                        enviandoComentario ||
                        !nuevoComentario.trim()
                      }
                      className="rounded-lg bg-[#1F4697] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-900 disabled:cursor-not-allowed disabled:bg-slate-400"
                    >
                      {enviandoComentario
                        ? 'Enviando...'
                        : 'Agregar comentario'}
                    </button>
                  </div>

                  {mensajeComentarioExito && (
                    <div className="mt-3 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">
                      {
                        mensajeComentarioExito
                      }
                    </div>
                  )}

                  {mensajeComentario && (
                    <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                      {mensajeComentario}
                    </div>
                  )}
                </div>
              )}

              {/* LISTADO */}
              <div className="mt-6">
                {comentarios.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-300 px-5 py-8 text-center">
                    <p className="font-semibold text-slate-700">
                      No hay comentarios todavía.
                    </p>

                    <p className="mt-1 text-sm text-slate-500">
                      El seguimiento del ticket
                      aparecerá en esta sección.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {comentarios.map(
                      (comentario) => (
                        <div
                          key={
                            comentario.idComentario
                          }
                          className="rounded-xl border border-slate-200 bg-white p-4"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="flex items-center gap-3">
                              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-50 text-sm font-bold text-[#1F4697]">
                                {comentario.usuario
                                  ?.usuario
                                  ?.charAt(0)
                                  .toUpperCase() ??
                                  'U'}
                              </div>

                              <div>
                                <p className="font-semibold text-slate-900">
                                  {comentario
                                    .usuario
                                    ?.usuario ??
                                    `Usuario ${comentario.idUsuario}`}
                                </p>

                                {comentario
                                  .usuario
                                  ?.rol
                                  ?.nombre && (
                                  <p className="text-xs text-slate-500">
                                    {
                                      comentario
                                        .usuario
                                        .rol
                                        .nombre
                                    }
                                  </p>
                                )}
                              </div>
                            </div>

                            <p className="text-xs text-slate-400">
                              {formatearFecha(
                                comentario.fechaCreacion,
                              )}
                            </p>
                          </div>

                          <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-slate-700">
                            {
                              comentario.mensaje
                            }
                          </p>
                        </div>
                      ),
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* COLUMNA DERECHA */}
          <div className="space-y-6">
            {/* FECHAS */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
              <div className="mb-4 h-1 w-10 rounded-full bg-[#1F4697]" />

              <h2 className="text-lg font-bold text-[#1F4697]">
                Fechas
              </h2>

              <div className="mt-5 space-y-4">
                <div>
                  <p className="text-xs text-[#61605E]">
                    Creación
                  </p>

                  <p className="mt-1 font-semibold text-slate-900">
                    {formatearFecha(
                      ticket.fechaCreacion,
                    )}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-[#61605E]">
                    Última actualización
                  </p>

                  <p className="mt-1 font-semibold text-slate-900">
                    {formatearFecha(
                      ticket.fechaActualizacion,
                    )}
                  </p>
                </div>

                {ticket.fechaResolucion && (
                  <div>
                    <p className="text-xs text-[#61605E]">
                      Resolución
                    </p>

                    <p className="mt-1 font-semibold text-slate-900">
                      {formatearFecha(
                        ticket.fechaResolucion,
                      )}
                    </p>
                  </div>
                )}

                <div>
                  <p className="text-xs text-[#61605E]">
                    Cierre
                  </p>

                  <p className="mt-1 font-semibold text-slate-900">
                    {ticket.fechaCierre
                      ? formatearFecha(
                          ticket.fechaCierre,
                        )
                      : 'Pendiente'}
                  </p>
                </div>
              </div>
            </div>

            {/* ASIGNACIÓN */}
            {esTecnico &&
              [1, 2, 3, 4].includes(
                ticket.estado.idEstado,
              ) && (
                <PanelAsignacion
                  idTicket={ticket.idTicket}
                  idUsuario={perfil.sub}
                  idTecnicoActual={
                    ticket.tecnico?.id ?? null
                  }
                  idPrioridadActual={
                    ticket.prioridad
                      ?.idPrioridad ?? null
                  }
                  idEstadoActual={
                    ticket.estado.idEstado
                  }
                  onActualizado={async (
                    texto,
                  ) => {
                    setMensaje('');
                    setMensajeExito(texto);
                    await cargarInformacion(
                      false,
                    );
                  }}
                  onError={(texto) => {
                    setMensajeExito('');
                    setMensaje(texto);
                  }}
                />
              )}

            {/* CLASIFICACIÓN */}
            {esTecnico &&
              ticket.estado.idEstado !== 6 && (
                <PanelClasificacion
                  key={ticket.categoria.idCategoria}
                  idTicket={ticket.idTicket}
                  idCategoriaActual={
                    ticket.categoria.idCategoria
                  }
                  rutaActual={rutaCategoria(ticket)}
                  onActualizado={async (texto) => {
                    setMensaje('');
                    setMensajeExito(texto);
                    await cargarInformacion(false);
                  }}
                  onError={(texto) => {
                    setMensajeExito('');
                    setMensaje(texto);
                  }}
                />
              )}

            {/* GESTIÓN */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
              <div className="mb-4 h-1 w-10 rounded-full bg-[#EC2328]" />

              <h2 className="text-lg font-bold text-[#1F4697]">
                Gestión del ticket
              </h2>

              <div className="mt-5">
                <p className="text-xs text-[#61605E]">
                  Estado actual
                </p>

                <span
                  className={`mt-2 inline-block rounded-full px-3 py-1 text-xs font-semibold ${claseEstado(
                    ticket.estado.idEstado,
                  )}`}
                >
                  {ticket.estado.nombre}
                </span>
              </div>

              {/* GESTIÓN DEL TÉCNICO */}
              {esTecnico &&
              estadosPermitidos.length > 0 ? (
                <>
                  <label
                    htmlFor="estado"
                    className="mb-2 mt-6 block text-sm font-semibold text-slate-700"
                  >
                    Nuevo estado
                  </label>

                  <select
                    id="estado"
                    value={
                      estadoSeleccionado
                    }
                    onChange={(event) => {
                      const valor =
                        event.target.value;

                      setEstadoSeleccionado(
                        valor,
                      );

                      setResolucionTecnica(
                        '',
                      );

                      setMensaje('');
                      setMensajeExito('');
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none transition focus:border-[#1F4697] focus:ring-2 focus:ring-blue-100"
                  >
                    <option value="">
                      Seleccione un estado
                    </option>

                    {estadosPermitidos.map(
                      (estado) => (
                        <option
                          key={
                            estado.idEstado
                          }
                          value={
                            estado.idEstado
                          }
                        >
                          {estado.nombre}
                        </option>
                      ),
                    )}
                  </select>

                  {seleccionaReapertura && (
                    <div className="mt-4">
                      <label
                        htmlFor="motivoReapertura"
                        className="mb-2 block text-sm font-semibold text-slate-700"
                      >
                        Motivo de reapertura (opcional)
                      </label>

                      <textarea
                        id="motivoReapertura"
                        rows={3}
                        value={
                          resolucionTecnica
                        }
                        onChange={(event) =>
                          setResolucionTecnica(
                            event.target.value,
                          )
                        }
                        placeholder="Indique por qué se reabre el ticket..."
                        className="w-full resize-none rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#1F4697] focus:ring-2 focus:ring-blue-100"
                      />
                    </div>
                  )}

                  {seleccionaResuelto && (
                    <div className="mt-4">
                      <label
                        htmlFor="resolucion"
                        className="mb-2 block text-sm font-semibold text-slate-700"
                      >
                        Solución aplicada
                      </label>

                      <textarea
                        id="resolucion"
                        rows={5}
                        value={
                          resolucionTecnica
                        }
                        onChange={(event) => {
                          setResolucionTecnica(
                            event.target.value,
                          );

                          setMensaje('');
                          setMensajeExito('');
                        }}
                        placeholder="Describa qué acciones se realizaron para resolver el incidente..."
                        className="w-full resize-none rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#1F4697] focus:ring-2 focus:ring-blue-100"
                      />

                      <p className="mt-2 text-xs leading-5 text-slate-500">
                        Esta información será
                        presentada al solicitante
                        para que confirme si el
                        problema fue solucionado.
                      </p>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={
                      actualizarEstado
                    }
                    disabled={
                      actualizando ||
                      !estadoSeleccionado ||
                      (
                        seleccionaResuelto &&
                        !resolucionTecnica.trim()
                      )
                    }
                    className="mt-4 w-full rounded-lg bg-[#1F4697] px-4 py-3 font-semibold text-white transition hover:bg-blue-900 disabled:cursor-not-allowed disabled:bg-slate-400"
                  >
                    {actualizando
                      ? 'Actualizando...'
                      : seleccionaResuelto
                        ? 'Registrar solución'
                        : 'Actualizar estado'}
                  </button>
                </>
              ) : esSolicitante &&
                ticket.estado.idEstado ===
                  5 ? (
                /*
                 * CONFIRMACIÓN DEL
                 * SOLICITANTE
                 */
                <div className="mt-6">
                  <div className="rounded-xl border border-green-200 bg-green-50 p-4">
                    <p className="text-sm font-bold text-green-800">
                      Solución pendiente de confirmación
                    </p>

                    <p className="mt-2 text-sm leading-6 text-slate-700">
                      El técnico indicó que el
                      incidente fue solucionado.
                      Revise la solución propuesta
                      y confirme si el servicio
                      funciona correctamente.
                    </p>
                  </div>

                  <p className="mt-5 text-sm font-semibold text-slate-800">
                    ¿El problema fue solucionado?
                  </p>

                  <div className="mt-3 grid gap-3">
                    <button
                      type="button"
                      onClick={
                        confirmarResolucion
                      }
                      disabled={
                        procesandoConfirmacion
                      }
                      className="w-full rounded-lg bg-green-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-green-700 disabled:cursor-not-allowed disabled:bg-slate-400"
                    >
                      {procesandoConfirmacion
                        ? 'Procesando...'
                        : 'Sí, confirmar solución'}
                    </button>

                    {!mostrarReapertura && (
                      <button
                        type="button"
                        onClick={() => {
                          setMostrarReapertura(
                            true,
                          );

                          setMensaje('');
                          setMensajeExito('');
                        }}
                        disabled={
                          procesandoConfirmacion
                        }
                        className="w-full rounded-lg border border-[#EC2328] bg-white px-4 py-3 text-sm font-semibold text-[#EC2328] transition hover:bg-red-50 disabled:cursor-not-allowed disabled:border-slate-300 disabled:text-slate-400"
                      >
                        El problema continúa
                      </button>
                    )}
                  </div>

                  {mostrarReapertura && (
                    <div className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4">
                      <label
                        htmlFor="motivo-reapertura"
                        className="block text-sm font-semibold text-slate-800"
                      >
                        Motivo de reapertura
                      </label>

                      <p className="mt-1 text-xs leading-5 text-slate-600">
                        Explique qué problema
                        continúa presentándose.
                        Esta información será
                        enviada al técnico.
                      </p>

                      <textarea
                        id="motivo-reapertura"
                        rows={5}
                        value={
                          motivoReapertura
                        }
                        onChange={(event) => {
                          setMotivoReapertura(
                            event.target.value,
                          );

                          setMensaje('');
                        }}
                        placeholder="Ejemplo: El problema continúa al intentar ingresar nuevamente al sistema..."
                        className="mt-3 w-full resize-none rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#EC2328] focus:ring-2 focus:ring-red-100"
                      />

                      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                        <button
                          type="button"
                          onClick={() => {
                            setMostrarReapertura(
                              false,
                            );

                            setMotivoReapertura(
                              '',
                            );

                            setMensaje('');
                          }}
                          disabled={
                            procesandoConfirmacion
                          }
                          className="flex-1 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed"
                        >
                          Cancelar
                        </button>

                        <button
                          type="button"
                          onClick={
                            reabrirTicket
                          }
                          disabled={
                            procesandoConfirmacion ||
                            !motivoReapertura.trim()
                          }
                          className="flex-1 rounded-lg bg-[#EC2328] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-slate-400"
                        >
                          {procesandoConfirmacion
                            ? 'Procesando...'
                            : 'Reabrir ticket'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : esTecnico ? (
                <p className="mt-5 text-sm leading-6 text-[#61605E]">
                  {ticket.estado
                    .idEstado === 6
                    ? 'El ticket se encuentra cerrado y ya no puede cambiar de estado.'
                    : ticket.estado
                          .idEstado === 5
                      ? 'El ticket se encuentra Resuelto y está pendiente de confirmación por parte del solicitante.'
                      : 'No hay cambios de estado disponibles.'}
                </p>
              ) : esSolicitante &&
                ticket.estado.idEstado ===
                  6 ? (
                <p className="mt-5 text-sm leading-6 text-[#61605E]">
                  El ticket se encuentra
                  cerrado. La solución fue
                  confirmada y el proceso de
                  atención ha finalizado.
                </p>
              ) : (
                <p className="mt-5 text-sm leading-6 text-[#61605E]">
                  El cambio de estado corresponde al
                  técnico asignado. Puede consultar el
                  seguimiento del incidente desde esta
                  pantalla.
                </p>
              )}

              {mensajeExito && (
                <div className="mt-4 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm leading-6 text-green-700">
                  {mensajeExito}
                </div>
              )}

              {mensaje && (
                <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm leading-6 text-red-700">
                  {mensaje}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {adjuntoVista &&
        urlVistaAdjunto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <div className="min-w-0">
                <p className="truncate font-bold text-slate-900">
                  {adjuntoVista.nombreOriginal}
                </p>

                <p className="mt-1 text-xs text-slate-500">
                  {formatearTamano(
                    adjuntoVista.tamano,
                  )}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={
                    descargarAdjunto
                  }
                  className="rounded-lg bg-[#1F4697] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-900"
                >
                  Descargar
                </button>

                <button
                  type="button"
                  onClick={
                    cerrarVistaAdjunto
                  }
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
                >
                  Cerrar
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-auto bg-slate-100 p-4">
              {adjuntoVista.tipoMime.startsWith(
                'image/',
              ) ? (
                <div className="flex min-h-[60vh] items-center justify-center">
                  <img
                    src={
                      urlVistaAdjunto
                    }
                    alt={
                      adjuntoVista.nombreOriginal
                    }
                    className="max-h-[75vh] max-w-full rounded-lg object-contain shadow"
                  />
                </div>
              ) : adjuntoVista.tipoMime ===
                'application/pdf' ? (
                <iframe
                  src={
                    urlVistaAdjunto
                  }
                  title={
                    adjuntoVista.nombreOriginal
                  }
                  className="h-[75vh] w-full rounded-lg bg-white"
                />
              ) : (
                <div className="flex min-h-[50vh] flex-col items-center justify-center rounded-xl bg-white p-8 text-center">
                  <p className="font-semibold text-slate-800">
                    Vista previa no disponible para este tipo de archivo.
                  </p>

                  <p className="mt-2 text-sm text-slate-500">
                    Puede descargar el archivo para abrirlo con la aplicación correspondiente.
                  </p>

                  <button
                    type="button"
                    onClick={
                      descargarAdjunto
                    }
                    className="mt-5 rounded-lg bg-[#1F4697] px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-900"
                  >
                    Descargar archivo
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}