/*
 * Documentos del DM (HTML del repo de la campaña) mostrados con el estilo de la app.
 * Se queda solo con el contenido (texto, tablas, listas, imágenes): sin estilos, scripts, formularios
 * ni dibujos, y con una lista cerrada de etiquetas y atributos para que nada del archivo se ejecute.
 */

const DROP = new Set([
  'script', 'style', 'link', 'meta', 'title', 'head', 'svg', 'form', 'input', 'button', 'select', 'textarea', 'label', 'option',
  'noscript', 'iframe', 'object', 'embed', 'canvas', 'template', 'nav', 'audio', 'video', 'source', 'map', 'area', 'base', 'colgroup', 'col'
]);
const KEEP = new Set([
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption',
  'b', 'strong', 'i', 'em', 'u', 'br', 'small', 'span', 'div', 'section', 'article', 'header', 'aside', 'details', 'summary',
  'img', 'figure', 'figcaption', 'dl', 'dt', 'dd', 'time', 'blockquote', 'hr', 'abbr', 'sup', 'sub', 'mark', 'main'
]);
// Partes que solo sirven en papel o en la página suelta (sellos, firmas, avisos de "desliza", hojas para rellenar).
const DROP_CLASSES = ['no-print', 'print-only', 'hint', 'mapbox', 'legend2', 'crest', 'sig', 'navchips', 'yearsec', 'mini', 'trk', 'stamp', 'tscroll-hint', 'form', 'picks'];
const ATTRS: Record<string, string[]> = { td: ['colspan', 'rowspan'], th: ['colspan', 'rowspan'], details: ['open'], img: ['src', 'alt'] };

function dropByClass(el: Element): boolean {
  for (const c of el.classList) if (DROP_CLASSES.includes(c) || c.startsWith('trk-')) return true;
  return false;
}

/* Entre dos etiquetas pegadas ("<b>15:00</b><span>Recibes…") el diseño original ponía separación con CSS: aquí, un espacio. */
const TABLE_PARTS = new Set(['table', 'thead', 'tbody', 'tfoot', 'tr', 'colgroup']);
function spaced(kids: Node[], doc: Document, tag: string): Node[] {
  if (TABLE_PARTS.has(tag)) return kids;
  const out: Node[] = [];
  for (const k of kids) {
    const prev = out[out.length - 1];
    if (prev && prev.nodeType !== Node.TEXT_NODE && k.nodeType !== Node.TEXT_NODE && (prev as Element).tagName !== 'BR' && (k as Element).tagName !== 'BR')
      out.push(doc.createTextNode(' '));
    out.push(k);
  }
  return out;
}

function clean(node: Node, doc: Document, base: string): Node | null {
  if (node.nodeType === Node.TEXT_NODE) return doc.createTextNode(node.textContent ?? '');
  if (node.nodeType !== Node.ELEMENT_NODE) return null;
  const el = node as Element;
  const tag = el.tagName.toLowerCase();
  if (DROP.has(tag) || dropByClass(el) || el.hasAttribute('hidden')) return null;
  const kids = spaced([...el.childNodes].map((k) => clean(k, doc, base)).filter((k): k is Node => !!k), doc, tag);
  // Etiqueta desconocida (o un enlace): se queda su contenido.
  if (!KEEP.has(tag)) {
    const frag = doc.createDocumentFragment();
    kids.forEach((k) => frag.appendChild(k));
    return frag;
  }
  const out = doc.createElement(tag);
  for (const a of ATTRS[tag] ?? []) {
    const v = el.getAttribute(a);
    if (v === null) continue;
    if (a === 'src') {
      try {
        const u = new URL(v, base);
        if (u.protocol === 'https:' || u.protocol === 'http:' || u.protocol === 'data:') out.setAttribute('src', u.href);
      } catch {
        /* ruta rara: sin imagen */
      }
    } else out.setAttribute(a, v.slice(0, 40));
  }
  const cls = [...el.classList].filter((c) => /^[a-z][\w-]{0,30}$/i.test(c)).slice(0, 4);
  if (cls.length) out.setAttribute('class', cls.join(' '));
  if (tag === 'img') out.setAttribute('loading', 'lazy');
  kids.forEach((k) => out.appendChild(k));
  return out;
}

/* Devuelve el HTML limpio del documento. `base` es el link del archivo, para resolver las imágenes. */
export function cleanDoc(html: string, base: string): string {
  const src = new DOMParser().parseFromString(html, 'text/html');
  const root = src.querySelector('main') ?? src.body;
  // La cabecera de la hoja (escudo, título, subtítulo) y el pie (firma, oficina) ya los pone la app.
  for (const h of [...src.querySelectorAll('header')]) if (h.querySelector('h1')) h.remove();
  for (const h of [...src.querySelectorAll('footer, h1')]) h.remove();
  const out = document.implementation.createHTMLDocument('');
  const box = out.createElement('div');
  for (const k of [...root.childNodes]) {
    const c = clean(k, out, base);
    if (c) box.appendChild(c);
  }
  // Fuera bloques que quedaron vacíos (eran solo dibujos o controles).
  for (const el of [...box.querySelectorAll('div, span, section, p, li, td, figure')].reverse())
    if (!el.textContent?.trim() && !el.querySelector('img') && el.tagName !== 'TD') el.remove();
  // Títulos que se quedaron sin nada debajo (su contenido era una hoja para rellenar o un dibujo).
  const level = (el: Element | null) => (el && /^H[1-6]$/.test(el.tagName) ? +el.tagName[1] : 0);
  for (const h of [...box.querySelectorAll('h2, h3, h4')].reverse()) {
    const next = h.nextElementSibling;
    if (!next || (level(next) && level(next) <= level(h))) h.remove();
  }
  for (const el of [...box.querySelectorAll('section, div')].reverse()) if (!el.textContent?.trim() && !el.querySelector('img')) el.remove();
  return box.innerHTML;
}
