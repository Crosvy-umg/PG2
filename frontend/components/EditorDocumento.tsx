'use client';

import { ReactNode, useEffect, useRef } from 'react';

import { EditorContent, useEditor, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Link from '@tiptap/extension-link';
import Image from '@tiptap/extension-image';
import TextAlign from '@tiptap/extension-text-align';
import Placeholder from '@tiptap/extension-placeholder';

/*
 * Reduce imágenes grandes antes de insertarlas
 * (máx. 1400 px de ancho) para que el documento no pese demasiado.
 */
function leerImagen(archivo: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const lector = new FileReader();
    lector.onerror = () => reject(new Error('No se pudo leer la imagen'));
    lector.onload = () => {
      const img = new window.Image();
      img.onload = () => {
        const escala = Math.min(1, 1400 / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * escala);
        canvas.height = Math.round(img.height * escala);
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(String(lector.result));
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const esPng = archivo.type === 'image/png';
        resolve(canvas.toDataURL(esPng ? 'image/png' : 'image/jpeg', 0.85));
      };
      img.onerror = () => reject(new Error('Imagen no válida'));
      img.src = String(lector.result);
    };
    lector.readAsDataURL(archivo);
  });
}

function Boton({
  activo,
  onClick,
  titulo,
  children,
  deshabilitado,
}: {
  activo?: boolean;
  onClick: () => void;
  titulo: string;
  children: ReactNode;
  deshabilitado?: boolean;
}) {
  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      title={titulo}
      aria-label={titulo}
      aria-pressed={activo}
      disabled={deshabilitado}
      className={`flex h-8 min-w-8 shrink-0 items-center justify-center rounded-md px-1.5 text-sm transition disabled:opacity-40 ${
        activo ? 'bg-[#1F4697] text-white' : 'text-slate-700 hover:bg-slate-200'
      }`}
    >
      {children}
    </button>
  );
}

const Separador = () => <span className="mx-1 h-5 w-px shrink-0 bg-slate-300" />;

const svg = (d: ReactNode) => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {d}
  </svg>
);

function BarraHerramientas({ editor, onImagen }: { editor: Editor; onImagen: () => void }) {
  const nivel = editor.isActive('heading', { level: 1 })
    ? '1'
    : editor.isActive('heading', { level: 2 })
      ? '2'
      : editor.isActive('heading', { level: 3 })
        ? '3'
        : '0';

  function cambiarEstilo(valor: string) {
    const c = editor.chain().focus();
    if (valor === '0') c.setParagraph().run();
    else c.toggleHeading({ level: Number(valor) as 1 | 2 | 3 }).run();
  }

  function enlace() {
    const anterior = editor.getAttributes('link').href as string | undefined;
    const url = window.prompt('Dirección del enlace (deje vacío para quitarlo):', anterior ?? 'https://');
    if (url === null) return;
    if (!url.trim()) {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
      return;
    }
    editor.chain().focus().extendMarkRange('link').setLink({ href: url.trim() }).run();
  }

  return (
    <div className="sticky top-16 z-10 flex items-center gap-0.5 overflow-x-auto border-b border-slate-200 bg-slate-50/95 px-2 py-1.5 backdrop-blur sm:top-20">
      <Boton titulo="Deshacer" onClick={() => editor.chain().focus().undo().run()} deshabilitado={!editor.can().undo()}>
        {svg(<path d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />)}
      </Boton>
      <Boton titulo="Rehacer" onClick={() => editor.chain().focus().redo().run()} deshabilitado={!editor.can().redo()}>
        {svg(<path d="m15 14 5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />)}
      </Boton>
      <Separador />
      <select
        value={nivel}
        onChange={(e) => cambiarEstilo(e.target.value)}
        className="h-8 shrink-0 rounded-md border border-slate-300 bg-white px-2 text-sm text-slate-700"
        aria-label="Estilo de texto"
      >
        <option value="0">Texto normal</option>
        <option value="1">Título 1</option>
        <option value="2">Título 2</option>
        <option value="3">Título 3</option>
      </select>
      <Separador />
      <Boton titulo="Negrita" activo={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()}>
        <b>B</b>
      </Boton>
      <Boton titulo="Cursiva" activo={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()}>
        <i className="font-serif">I</i>
      </Boton>
      <Boton titulo="Subrayado" activo={editor.isActive('underline')} onClick={() => editor.chain().focus().toggleUnderline().run()}>
        <u>U</u>
      </Boton>
      <Boton titulo="Tachado" activo={editor.isActive('strike')} onClick={() => editor.chain().focus().toggleStrike().run()}>
        <s>S</s>
      </Boton>
      <Separador />
      <Boton titulo="Lista con viñetas" activo={editor.isActive('bulletList')} onClick={() => editor.chain().focus().toggleBulletList().run()}>
        {svg(<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" />)}
      </Boton>
      <Boton titulo="Lista numerada" activo={editor.isActive('orderedList')} onClick={() => editor.chain().focus().toggleOrderedList().run()}>
        {svg(<path d="M10 6h10M10 12h10M10 18h10M4 6h1v4M4 10h2M6 18H4c0-1 2-2 2-3s-1-1.5-2-1" />)}
      </Boton>
      <Separador />
      <Boton titulo="Alinear a la izquierda" activo={editor.isActive({ textAlign: 'left' })} onClick={() => editor.chain().focus().setTextAlign('left').run()}>
        {svg(<path d="M4 6h16M4 12h10M4 18h14" />)}
      </Boton>
      <Boton titulo="Centrar" activo={editor.isActive({ textAlign: 'center' })} onClick={() => editor.chain().focus().setTextAlign('center').run()}>
        {svg(<path d="M4 6h16M7 12h10M5 18h14" />)}
      </Boton>
      <Boton titulo="Alinear a la derecha" activo={editor.isActive({ textAlign: 'right' })} onClick={() => editor.chain().focus().setTextAlign('right').run()}>
        {svg(<path d="M4 6h16M10 12h10M6 18h14" />)}
      </Boton>
      <Separador />
      <Boton titulo="Cita o nota" activo={editor.isActive('blockquote')} onClick={() => editor.chain().focus().toggleBlockquote().run()}>
        {svg(<path d="M7 7h4v6H5v-2a4 4 0 0 1 2-4zM17 7h4v6h-6v-2a4 4 0 0 1 2-4z" />)}
      </Boton>
      <Boton titulo="Bloque de código" activo={editor.isActive('codeBlock')} onClick={() => editor.chain().focus().toggleCodeBlock().run()}>
        {svg(<path d="m8 8-4 4 4 4M16 8l4 4-4 4" />)}
      </Boton>
      <Boton titulo="Línea divisoria" onClick={() => editor.chain().focus().setHorizontalRule().run()}>
        {svg(<path d="M4 12h16" />)}
      </Boton>
      <Boton titulo="Enlace" activo={editor.isActive('link')} onClick={enlace}>
        {svg(<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />)}
      </Boton>
      <Boton titulo="Insertar imagen" onClick={onImagen}>
        {svg(
          <>
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <circle cx="9" cy="10" r="2" />
            <path d="m21 16-5-5-9 9" />
          </>,
        )}
      </Boton>
    </div>
  );
}

/*
 * Editor de documentos de solución (texto con formato,
 * listas, enlaces e imágenes). Devuelve HTML.
 */
export default function EditorDocumento({
  contenidoInicial,
  onCambio,
  onError,
}: {
  contenidoInicial: string;
  onCambio: (html: string, vacio: boolean) => void;
  onError?: (mensaje: string) => void;
}) {
  const inputImagen = useRef<HTMLInputElement>(null);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] } }),
      Underline,
      Link.configure({ openOnClick: false, autolink: true, HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' } }),
      Image.configure({ allowBase64: true }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Placeholder.configure({
        placeholder: 'Escriba aquí la solución paso a paso. Puede pegar capturas de pantalla.',
        emptyEditorClass: 'es-vacio',
      }),
    ],
    content: contenidoInicial,
    editorProps: {
      attributes: { class: 'contenido-doc px-5 py-6 sm:px-12 sm:py-10' },
      /* Pegar o soltar imágenes desde el portapapeles o el explorador. */
      handlePaste: (vista, evento) => {
        const archivos = Array.from(evento.clipboardData?.files ?? []).filter((f) => f.type.startsWith('image/'));
        if (archivos.length === 0) return false;
        evento.preventDefault();
        archivos.forEach((f) =>
          leerImagen(f)
            .then((src) => vista.dispatch(vista.state.tr.replaceSelectionWith(vista.state.schema.nodes.image.create({ src }))))
            .catch(() => onError?.('No fue posible pegar la imagen.')),
        );
        return true;
      },
      handleDrop: (vista, evento) => {
        const archivos = Array.from((evento as DragEvent).dataTransfer?.files ?? []).filter((f) => f.type.startsWith('image/'));
        if (archivos.length === 0) return false;
        evento.preventDefault();
        archivos.forEach((f) =>
          leerImagen(f)
            .then((src) => vista.dispatch(vista.state.tr.replaceSelectionWith(vista.state.schema.nodes.image.create({ src }))))
            .catch(() => onError?.('No fue posible insertar la imagen.')),
        );
        return true;
      },
    },
    onUpdate: ({ editor: e }) => onCambio(e.getHTML(), e.isEmpty),
  });

  /* Primera notificación del contenido inicial. */
  useEffect(() => {
    if (editor) onCambio(editor.getHTML(), editor.isEmpty);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor]);

  async function insertarImagen(archivo: File | undefined) {
    if (!archivo || !editor) return;
    if (!archivo.type.startsWith('image/')) {
      onError?.('Seleccione una imagen (JPG o PNG).');
      return;
    }
    try {
      const src = await leerImagen(archivo);
      editor.chain().focus().setImage({ src }).run();
    } catch {
      onError?.('No fue posible insertar la imagen.');
    }
  }

  if (!editor) {
    return <div className="h-[480px] animate-pulse rounded-2xl bg-slate-100" />;
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <BarraHerramientas editor={editor} onImagen={() => inputImagen.current?.click()} />
      <input
        ref={inputImagen}
        type="file"
        accept="image/png,image/jpeg"
        className="hidden"
        onChange={(e) => {
          insertarImagen(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <div className="bg-slate-100 p-0 sm:p-6">
        <div className="mx-auto max-w-3xl bg-white shadow-sm sm:rounded-lg">
          <EditorContent editor={editor} />
        </div>
      </div>
    </div>
  );
}
