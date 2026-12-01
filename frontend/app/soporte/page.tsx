'use client';

import Image from 'next/image';
import BotonTema from '../../components/BotonTema';
import Link from 'next/link';

import SelectorCategoria, {
  NodoArea,
} from '../../components/SelectorCategoria';

import SolucionesSugeridas from '../../components/SolucionesSugeridas';
import {
  ChangeEvent,
  DragEvent,
  FormEvent,
  useEffect,
  useRef,
  useState,
} from 'react';


interface Resultado {
  codigo: string;
  correo: string;
  enlaceSeguimiento: string;
  mensaje: string;
}

const MAX_ARCHIVOS = 5;
const MAX_BYTES = 10 * 1024 * 1024;
const EXTENSIONES = '.jpg,.jpeg,.png,.pdf,.doc,.docx,.xls,.xlsx';
const TIPOS = [
  'image/jpeg',
  'image/png',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
];

function formatearTamano(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function SoportePublicoPage() {
  const [areas, setAreas] = useState<NodoArea[]>([]);
  const [claveSelector, setClaveSelector] = useState(0);
  const [idAreaElegida, setIdAreaElegida] = useState<number | null>(null);
  const [correo, setCorreo] = useState('');
  const [asunto, setAsunto] = useState('');
  const [idCategoria, setIdCategoria] = useState<number | null>(null);
  const [descripcion, setDescripcion] = useState('');
  const [sitioWeb, setSitioWeb] = useState('');
  const [archivos, setArchivos] = useState<File[]>([]);
  const [arrastrando, setArrastrando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [resultado, setResultado] = useState<Resultado | null>(null);

  const inputArchivos = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch(`${process.env.NEXT_PUBLIC_API_URL}/publico/areas`)
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => setAreas(Array.isArray(data) ? data : []))
      .catch(() =>
        setMensaje('No fue posible cargar las áreas. Recargue la página.'),
      );
  }, []);

  function agregarArchivos(lista: FileList | File[]) {
    const nuevos = Array.from(lista);
    const errores: string[] = [];
    const validos: File[] = [];

    for (const archivo of nuevos) {
      if (!TIPOS.includes(archivo.type)) {
        errores.push(`${archivo.name}: tipo no permitido`);
      } else if (archivo.size > MAX_BYTES) {
        errores.push(`${archivo.name}: supera 10 MB`);
      } else {
        validos.push(archivo);
      }
    }

    const combinados = [...archivos, ...validos];

    if (combinados.length > MAX_ARCHIVOS) {
      errores.push(`Máximo ${MAX_ARCHIVOS} archivos`);
    }

    setArchivos(combinados.slice(0, MAX_ARCHIVOS));
    setMensaje(errores.join('. '));
  }

  function seleccionar(event: ChangeEvent<HTMLInputElement>) {
    if (event.target.files) agregarArchivos(event.target.files);
    event.target.value = '';
  }

  function soltar(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setArrastrando(false);
    if (event.dataTransfer.files) agregarArchivos(event.dataTransfer.files);
  }

  async function enviar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMensaje('');

    if (!correo.trim() || !asunto.trim() || !idCategoria || !descripcion.trim()) {
      setMensaje('Complete correo, asunto, área, categoría y descripción.');
      return;
    }

    const datos = new FormData();
    datos.append('correo', correo.trim());
    datos.append('asunto', asunto.trim());
    datos.append('idCategoria', String(idCategoria));
    datos.append('descripcion', descripcion.trim());
    if (sitioWeb) datos.append('sitioWeb', sitioWeb);
    archivos.forEach((archivo) => datos.append('archivos', archivo));

    setEnviando(true);

    try {
      const respuesta = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/publico/tickets`,
        { method: 'POST', body: datos },
      );

      const data = await respuesta.json().catch(() => null);

      if (!respuesta.ok) {
        setMensaje(
          Array.isArray(data?.message)
            ? data.message.join('. ')
            : data?.message ?? 'No fue posible enviar el ticket.',
        );
        return;
      }

      setResultado(data);
    } catch {
      setMensaje('No fue posible conectar con el servidor.');
    } finally {
      setEnviando(false);
    }
  }

  function nuevoTicket() {
    setResultado(null);
    setAsunto('');
    setIdCategoria(null);
    setClaveSelector((k) => k + 1);
    setDescripcion('');
    setArchivos([]);
    setMensaje('');
  }

  const claseCampo =
    'w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#1F4697] focus:ring-2 focus:ring-blue-100';

  return (
    <main className="min-h-screen bg-slate-100">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4">
          <Image
            src="/Tickets/images/logo-master.png"
            alt="Grupo Master"
            width={170}
            height={36}
            className="h-9 w-auto object-contain"
            priority
          />
          <nav className="flex items-center gap-4 text-sm font-semibold">
            <Link href="/soporte/soluciones" className="text-[#1F4697] hover:underline">
              Soluciones
            </Link>
            <Link href="/" className="text-slate-600 hover:underline">
              Iniciar sesión
            </Link>
            <BotonTema />
          </nav>
        </div>
      </header>

      <section className="mx-auto max-w-3xl px-4 py-8">
        <p className="mb-1 text-sm font-semibold text-[#EC2328]">
          Portal de Tickets
        </p>
        <h1 className="text-2xl font-bold text-[#1F4697] sm:text-3xl">
          Nuevo ticket de soporte
        </h1>
        <p className="mt-2 text-[#61605E]">
          Describa su problema. Le enviaremos el número de ticket a su correo y
          le avisaremos cuando sea asignado, resuelto o cerrado.
        </p>

        {resultado ? (
          <div className="mt-8 rounded-xl border border-green-200 bg-white p-6 shadow-sm">
            <div className="mb-4 h-1 w-10 rounded-full bg-green-500" />
            <h2 className="text-xl font-bold text-slate-900">
              Ticket registrado
            </h2>
            <p className="mt-4 text-sm text-[#61605E]">Su número de ticket es</p>
            <p className="mt-1 text-4xl font-bold tracking-wide text-[#1F4697]">
              {resultado.codigo}
            </p>
            <p className="mt-4 text-sm leading-6 text-slate-700">
              Enviamos la confirmación a <strong>{resultado.correo}</strong>.
              Conserve el número para dar seguimiento.
            </p>

            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <a
                href={resultado.enlaceSeguimiento}
                className="rounded-lg bg-[#1F4697] px-4 py-3 text-center font-semibold text-white transition hover:bg-blue-900"
              >
                Ver seguimiento
              </a>
              <button
                type="button"
                onClick={nuevoTicket}
                className="rounded-lg border border-slate-300 px-4 py-3 font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Crear otro ticket
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={enviar}
            className="mt-8 space-y-5 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
            noValidate
          >
            <div>
              <label htmlFor="correo" className="mb-2 block text-sm font-semibold text-slate-700">
                Correo electrónico *
              </label>
              <input
                id="correo"
                type="email"
                autoComplete="email"
                value={correo}
                onChange={(e) => setCorreo(e.target.value)}
                placeholder="nombre@grupomaster.com.gt"
                maxLength={150}
                required
                className={claseCampo}
              />
            </div>

            <div>
              <label htmlFor="asunto" className="mb-2 block text-sm font-semibold text-slate-700">
                Asunto *
              </label>
              <input
                id="asunto"
                type="text"
                value={asunto}
                onChange={(e) => setAsunto(e.target.value)}
                placeholder="Resumen breve del problema"
                maxLength={150}
                required
                className={claseCampo}
              />
            </div>

            <SelectorCategoria
              key={claveSelector}
              arbol={areas}
              valor={idCategoria}
              onChange={setIdCategoria}
              onAreaChange={setIdAreaElegida}
            />

            <SolucionesSugeridas
              publico
              idArea={idAreaElegida}
              idCategoria={idCategoria}
              titulo="Antes de enviar, revise estas soluciones"
            />

            <div>
              <label htmlFor="descripcion" className="mb-2 block text-sm font-semibold text-slate-700">
                Descripción *
              </label>
              <textarea
                id="descripcion"
                rows={6}
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                placeholder="Explique qué sucede, desde cuándo, y cualquier detalle que ayude a resolverlo."
                maxLength={5000}
                required
                className={`${claseCampo} resize-y`}
              />
            </div>

            {/* Campo trampa para bots: oculto a las personas */}
            <div className="hidden" aria-hidden="true">
              <label htmlFor="sitioWeb">Sitio web</label>
              <input
                id="sitioWeb"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={sitioWeb}
                onChange={(e) => setSitioWeb(e.target.value)}
              />
            </div>

            <div>
              <p className="mb-2 block text-sm font-semibold text-slate-700">
                Archivos adjuntos (opcional)
              </p>
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setArrastrando(true);
                }}
                onDragLeave={() => setArrastrando(false)}
                onDrop={soltar}
                onClick={() => inputArchivos.current?.click()}
                className={`cursor-pointer rounded-lg border-2 border-dashed px-4 py-6 text-center text-sm transition ${
                  arrastrando
                    ? 'border-[#1F4697] bg-blue-50'
                    : 'border-slate-300 bg-slate-50 hover:border-[#1F4697]'
                }`}
              >
                <p className="font-semibold text-[#1F4697]">
                  Haga clic o arrastre archivos aquí
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  JPG, PNG, PDF, Word o Excel · máximo {MAX_ARCHIVOS} archivos de 10 MB
                </p>
                <input
                  ref={inputArchivos}
                  type="file"
                  multiple
                  accept={EXTENSIONES}
                  onChange={seleccionar}
                  className="hidden"
                />
              </div>

              {archivos.length > 0 && (
                <ul className="mt-3 divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {archivos.map((archivo, indice) => (
                    <li
                      key={`${archivo.name}-${indice}`}
                      className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
                    >
                      <span className="truncate text-slate-700">
                        {archivo.name}{' '}
                        <span className="text-xs text-slate-400">
                          ({formatearTamano(archivo.size)})
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setArchivos(archivos.filter((_, i) => i !== indice))
                        }
                        className="shrink-0 text-xs font-semibold text-red-600 hover:underline"
                      >
                        Quitar
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {mensaje && (
              <div className="rounded-lg border border-red-100 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                {mensaje}
              </div>
            )}

            <button
              type="submit"
              disabled={enviando}
              className="w-full rounded-lg bg-[#EC2328] px-4 py-3.5 font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {enviando ? 'Enviando...' : 'Enviar ticket'}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
