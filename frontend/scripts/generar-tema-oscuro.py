"""
Genera app/tema-oscuro.css: equivalentes oscuros de las clases de color
de Tailwind que usan las pantallas (bg-white, text-slate-700, bg-red-50...).

Se ejecuta después de agregar pantallas o colores nuevos:
    python scripts/generar-tema-oscuro.py

Las reglas aplican solo con <html class="dark">.
"""
import os
import re

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CARPETAS = ['app', 'components']
SALIDA = os.path.join(RAIZ, 'app', 'tema-oscuro.css')

# Valores base de la paleta de Tailwind (para tintes translúcidos)
C500 = {
    'red': (239, 68, 68), 'blue': (59, 130, 246), 'green': (34, 197, 94),
    'emerald': (16, 185, 129), 'amber': (245, 158, 11), 'yellow': (234, 179, 8),
    'orange': (249, 115, 22), 'indigo': (99, 102, 241), 'violet': (139, 92, 246),
    'purple': (168, 85, 247), 'sky': (14, 165, 233), 'rose': (244, 63, 94),
    'pink': (236, 72, 153), 'teal': (20, 184, 166), 'cyan': (6, 182, 212),
    'lime': (132, 204, 22),
}
CLAROS = {  # tonos 200 / 300 / 400 para texto sobre fondo oscuro
    'red': ('#fecaca', '#fca5a5', '#f87171'), 'blue': ('#bfdbfe', '#93c5fd', '#60a5fa'),
    'green': ('#bbf7d0', '#86efac', '#4ade80'), 'emerald': ('#a7f3d0', '#6ee7b7', '#34d399'),
    'amber': ('#fde68a', '#fcd34d', '#fbbf24'), 'yellow': ('#fef08a', '#fde047', '#facc15'),
    'orange': ('#fed7aa', '#fdba74', '#fb923c'), 'indigo': ('#c7d2fe', '#a5b4fc', '#818cf8'),
    'violet': ('#ddd6fe', '#c4b5fd', '#a78bfa'), 'purple': ('#e9d5ff', '#d8b4fe', '#c084fc'),
    'sky': ('#bae6fd', '#7dd3fc', '#38bdf8'), 'rose': ('#fecdd3', '#fda4af', '#fb7185'),
    'pink': ('#fbcfe8', '#f9a8d4', '#f472b6'), 'teal': ('#99f6e4', '#5eead4', '#2dd4bf'),
    'cyan': ('#a5f3fc', '#67e8f9', '#22d3ee'), 'lime': ('#d9f99d', '#bef264', '#a3e635'),
}

FONDO = '#0b1220'
SUPERFICIE = (17, 26, 46)

NEUTRO_BG = {
    'white': SUPERFICIE, '50': (22, 32, 54), '100': (27, 39, 64), '200': (38, 51, 77),
    '300': (51, 67, 96), '400': (75, 93, 122),
}
NEUTRO_TEXTO = {
    '900': '#f1f5f9', '800': '#e2e8f0', '700': '#cbd5e1', '600': '#b6c2d3',
    '500': '#94a3b8', '400': '#7c8ba1', '300': '#64748b',
}
NEUTRO_BORDE = {
    'white': (38, 51, 77), '50': (31, 43, 68), '100': (31, 43, 68), '200': (42, 56, 82),
    '300': (54, 70, 95), '400': (75, 93, 122),
}

HEX = {
    ('text', '#1F4697'): '#8fb3f5', ('border', '#1F4697'): '#5b8def',
    ('text', '#61605E'): '#a3adbd', ('bg', '#F5F6F8'): FONDO,
    ('text', '#EC2328'): '#ff6b6b', ('fill', '#1F4697'): '#8fb3f5',
    ('stroke', '#1F4697'): '#8fb3f5',
}

PSEUDO = {
    'hover': ':hover', 'focus': ':focus', 'focus-visible': ':focus-visible',
    'focus-within': ':focus-within', 'active': ':active', 'disabled': ':disabled',
}
MEDIA = {'sm': 640, 'md': 768, 'lg': 1024, 'xl': 1280, '2xl': 1536}

PATRON = re.compile(
    r'(?<![\w\-:\[])((?:[a-z0-9\-]+:)*)'
    r'(bg|text|border(?:-[xytblr])?|ring|divide|fill|stroke|outline)-'
    r'(white|black|slate|gray|zinc|neutral|red|blue|green|emerald|amber|yellow|orange|indigo|violet|purple|sky|rose|pink|teal|cyan|lime|\[#[0-9A-Fa-f]{6}\])'
    r'(?:-(\d{2,3}))?(?:/(\d{1,3}))?(?![\w\-\[])'
)


def rgba(c, a):
    return f'rgb({c[0]} {c[1]} {c[2]} / {a:g})'


def valor_oscuro(util, color, tono, alfa):
    """Devuelve el color oscuro o None si la clase se deja igual."""
    a = (int(alfa) / 100) if alfa else 1
    base = util.split('-')[0] if util.startswith('border') else util

    if color.startswith('['):
        hexa = color[1:-1].upper()
        clave = (base, '#' + hexa[1:]) if hexa.startswith('#') else None
        for (u, h), v in HEX.items():
            if u == base and h.upper() == hexa:
                return v if a == 1 else None
        return None

    if color == 'black':
        return None

    if color in ('white', 'slate', 'gray', 'zinc', 'neutral'):
        t = 'white' if color == 'white' else tono
        if base == 'bg':
            if color == 'white' and a < 0.8:
                return None  # velos blancos sobre fondos de marca
            c = NEUTRO_BG.get(t)
            return rgba(c, a) if c else None
        if base == 'text':
            return NEUTRO_TEXTO.get(t)
        if base in ('border', 'divide', 'ring', 'outline'):
            if color == 'white' and a < 0.8:
                return None
            c = NEUTRO_BORDE.get(t)
            return rgba(c, a) if c else None
        return None

    c = C500[color]
    t = int(tono) if tono else 500
    if base == 'bg':
        alfas = {50: .12, 100: .2, 200: .3, 300: .4}
        return rgba(c, alfas[t] * a) if t in alfas else None
    if base == 'text':
        claro = CLAROS[color]
        return {900: claro[0], 800: claro[0], 700: claro[1], 600: claro[2]}.get(t)
    if base in ('border', 'divide', 'outline'):
        alfas = {50: .2, 100: .25, 200: .35, 300: .5}
        return rgba(c, alfas[t] * a) if t in alfas else None
    if base == 'ring':
        return rgba(c, .35) if t <= 200 else None
    return None


def escapar(clase):
    return re.sub(r'([:/\[\]#.])', r'\\\1', clase)


def propiedad(util, valor):
    if util == 'bg':
        return f'background-color: {valor}'
    if util == 'text':
        return f'color: {valor}'
    if util == 'ring':
        return f'--tw-ring-color: {valor}'
    if util == 'fill':
        return f'fill: {valor}'
    if util == 'stroke':
        return f'stroke: {valor}'
    if util == 'outline':
        return f'outline-color: {valor}'
    if util == 'border':
        return f'border-color: {valor}'
    lados = {'x': ['left', 'right'], 'y': ['top', 'bottom'], 't': ['top'], 'b': ['bottom'], 'l': ['left'], 'r': ['right']}
    if util.startswith('border-'):
        return '; '.join(f'border-{l}-color: {valor}' for l in lados[util[-1]])
    if util == 'divide':
        return f'border-color: {valor}'
    return None


clases = set()
for carpeta in CARPETAS:
    for raiz, _, archivos in os.walk(os.path.join(RAIZ, carpeta)):
        for nombre in archivos:
            if nombre.endswith('.tsx') or nombre.endswith('.ts'):
                texto = open(os.path.join(raiz, nombre), encoding='utf-8').read()
                for m in PATRON.finditer(texto):
                    clases.add(tuple(x or '' for x in m.groups()))

reglas_base, reglas_media = [], {}
for variantes, util, color, tono, alfa in sorted(clases, key=lambda g: (g[0].count(':'), g)):
    valor = valor_oscuro(util, color, tono, alfa)
    if not valor:
        continue
    decl = propiedad(util, valor)
    if not decl:
        continue

    clase = f'{variantes}{util}-{color}' + (f'-{tono}' if tono else '') + (f'/{alfa}' if alfa else '')
    selector = '.' + escapar(clase)
    media = None
    grupo = ''
    placeholder = False
    sufijo = ''
    valido = True
    for v in [x for x in variantes.split(':') if x]:
        if v in PSEUDO:
            sufijo += PSEUDO[v]
        elif v in MEDIA:
            media = MEDIA[v]
        elif v == 'group-hover':
            grupo = '.group:hover '
        elif v == 'placeholder':
            placeholder = True
        elif v == 'dark':
            valido = False
        else:
            valido = False
    if not valido:
        continue

    selector = f'html.dark {grupo}{selector}{sufijo}'
    if placeholder:
        selector += '::placeholder'
    if util == 'divide':
        selector += ' > :not(:last-child)'

    regla = f'{selector} {{ {decl}; }}'
    if media:
        reglas_media.setdefault(media, []).append(regla)
    else:
        reglas_base.append(regla)

salida = [
    '/* Archivo generado por scripts/generar-tema-oscuro.py: no editar a mano. */',
    '',
    'html.dark { color-scheme: dark; --background: %s; --foreground: #e2e8f0; }' % FONDO,
    'html.dark body { background: %s; color: #e2e8f0; }' % FONDO,
    '',
]
salida += reglas_base
for ancho in sorted(reglas_media):
    salida.append(f'@media (min-width: {ancho}px) {{')
    salida += ['  ' + r for r in reglas_media[ancho]]
    salida.append('}')

open(SALIDA, 'w', encoding='utf-8', newline='\n').write('\n'.join(salida) + '\n')
print(f'{len(reglas_base) + sum(len(v) for v in reglas_media.values())} reglas -> {SALIDA}')
