/*
 * Convierte el contenido del editor (HTML) en un archivo
 * Word (.docx) o PDF, directamente en el navegador.
 */

import type {
  IParagraphOptions,
  ParagraphChild,
} from 'docx';

const ANCHO_MAX_IMAGEN = 600; // px en el documento de Word

/* ------------------------------------------------------------------ */
/* Utilidades                                                          */
/* ------------------------------------------------------------------ */

export function nombreArchivoSeguro(titulo: string, extension: string) {
  const base =
    titulo
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-zA-Z0-9 _-]+/g, '')
      .trim()
      .replace(/\s+/g, '_')
      .slice(0, 80) || 'documento';
  return `${base}.${extension}`;
}

function dimensionesImagen(src: string): Promise<{ ancho: number; alto: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ ancho: img.naturalWidth || 400, alto: img.naturalHeight || 300 });
    img.onerror = () => resolve({ ancho: 400, alto: 300 });
    img.src = src;
  });
}

function datosBase64(src: string): { datos: Uint8Array; tipo: 'png' | 'jpg' | 'gif' | 'bmp' } | null {
  const m = src.match(/^data:image\/(png|jpe?g|gif|bmp);base64,(.+)$/i);
  if (!m) return null;
  const binario = atob(m[2]);
  const datos = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) datos[i] = binario.charCodeAt(i);
  const t = m[1].toLowerCase();
  return { datos, tipo: t === 'jpeg' || t === 'jpg' ? 'jpg' : (t as 'png' | 'gif' | 'bmp') };
}

/* ------------------------------------------------------------------ */
/* Word                                                                */
/* ------------------------------------------------------------------ */

export async function htmlADocx(titulo: string, html: string, descripcion?: string): Promise<Blob> {
  const docx = await import('docx');
  const {
    AlignmentType,
    BorderStyle,
    Document,
    ExternalHyperlink,
    HeadingLevel,
    ImageRun,
    LevelFormat,
    Packer,
    Paragraph,
    TextRun,
  } = docx;

  const raiz = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html').body
    .firstElementChild as HTMLElement;

  interface Formato {
    bold?: boolean;
    italics?: boolean;
    underline?: boolean;
    strike?: boolean;
    codigo?: boolean;
    color?: string;
  }

  const alineacion = (el: Element) => {
    const a = (el as HTMLElement).style?.textAlign;
    if (a === 'center') return AlignmentType.CENTER;
    if (a === 'right') return AlignmentType.RIGHT;
    if (a === 'justify') return AlignmentType.JUSTIFIED;
    return undefined;
  };

  /* Contenido en línea de un elemento → runs. */
  async function enLinea(nodo: Node, f: Formato): Promise<ParagraphChild[]> {
    const salida: ParagraphChild[] = [];

    for (const hijo of Array.from(nodo.childNodes)) {
      if (hijo.nodeType === Node.TEXT_NODE) {
        const texto = hijo.textContent ?? '';
        if (texto) {
          salida.push(
            new TextRun({
              text: texto,
              bold: f.bold,
              italics: f.italics,
              underline: f.underline ? {} : undefined,
              strike: f.strike,
              color: f.color,
              font: f.codigo ? 'Consolas' : undefined,
              shading: f.codigo ? { fill: 'F1F5F9' } : undefined,
            }),
          );
        }
        continue;
      }

      if (hijo.nodeType !== Node.ELEMENT_NODE) continue;
      const el = hijo as HTMLElement;
      const etiqueta = el.tagName.toLowerCase();

      if (etiqueta === 'br') {
        salida.push(new TextRun({ text: '', break: 1 }));
      } else if (etiqueta === 'img') {
        const run = await imagen(el as HTMLImageElement);
        if (run) salida.push(run);
      } else if (etiqueta === 'a') {
        const hijos = await enLinea(el, { ...f, color: '1F4697', underline: true });
        salida.push(
          new ExternalHyperlink({
            link: el.getAttribute('href') ?? '',
            children: hijos.filter((h) => h instanceof TextRun) as InstanceType<typeof TextRun>[],
          }),
        );
      } else {
        const nf: Formato = { ...f };
        if (etiqueta === 'strong' || etiqueta === 'b') nf.bold = true;
        if (etiqueta === 'em' || etiqueta === 'i') nf.italics = true;
        if (etiqueta === 'u') nf.underline = true;
        if (etiqueta === 's' || etiqueta === 'strike' || etiqueta === 'del') nf.strike = true;
        if (etiqueta === 'code') nf.codigo = true;
        salida.push(...(await enLinea(el, nf)));
      }
    }

    return salida;
  }

  async function imagen(img: HTMLImageElement) {
    const src = img.getAttribute('src') ?? '';
    const d = datosBase64(src);
    if (!d) return null;
    const { ancho, alto } = await dimensionesImagen(src);
    const escala = Math.min(1, ANCHO_MAX_IMAGEN / ancho);
    return new ImageRun({
      type: d.tipo,
      data: d.datos,
      transformation: {
        width: Math.round(ancho * escala),
        height: Math.round(alto * escala),
      },
    });
  }

  const parrafos: InstanceType<typeof Paragraph>[] = [];
  let numeroLista = 0;

  async function bloque(el: HTMLElement, nivelLista = 0, opcionesExtra: Partial<IParagraphOptions> = {}) {
    const etiqueta = el.tagName.toLowerCase();

    switch (etiqueta) {
      case 'h1':
      case 'h2':
      case 'h3':
        parrafos.push(
          new Paragraph({
            heading:
              etiqueta === 'h1'
                ? HeadingLevel.HEADING_1
                : etiqueta === 'h2'
                  ? HeadingLevel.HEADING_2
                  : HeadingLevel.HEADING_3,
            alignment: alineacion(el),
            children: await enLinea(el, {}),
          }),
        );
        return;

      case 'p':
        parrafos.push(
          new Paragraph({
            alignment: alineacion(el),
            spacing: { after: 120 },
            children: await enLinea(el, {}),
            ...opcionesExtra,
          }),
        );
        return;

      case 'ul':
      case 'ol': {
        /* Cada lista numerada usa su propia referencia para reiniciar en 1. */
        const referencia = etiqueta === 'ol' ? `numerada-${++numeroLista}` : '';
        for (const li of Array.from(el.children)) {
          if (li.tagName.toLowerCase() !== 'li') continue;
          const hijosInline: Node[] = [];
          const sublistas: HTMLElement[] = [];
          for (const n of Array.from(li.childNodes)) {
            if (n.nodeType === Node.ELEMENT_NODE && ['ul', 'ol'].includes((n as HTMLElement).tagName.toLowerCase())) {
              sublistas.push(n as HTMLElement);
            } else {
              hijosInline.push(n);
            }
          }
          const contenedor = document.createElement('span');
          for (const n of hijosInline) {
            if (n.nodeType === Node.ELEMENT_NODE && (n as HTMLElement).tagName.toLowerCase() === 'p') {
              for (const c of Array.from(n.childNodes)) contenedor.appendChild(c.cloneNode(true));
            } else {
              contenedor.appendChild(n.cloneNode(true));
            }
          }
          parrafos.push(
            new Paragraph({
              children: await enLinea(contenedor, {}),
              ...(etiqueta === 'ul'
                ? { bullet: { level: nivelLista } }
                : { numbering: { reference: referencia, level: nivelLista } }),
            }),
          );
          for (const sub of sublistas) await bloque(sub, Math.min(nivelLista + 1, 2));
        }
        return;
      }

      case 'blockquote':
        for (const hijo of Array.from(el.children)) {
          await bloque(hijo as HTMLElement, nivelLista, {
            indent: { left: 400 },
            border: { left: { style: BorderStyle.SINGLE, size: 18, color: 'CBD5E1', space: 8 } },
          });
        }
        return;

      case 'pre':
        for (const linea of (el.textContent ?? '').split('\n')) {
          parrafos.push(
            new Paragraph({
              shading: { fill: 'F1F5F9' },
              spacing: { after: 0 },
              children: [new TextRun({ text: linea, font: 'Consolas', size: 18 })],
            }),
          );
        }
        return;

      case 'hr':
        parrafos.push(
          new Paragraph({
            border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: 'CBD5E1', space: 4 } },
            children: [],
          }),
        );
        return;

      case 'img': {
        const run = await imagen(el as HTMLImageElement);
        if (run) parrafos.push(new Paragraph({ children: [run] }));
        return;
      }

      default:
        if (el.children.length) {
          for (const hijo of Array.from(el.children)) await bloque(hijo as HTMLElement, nivelLista);
        } else if (el.textContent?.trim()) {
          parrafos.push(new Paragraph({ children: await enLinea(el, {}) }));
        }
    }
  }

  for (const hijo of Array.from(raiz.children)) {
    await bloque(hijo as HTMLElement);
  }

  const encabezado = [
    new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun({ text: titulo })] }),
    ...(descripcion
      ? [new Paragraph({ spacing: { after: 240 }, children: [new TextRun({ text: descripcion, italics: true, color: '64748B' })] })]
      : []),
  ];

  const documento = new Document({
    creator: 'Portal de Tickets · Grupo Master',
    title: titulo,
    styles: {
      default: { document: { run: { font: 'Calibri', size: 22 } } },
      paragraphStyles: [
        { id: 'Title', name: 'Title', basedOn: 'Normal', run: { size: 44, bold: true, color: '1F4697' }, paragraph: { spacing: { after: 200 } } },
        { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', run: { size: 34, bold: true, color: '1F4697' }, paragraph: { spacing: { before: 280, after: 120 } } },
        { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', run: { size: 28, bold: true, color: '1F4697' }, paragraph: { spacing: { before: 240, after: 100 } } },
        { id: 'Heading3', name: 'Heading 3', basedOn: 'Normal', next: 'Normal', run: { size: 24, bold: true }, paragraph: { spacing: { before: 200, after: 80 } } },
      ],
    },
    numbering: {
      config: Array.from({ length: Math.max(1, numeroLista) }, (_, i) => ({
          reference: `numerada-${i + 1}`,
          levels: [0, 1, 2].map((nivel) => ({
            level: nivel,
            start: 1,
            format: [LevelFormat.DECIMAL, LevelFormat.LOWER_LETTER, LevelFormat.LOWER_ROMAN][nivel],
            text: `%${nivel + 1}.`,
            alignment: AlignmentType.START,
            style: { paragraph: { indent: { left: 720 * (nivel + 1), hanging: 360 } } },
          })),
        })),
    },
    sections: [
      {
        properties: { page: { margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } },
        children: [...encabezado, ...parrafos],
      },
    ],
  });

  return Packer.toBlob(documento);
}

/* ------------------------------------------------------------------ */
/* PDF                                                                 */
/* ------------------------------------------------------------------ */

export async function htmlAPdf(titulo: string, html: string, descripcion?: string): Promise<Blob> {
  const [{ jsPDF }, html2canvasMod] = await Promise.all([import('jspdf'), import('html2canvas')]);

  /* jsPDF busca html2canvas en window. */
  (window as unknown as { html2canvas: unknown }).html2canvas = html2canvasMod.default;

  const ANCHO = 680;

  const contenedor = document.createElement('div');
  /* Detrás del contenido de la página (html2canvas no dibuja elementos fuera de pantalla). */
  contenedor.style.position = 'absolute';
  contenedor.style.left = '0';
  contenedor.style.top = '0';
  contenedor.style.zIndex = '-9999';
  contenedor.style.pointerEvents = 'none';
  contenedor.style.width = `${ANCHO}px`;
  contenedor.style.background = '#ffffff';
  contenedor.style.fontFamily = 'Arial, Helvetica, sans-serif';

  const tituloEl = document.createElement('h1');
  tituloEl.textContent = titulo;
  tituloEl.style.cssText = 'font-size:26px;font-weight:700;color:#1f4697;margin:0 0 8px;line-height:1.25;';
  contenedor.appendChild(tituloEl);

  if (descripcion) {
    const d = document.createElement('p');
    d.textContent = descripcion;
    d.style.cssText = 'font-size:13px;color:#64748b;margin:0 0 18px;font-style:italic;';
    contenedor.appendChild(d);
  }

  const cuerpo = document.createElement('div');
  cuerpo.className = 'contenido-doc';
  cuerpo.innerHTML = html;
  contenedor.appendChild(cuerpo);

  document.body.appendChild(contenedor);

  try {
    /* Esperar a que carguen las imágenes. */
    await Promise.all(
      Array.from(contenedor.querySelectorAll('img')).map(
        (img) =>
          new Promise<void>((resolve) => {
            if (img.complete) return resolve();
            img.onload = () => resolve();
            img.onerror = () => resolve();
          }),
      ),
    );

    const pdf = new jsPDF({ unit: 'pt', format: 'letter', compress: true });
    const margen = 48;
    const anchoUtil = pdf.internal.pageSize.getWidth() - margen * 2;

    await new Promise<void>((resolve) => {
      pdf.html(contenedor, {
        x: 0,
        y: 0,
        width: anchoUtil,
        windowWidth: ANCHO,
        margin: [margen, margen, margen, margen],
        autoPaging: 'text',
        html2canvas: { useCORS: true, backgroundColor: '#ffffff' },
        callback: () => resolve(),
      });
    });

    pdf.setProperties({ title: titulo, creator: 'Portal de Tickets · Grupo Master' });

    return pdf.output('blob');
  } finally {
    contenedor.remove();
  }
}

export function descargarBlob(blob: Blob, nombre: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
