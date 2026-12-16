"""Gera uma aula .excalidraw em lousa escura a partir de um roteiro JSON.

Uso:
    python scripts/lousa/gerar_aula.py roteiro.json saida.excalidraw
"""

from __future__ import annotations

import base64
import hashlib
import json
import math
import os
import random
import string
import sys
from typing import Any

W, H, GAP = 1600, 900, 400
GAP_SECAO = 160
GAP_SECAO_FLUXO = 120.0  # entre seções no modo fluxograma compacto
GAP_PASSO_FLUXO = 70.0  # entre passos da mesma seção
GAP_ALA_FLUXO = 90.0  # entre uma peça e o passo ao lado dela
FONT = 5  # Excalifont (traço à mão)

CORES = {
    "giz": "#e9ecef",
    "branco": "#e9ecef",
    "neutro": "#e9ecef",
    "suave": "#868e96",
    "cinza": "#868e96",
    "verde": "#69db7c",
    "amarelo": "#ffd43b",
    "azul": "#4dabf7",
    "vermelho": "#ff8787",
    "ambar": "#ffa94d",
    "laranja": "#ffa94d",
}

# Fundo escuro (e legível sob texto claro) de cada cor de borda, usado na
# hachura dos cartões, grupos e afins. Em hachura o Excalidraw desenha os
# traços na cor de fundo, então tons escuros dão uma textura discreta.
FUNDOS_ESCUROS = {
    "#e9ecef": "#181d24",
    "#868e96": "#181d24",
    "#69db7c": "#132419",
    "#ffd43b": "#241e0e",
    "#4dabf7": "#121f2e",
    "#ff8787": "#29141a",
    "#ffa94d": "#261a0d",
}

# Post-its: cores pastel com texto escuro (#121417)
NOTAS = {
    "menta": "#b2f2bb",
    "verde": "#b2f2bb",
    "amarelo": "#fff3bf",
    "ambar": "#ffd8a8",
    "rosa": "#fcc2d7",
    "lilas": "#d0bfff",
    "azul": "#a5d8ff",
}
COR_TEXTO_NOTA = "#121417"

PREENCHIMENTOS = ("hachura", "solido", "vazio")
PADROES_VALIDOS = ("completo", "palco")
PADRAO_ATUAL = "palco"

# Imagens embutidas (logos de cartão): id -> entrada de `files` do Excalidraw.
# É zerado a cada aula gerada. PASTA_ROTEIRO ajuda a achar o arquivo.
ARQUIVOS: dict[str, dict[str, Any]] = {}
# Cor da borda de cada cartão (id -> cor): seta sem `cor` herda a do cartão de origem.
COR_CARTOES: dict[str, str] = {}
PASTA_ROTEIRO = ""
MIMES_IMAGEM = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".svg": "image/svg+xml",
}


def registrar_logo(caminho: str) -> str:
    """Lê a imagem, guarda em ARQUIVOS e devolve o fileId."""
    candidatos = [caminho]
    if PASTA_ROTEIRO:
        candidatos.append(os.path.join(PASTA_ROTEIRO, caminho))
        candidatos.append(os.path.join(PASTA_ROTEIRO, "logos", caminho))
    candidatos.append(os.path.join("exemplos", "logos", caminho))
    achado = next((c for c in candidatos if os.path.isfile(c)), None)
    if achado is None:
        raise ValueError(
            f"logo '{caminho}' não encontrado. Coloque o arquivo em "
            "exemplos/logos/ (png, svg, jpg ou webp) ou omita o campo."
        )
    mime = MIMES_IMAGEM.get(os.path.splitext(achado)[1].lower())
    if mime is None:
        raise ValueError(f"logo '{caminho}': use png, svg, jpg ou webp.")
    with open(achado, "rb") as f:
        dados = f.read()
    fid = hashlib.sha1(dados).hexdigest()[:40]
    ARQUIVOS[fid] = {
        "mimeType": mime,
        "id": fid,
        "dataURL": f"data:{mime};base64,{base64.b64encode(dados).decode('ascii')}",
        "created": 1796100000000,
    }
    return fid
VARIANTES_CARTAO = ("padrao", "compacto", "pill")
FONT_CODIGO = 3  # monoespaçada (Cascadia)

ESTILOS = {
    "solida": "solid",
    "solid": "solid",
    "tracejada": "dashed",
    "tracejado": "dashed",
    "dashed": "dashed",
    "pontilhada": "dotted",
    "dotted": "dotted",
}

TAMANHOS_TEXTO = {
    "grande": 32,
    "normal": 24,
    "pequeno": 20,
}

# Grade de 4 colunas x 3 linhas dentro de uma moldura 1600x900
MARGIN_X = 80
COL_WIDTH = 300
COL_GAP = 80
COL_PITCH = COL_WIDTH + COL_GAP  # 380

ROW_YS = {1: 300, 2: 495, 3: 690}
ROW_HS = {1: 135, 2: 150, 3: 110}
ROW_PITCH = 195


def resolve_cor(nome: str | None, padrao: str = "giz") -> str:
    chave = (nome or padrao).strip().lower()
    if chave.startswith("#"):
        return chave
    if chave not in CORES:
        validas = ", ".join(sorted(CORES))
        raise ValueError(f"Cor desconhecida '{nome}'. Use: {validas}")
    return CORES[chave]


def fundo_escuro(stroke: str) -> str:
    """Tom escuro da cor da borda, para hachura sob texto claro."""
    chave = stroke.strip().lower()
    if chave in FUNDOS_ESCUROS:
        return FUNDOS_ESCUROS[chave]
    if len(chave) == 7 and chave.startswith("#"):
        try:
            r, g, b = (int(chave[i : i + 2], 16) for i in (1, 3, 5))
        except ValueError:
            return "#1c2128"
        base = (13, 17, 23)
        mix = [round(c * 0.2 + k * 0.8) for c, k in zip((r, g, b), base)]
        return "#{:02x}{:02x}{:02x}".format(*mix)
    return "#1c2128"


def resolve_nota(nome: str | None, padrao: str = "amarelo") -> str:
    chave = (nome or padrao).strip().lower()
    if chave.startswith("#"):
        return chave
    if chave not in NOTAS:
        validas = ", ".join(sorted(NOTAS))
        raise ValueError(f"Cor de nota desconhecida '{nome}'. Use: {validas}")
    return NOTAS[chave]


def grade_rect(peca: dict[str, Any]) -> tuple[float, float, float, float]:
    """Retângulo (x, y, w, h) de uma peça posicionada na grade 4x3."""
    col = float(peca["col"])
    linha = float(peca["linha"])
    largura = float(peca.get("largura", 1))
    altura = float(peca.get("altura", 1))
    return (
        col_to_x(col),
        row_to_y(linha),
        span_to_w(largura),
        row_span_to_h(linha, altura),
    )


def _estimar_largura_linha(linha: str, size: float, font: int = FONT) -> float:
    if font == FONT_CODIGO:
        return len(linha) * size * 0.64
    if linha == linha.upper():
        return len(linha) * size * 0.80
    return sum(0.80 if (ch.isupper() or ch in "_—") else 0.62 for ch in linha) * size


def estimar_largura(texto: str, size: float, font: int = FONT) -> float:
    """Largura aproximada do texto (mesma estimativa do Builder.text)."""
    linhas = texto.split("\n") or [""]
    return max(_estimar_largura_linha(ln, size, font) for ln in linhas)


def quebrar_linhas(
    texto: str, largura_max: float, size: float, font: int = FONT
) -> str:
    """Quebra texto por palavras para caber em `largura_max`, preservando `\\n`."""
    if not texto or largura_max <= 0:
        return texto
    saida: list[str] = []
    for paragrafo in texto.split("\n"):
        if not paragrafo:
            saida.append("")
            continue
        palavras = paragrafo.split(" ")
        atual = ""
        for palavra in palavras:
            if not atual:
                atual = palavra
            else:
                candidato = f"{atual} {palavra}"
                if _estimar_largura_linha(candidato, size, font) <= largura_max:
                    atual = candidato
                else:
                    saida.append(atual)
                    atual = palavra
        saida.append(atual)
    return "\n".join(saida)


def quebrar_em_duas(texto: str) -> str:
    """Quebra uma linha no espaço mais perto do meio (ou devolve igual)."""
    if "\n" in texto or " " not in texto:
        return texto
    meio = len(texto) / 2
    melhor = min((i for i, c in enumerate(texto) if c == " "), key=lambda i: abs(i - meio))
    return texto[:melhor] + "\n" + texto[melhor + 1 :]


def ajustar_texto(
    texto: str, largura_max: float, size: float, piso: float = 17.0
) -> tuple[str, float]:
    """Cabe o texto em `largura_max`: reduz a fonte até o piso e, se ainda
    não couber, quebra em duas linhas (e reduz de novo, se preciso)."""
    atual = size
    while estimar_largura(texto, atual) > largura_max and atual > piso:
        atual = max(piso, atual - 1)
    if estimar_largura(texto, atual) <= largura_max:
        return texto, atual
    duas = quebrar_em_duas(texto)
    atual = size
    while estimar_largura(duas, atual) > largura_max and atual > piso:
        atual = max(piso, atual - 1)
    return duas, atual


def _segmento_cruza(
    x1: float, y1: float, x2: float, y2: float, r: tuple[float, float, float, float]
) -> bool:
    n = max(2, int(math.hypot(x2 - x1, y2 - y1) // 8))
    rx, ry, rw, rh = r
    for k in range(n + 1):
        t = k / n
        px, py = x1 + (x2 - x1) * t, y1 + (y2 - y1) * t
        if rx <= px <= rx + rw and ry <= py <= ry + rh:
            return True
    return False


def rota_desvio(
    x1: float,
    y1: float,
    x2: float,
    y2: float,
    obstaculos: list[tuple[float, float, float, float]],
    lado: str | None = None,
) -> list[list[float]] | None:
    """Pontos (relativos ao início) de uma seta que contorna as caixas que
    estão no caminho. Sem colisão (e sem `lado` forçado) devolve None."""
    folga = 12.0
    infladas = [(ox - folga, oy - folga, ow + 2 * folga, oh + 2 * folga) for ox, oy, ow, oh in obstaculos]
    batem = [o for o in infladas if _segmento_cruza(x1, y1, x2, y2, o)]
    if not batem and lado is None:
        return None
    dx, dy = x2 - x1, y2 - y1
    horizontal = abs(dx) >= abs(dy)
    alvo = batem or infladas
    if horizontal:
        cima = min([o[1] for o in alvo] + [y1, y2]) - 28
        baixo = max([o[1] + o[3] for o in alvo] + [y1, y2]) + 28
        if lado is None:
            lado = "cima" if abs(cima - (y1 + y2) / 2) <= abs(baixo - (y1 + y2) / 2) else "baixo"
        yb = cima if lado == "cima" else baixo
        if not batem:
            yb = min(y1, y2) - 60 if lado == "cima" else max(y1, y2) + 60
        return [
            [0.0, 0.0],
            [round(dx * 0.2, 2), round(yb - y1, 2)],
            [round(dx * 0.8, 2), round(yb - y1, 2)],
            [round(dx, 2), round(dy, 2)],
        ]
    esq = min([o[0] for o in alvo] + [x1, x2]) - 28
    dire = max([o[0] + o[2] for o in alvo] + [x1, x2]) + 28
    if lado is None:
        lado = "cima" if abs(esq - (x1 + x2) / 2) <= abs(dire - (x1 + x2) / 2) else "baixo"
    xb = esq if lado == "cima" else dire
    if not batem:
        xb = min(x1, x2) - 60 if lado == "cima" else max(x1, x2) + 60
    return [
        [0.0, 0.0],
        [round(xb - x1, 2), round(dy * 0.2, 2)],
        [round(xb - x1, 2), round(dy * 0.8, 2)],
        [round(dx, 2), round(dy, 2)],
    ]


def curva_leque(dx: float, dy: float) -> list[list[float]]:
    """Seta de leque: sai do mesmo ponto do cartão pai, abre numa curva suave
    (Bézier amostrada, sem quinas) e chega na vertical no alvo. Pontos densos
    evitam o laço que o Excalidraw faz ao suavizar poucos pontos de controle."""
    if abs(dx) < 8:
        return [[0.0, 0.0], [round(dx, 2), round(dy, 2)]]
    p1 = (dx * 0.35, dy * 0.30)
    p2 = (dx, dy * 0.40)
    pts = []
    n = 14
    for i in range(n + 1):
        t = i / n
        u = 1 - t
        x = 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t**3 * dx
        y = 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t**3 * dy
        pts.append([round(x, 2), round(y, 2)])
    return pts


def curva_pontos(
    dx: float,
    dy: float,
    modo: Any,
    vertical: bool = False,
) -> list[list[float]]:
    """Pontos (relativos ao início) de uma seta orgânica.

    modo: True/"auto" faz um S quando as pontas estão desalinhadas e fica reta
    quando estão alinhadas; "suave" faz um arco leve; "s" força um S marcado.
    """
    reta = [[0.0, 0.0], [round(dx, 2), round(dy, 2)]]
    if modo in (None, False, "reta", "nao", "não"):
        return reta
    comprimento = math.hypot(dx, dy)
    if comprimento < 1:
        return reta
    horizontal = abs(dx) >= abs(dy) and not vertical
    menor = abs(dy) if horizontal else abs(dx)
    alinhada = menor < 8
    nome = modo if isinstance(modo, str) else "auto"
    if nome not in ("auto", "suave", "s", "cima", "baixo", "leque"):
        raise ValueError(
            f"curva inválida: {modo!r}. Use true, false, \"auto\", \"cima\", "
            "\"baixo\", \"suave\", \"s\" ou \"leque\"."
        )
    if nome in ("cima", "baixo"):
        return rota_desvio(0.0, 0.0, dx, dy, [], nome) or reta
    if nome == "leque":
        return curva_leque(dx, dy)

    # vetor perpendicular unitário (para arcos e S de pontas alinhadas)
    px, py = -dy / comprimento, dx / comprimento

    if nome == "suave":
        arco = min(28.0, comprimento * 0.08)
        return [
            [0.0, 0.0],
            [round(dx / 2 + px * arco, 2), round(dy / 2 + py * arco, 2)],
            [round(dx, 2), round(dy, 2)],
        ]
    if alinhada:
        if nome == "auto":
            return reta
        o = 22.0
        return [
            [0.0, 0.0],
            [round(dx * 0.33 - px * o, 2), round(dy * 0.33 - py * o, 2)],
            [round(dx * 0.67 + px * o, 2), round(dy * 0.67 + py * o, 2)],
            [round(dx, 2), round(dy, 2)],
        ]
    passos_curva = 6
    if horizontal:
        pts: list[list[float]] = []
        for i in range(passos_curva + 1):
            t = i / passos_curva
            u = 1.0 - t
            bx = 3 * u * u * t * (dx * 0.5) + 3 * u * t * t * (dx * 0.5) + t * t * t * dx
            by = (3 * u * t * t + t * t * t) * dy
            pts.append([round(bx, 2), round(by, 2)])
        return pts
    pts = []
    for i in range(passos_curva + 1):
        t = i / passos_curva
        u = 1.0 - t
        bx = (3 * u * t * t + t * t * t) * dx
        by = 3 * u * u * t * (dy * 0.5) + 3 * u * t * t * (dy * 0.5) + t * t * t * dy
        pts.append([round(bx, 2), round(by, 2)])
    return pts


def ponto_medio_curva(
    pontos: list[list[float]],
) -> tuple[float, float]:
    """Ponto aproximado do meio da seta (relativo ao início)."""
    n = len(pontos)
    if n == 2:
        return ((pontos[0][0] + pontos[1][0]) / 2, (pontos[0][1] + pontos[1][1]) / 2)
    if n == 3:
        return (pontos[1][0], pontos[1][1])
    a, b = pontos[n // 2 - 1], pontos[n // 2]
    return ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)


def girar_pecas(
    els: list[dict[str, Any]],
    cx: float,
    cy: float,
    angulo: float,
) -> None:
    """Gira os elementos em torno de (cx, cy), cada um pelo próprio centro."""
    if not angulo:
        return
    cos_a, sin_a = math.cos(angulo), math.sin(angulo)
    for el in els:
        ecx = el["x"] + el["width"] / 2
        ecy = el["y"] + el["height"] / 2
        vx, vy = ecx - cx, ecy - cy
        nx = cx + vx * cos_a - vy * sin_a
        ny = cy + vx * sin_a + vy * cos_a
        el["x"] = round(nx - el["width"] / 2, 2)
        el["y"] = round(ny - el["height"] / 2, 2)
        el["angle"] = round(el.get("angle", 0) + angulo, 4)


def agrupar(els: list[dict[str, Any]], pid: str) -> list[dict[str, Any]]:
    """Junta as peças de um componente num grupo (entram e se movem juntas)."""
    for el in els:
        el["groupIds"] = [f"g-{pid}"]
    return els


def col_to_x(col: float) -> float:
    return MARGIN_X + (col - 1) * COL_PITCH


def span_to_w(largura: float) -> float:
    return largura * COL_WIDTH + max(0.0, largura - 1) * COL_GAP


def secao_do_nome(nome: str) -> str:
    return nome.split(" > ", 1)[0] if " > " in nome else nome


def y_das_molduras(nomes: list[str]) -> list[int]:
    """Y de cada moldura: GAP entre passos da mesma seção, GAP_SECAO entre seções."""
    ys: list[int] = []
    y = 0
    anterior = ""
    for i, nome in enumerate(nomes):
        secao = secao_do_nome(nome)
        if i:
            y += H + (GAP if secao == anterior else GAP_SECAO)
        ys.append(y)
        anterior = secao
    return ys


def row_to_y(linha: float) -> float:
    base = int(linha)
    frac = linha - base
    y0 = ROW_YS.get(base, ROW_YS[1] + (base - 1) * ROW_PITCH)
    return y0 + frac * ROW_PITCH


def row_span_to_h(linha: float, altura: float) -> float:
    base = int(linha)
    h0 = ROW_HS.get(base, 135)
    if altura <= 1:
        return h0 * altura
    return h0 + (altura - 1) * ROW_PITCH


def rid(rng: random.Random) -> str:
    chars = string.ascii_letters + string.digits
    return "".join(rng.choice(chars) for _ in range(12))


class Builder:
    def __init__(self, seed: int = 7) -> None:
        self.rng = random.Random(seed)
        self.seq = 100

    def next_seed(self) -> int:
        self.seq += 1
        return self.seq

    def base(
        self,
        el_type: str,
        x: float,
        y: float,
        w: float,
        h: float,
        name: str,
        stroke: str,
        bg: str = "transparent",
        style: str = "solid",
        roundness: dict[str, int] | None = None,
    ) -> dict[str, Any]:
        s = self.next_seed()
        return {
            "type": el_type,
            "x": round(x, 2),
            "y": round(y, 2),
            "width": round(w, 2),
            "height": round(h, 2),
            "angle": 0,
            "strokeColor": stroke,
            "backgroundColor": bg,
            "fillStyle": "solid",
            "strokeWidth": 2,
            "strokeStyle": style,
            "roughness": 1,
            "opacity": 100,
            "groupIds": [],
            "index": None,
            "roundness": roundness,
            "seed": s,
            "version": 1,
            "versionNonce": s * 13,
            "isDeleted": False,
            "boundElements": [],
            "updated": 1796100000000,
            "link": None,
            "locked": False,
            "customData": {"name": name},
        }

    def text(
        self,
        name: str,
        content: str,
        x: float,
        y: float,
        size: float = 24,
        color: str = CORES["giz"],
        align: str = "left",
        font: int = FONT,
    ) -> dict[str, Any]:
        lines = content.split("\n") or [""]
        w = max(_estimar_largura_linha(line, size, font) for line in lines)
        h = len(lines) * size * 1.25
        tx = x - w / 2 if align == "center" else x
        el = self.base("text", tx, y, w, h, name, stroke=color)
        el.update(
            {
                "text": content,
                "originalText": content,
                "fontSize": size,
                "fontFamily": font,
                "textAlign": align,
                "verticalAlign": "top",
                "containerId": None,
                "autoResize": True,
                "lineHeight": 1.25,
            }
        )
        return el

    def imagem(
        self, name: str, file_id: str, x: float, y: float, w: float, h: float
    ) -> dict[str, Any]:
        el = self.base("image", x, y, w, h, name, stroke="transparent")
        el.update(
            {
                "fileId": file_id,
                "status": "saved",
                "scale": [1, 1],
                "crop": None,
            }
        )
        return el

    def ellipse(
        self,
        name: str,
        x: float,
        y: float,
        w: float,
        h: float,
        stroke: str,
        bg: str = "transparent",
    ) -> dict[str, Any]:
        return self.base(
            "ellipse",
            x,
            y,
            w,
            h,
            name,
            stroke=stroke,
            bg=bg,
        )

    def box(
        self,
        name: str,
        x: float,
        y: float,
        w: float,
        h: float,
        stroke: str,
        bg: str = "transparent",
        style: str = "solid",
    ) -> dict[str, Any]:
        return self.base(
            "rectangle",
            x,
            y,
            w,
            h,
            name,
            stroke=stroke,
            bg=bg,
            style=style,
            roundness={"type": 3},
        )

    def arrow(
        self,
        name: str,
        x1: float,
        y1: float,
        x2: float,
        y2: float,
        stroke: str,
        points: list[list[float]] | None = None,
    ) -> dict[str, Any]:
        dx, dy = x2 - x1, y2 - y1
        pts = points or [[0, 0], [round(dx, 2), round(dy, 2)]]
        xs = [p[0] for p in pts]
        ys = [p[1] for p in pts]
        el = self.base(
            "arrow",
            x1,
            y1,
            max(xs) - min(xs),
            max(ys) - min(ys),
            name,
            stroke=stroke,
            roundness={"type": 2},
        )
        el.update(
            {
                "points": pts,
                "lastCommittedPoint": None,
                "startBinding": None,
                "endBinding": None,
                "startArrowhead": None,
                "endArrowhead": "arrow",
                "elbowed": False,
            }
        )
        return el

    def line(
        self,
        name: str,
        x1: float,
        y1: float,
        x2: float,
        y2: float,
        stroke: str,
        opacity: int = 100,
        stroke_width: int = 3,
    ) -> dict[str, Any]:
        dx, dy = x2 - x1, y2 - y1
        el = self.base(
            "line",
            x1,
            y1,
            dx,
            dy,
            name,
            stroke=stroke,
        )
        el["opacity"] = opacity
        el["strokeWidth"] = stroke_width
        el.update(
            {
                "points": [[0, 0], [round(dx, 2), round(dy, 2)]],
                "lastCommittedPoint": None,
                "startBinding": None,
                "endBinding": None,
                "startArrowhead": None,
                "endArrowhead": None,
                "polygon": False,
            }
        )
        return el

    def poligono(
        self,
        name: str,
        x: float,
        y: float,
        pontos: list[list[float]],
        stroke: str,
        bg: str,
    ) -> dict[str, Any]:
        """Polígono fechado e preenchido (`pontos` relativos a x, y)."""
        xs = [p[0] for p in pontos]
        ys = [p[1] for p in pontos]
        el = self.base(
            "line",
            x,
            y,
            max(xs) - min(xs),
            max(ys) - min(ys),
            name,
            stroke=stroke,
            bg=bg,
        )
        el.update(
            {
                "points": pontos,
                "lastCommittedPoint": None,
                "startBinding": None,
                "endBinding": None,
                "startArrowhead": None,
                "endArrowhead": None,
                "polygon": True,
            }
        )
        return el


def edge_points(
    src: tuple[float, float, float, float],
    dst: tuple[float, float, float, float],
    gap: float = 14.0,
    vertical: bool = False,
) -> tuple[float, float, float, float]:
    sx, sy, sw, sh = src
    dx, dy, dw, dh = dst
    scx, scy = sx + sw / 2, sy + sh / 2
    dcx, dcy = dx + dw / 2, dy + dh / 2
    vx, vy = dcx - scx, dcy - scy

    if abs(vx) >= abs(vy) and not vertical:
        if vx >= 0:
            return sx + sw + gap, scy, dx - gap, dcy
        return sx - gap, scy, dx + dw + gap, dcy
    if vy >= 0:
        return scx, sy + sh + gap, dcx, dy - gap
    return scx, sy - gap, dcx, dy + dh + gap


def resolve_endpoint(
    ref: str | list[float],
    anchors: dict[str, tuple[float, float, float, float]],
) -> tuple[float, float, float, float]:
    if isinstance(ref, str):
        if ref not in anchors:
            raise ValueError(f"Seta referencia peça desconhecida '{ref}'")
        return anchors[ref]
    if isinstance(ref, list) and len(ref) == 2:
        col, linha = float(ref[0]), float(ref[1])
        return (
            col_to_x(col),
            row_to_y(linha),
            COL_WIDTH,
            row_span_to_h(linha, 1),
        )
    raise ValueError(f"Extremidade de seta inválida: {ref!r}")


def build_piece(
    b: Builder,
    peca: dict[str, Any],
    idx: int,
    anchors: dict[str, tuple[float, float, float, float]],
    anchor_names: dict[str, str] | None = None,
) -> list[dict[str, Any]]:
    tipo = peca.get("tipo")
    pid = str(peca.get("id") or f"p-{idx}")
    # post-its usam a própria paleta pastel (NOTAS) no campo `cor`
    cor = (
        CORES["giz"]
        if tipo in ("nota", "postit")
        else resolve_cor(peca.get("cor"), "giz")
    )

    if tipo == "cartao":
        col = float(peca["col"])
        linha = float(peca["linha"])
        largura = float(peca.get("largura", 1))
        altura = float(peca.get("altura", 1))
        x = col_to_x(col)
        y = row_to_y(linha)
        w = span_to_w(largura)
        h = row_span_to_h(linha, altura)
        variante = str(peca.get("variante", "padrao")).strip().lower()
        if variante not in VARIANTES_CARTAO:
            raise ValueError(
                f"variante inválida: {peca.get('variante')!r}. "
                f"Use: {', '.join(VARIANTES_CARTAO)}"
            )
        titulo = str(peca.get("titulo", ""))
        icone = peca.get("icone")
        logo = peca.get("logo")
        # `logo` (imagem de empresa/produto conhecido) reserva um quadrado à
        # esquerda do texto e dispensa o `icone` em caractere.
        tam_logo = (30.0 if variante == "pill" else 44.0) if logo else 0.0
        reserva = tam_logo + 12 if logo else 0.0
        if titulo and icone and not logo:
            titulo = f"{icone}  {titulo}"
        sub = str(peca.get("subtitulo", ""))
        tam_titulo, tam_sub = 30.0, 21.0
        if variante == "pill":
            sub = ""
            tam_titulo = float(peca.get("tamanho", 22))
            h = 62.0
            if "largura" not in peca:
                w = min(max(130.0, estimar_largura(titulo, tam_titulo) + 44 + reserva), 260.0 + reserva)
        elif variante == "compacto" or (not sub and "altura" not in peca):
            h = min(h, 105.0 if sub else 84.0)
        titulo, tam_titulo = ajustar_texto(titulo, w - 44 - reserva, tam_titulo, 17.0)
        linhas_titulo = titulo.count("\n") + 1
        if variante != "pill":
            larg_tit = estimar_largura(titulo, tam_titulo) if titulo else 0.0
            if larg_tit + 48 + reserva > w:
                w = round(larg_tit + 48 + reserva, 1)
        if sub:
            if PADRAO_ATUAL == "completo":
                sub = quebrar_linhas(sub, max(40.0, w - 44 - reserva), tam_sub)
                larg_sub = estimar_largura(sub, tam_sub)
                if variante != "pill" and larg_sub + 48 + reserva > w:
                    w = round(larg_sub + 48 + reserva, 1)
                h = max(
                    h,
                    22
                    + linhas_titulo * tam_titulo * 1.25
                    + 12
                    + (sub.count("\n") + 1) * tam_sub * 1.25
                    + 20,
                )
            else:
                sub, tam_sub = ajustar_texto(sub, w - 44 - reserva, tam_sub, 15.0)
                larg_sub = estimar_largura(sub, tam_sub)
                if variante != "pill" and larg_sub + 48 + reserva > w:
                    w = round(larg_sub + 48 + reserva, 1)
        if linhas_titulo > 1 and sub and not (variante == "compacto"):
            h = max(h, 22 + linhas_titulo * tam_titulo * 1.25 + 10 + (sub.count("\n") + 1) * tam_sub * 1.25 + 18)
        anchors[pid] = (x, y, w, h)
        COR_CARTOES[pid] = cor
        if anchor_names is not None:
            anchor_names[pid] = f"{pid}-box"
        estilo = ESTILOS.get(str(peca.get("estilo", "solida")).lower(), "solid")

        # preenchimento: hachura (padrão), solido ou vazio. Um `fundo`
        # explícito, sem `preenchimento`, mantém o cartão sólido como antes.
        preench_raw = peca.get("preenchimento")
        if preench_raw is None:
            preench = "solido" if peca.get("fundo") else "hachura"
        else:
            preench = str(preench_raw).strip().lower()
            if preench not in PREENCHIMENTOS:
                raise ValueError(
                    f"preenchimento inválido: {preench_raw!r}. "
                    f"Use: {', '.join(PREENCHIMENTOS)}"
                )
        if preench == "vazio":
            bg = "transparent"
        elif peca.get("fundo"):
            bg = resolve_cor(peca.get("fundo"), "transparent")
            if preench == "hachura":
                # borda neutra + fundo de outra cor: traços escuros dessa cor
                bg = fundo_escuro(bg)
        else:
            bg = fundo_escuro(cor)

        box_el = b.box(f"{pid}-box", x, y, w, h, stroke=cor, bg=bg, style=estilo)
        if preench == "hachura":
            box_el["fillStyle"] = "hachure"
            box_el["roughness"] = 1.8
        if "roughness" in peca:
            box_el["roughness"] = float(peca["roughness"])
        els = [box_el]
        if peca.get("borda_dupla"):
            inset = 7.0
            dupla = b.box(
                f"{pid}-box2",
                x + inset,
                y + inset,
                max(1.0, w - 2 * inset),
                max(1.0, h - 2 * inset),
                stroke=cor,
                style=estilo,
            )
            dupla["roughness"] = box_el["roughness"]
            dupla["strokeWidth"] = 1
            els.append(dupla)
        cx = x + w / 2
        if logo:
            larg_t = max((estimar_largura(ln, tam_titulo) for ln in titulo.split("\n")), default=0.0)
            larg_s = max((estimar_largura(ln, tam_sub) for ln in sub.split("\n")), default=0.0) if sub else 0.0
            bloco = min(max(larg_t, larg_s), w - 36 - reserva)
            x0 = x + (w - (reserva + bloco)) / 2
            fid = registrar_logo(str(logo))
            els.append(b.imagem(f"{pid}-logo", fid, x0, y + (h - tam_logo) / 2, tam_logo, tam_logo))
            cx = x0 + reserva + bloco / 2
        if titulo:
            if variante == "pill" or (not sub and variante != "padrao"):
                ty = y + (h - linhas_titulo * tam_titulo * 1.25) / 2
            elif not sub:
                ty = y + max(12.0, (h - linhas_titulo * tam_titulo * 1.25) / 2)
            else:
                ty = y + (14 if variante == "compacto" else 22)
            els.append(b.text(f"{pid}-t", titulo, cx, ty, tam_titulo, cor, "center"))
        if sub:
            sy = y + (14 if variante == "compacto" else 22) + linhas_titulo * tam_titulo * 1.25 + (
                6 if variante == "compacto" else 12
            )
            els.append(b.text(f"{pid}-s", sub, cx, sy, tam_sub, "#dce3ec", "center"))
        return els

    if tipo == "leque":
        hub = peca.get("de")
        if not isinstance(hub, str) or hub not in anchors:
            raise ValueError(
                f"leque '{pid}': 'de' precisa ser o id de uma peça já criada neste passo."
            )
        itens = list(peca.get("itens", []))
        if not itens or len(itens) > 8:
            raise ValueError(f"leque '{pid}': informe de 1 a 8 'itens'.")
        hx, hy, hw, hh = anchors[hub]
        gap_h = float(peca.get("espaco", 22))
        gap_v = float(peca.get("distancia", 110))
        variante_l = peca.get("variante", "pill")
        feitos: list[tuple[str, list[dict[str, Any]], tuple[float, float, float, float]]] = []
        for k, item in enumerate(itens, 1):
            d = dict(item) if isinstance(item, dict) else {"titulo": str(item)}
            cid = str(d.get("id") or f"{pid}-{k}")
            filho = {"tipo": "cartao", "variante": variante_l, "col": 1, "linha": 1}
            if peca.get("cor"):
                filho["cor"] = peca["cor"]
            for campo in ("preenchimento", "fundo"):
                if peca.get(campo):
                    filho[campo] = peca[campo]
            filho.update(d)
            filho["id"] = cid
            scratch: dict[str, tuple[float, float, float, float]] = {}
            els_f = build_piece(b, filho, idx * 10 + k, scratch, None)
            feitos.append((cid, els_f, scratch[cid]))
        # linhas de até ~1500 px, cada uma centrada sob o nó pai
        linhas_l: list[list[int]] = [[]]
        larg_linha = 0.0
        for n, (_, _, (_, _, w_f, _)) in enumerate(feitos):
            if linhas_l[-1] and larg_linha + gap_h + w_f > 1500:
                linhas_l.append([])
                larg_linha = 0.0
            linhas_l[-1].append(n)
            larg_linha += w_f + (gap_h if len(linhas_l[-1]) > 1 else 0)
        saida: list[dict[str, Any]] = []
        y_cur = hy + hh + gap_v
        centro = hx + hw / 2
        for linha_ids in linhas_l:
            total = sum(feitos[n][2][2] for n in linha_ids) + gap_h * (len(linha_ids) - 1)
            x_cur = centro - total / 2
            alt = max(feitos[n][2][3] for n in linha_ids)
            for n in linha_ids:
                cid, els_f, (x0, y0, w_f, h_f) = feitos[n]
                _deslocar(els_f, x_cur - x0, y_cur - y0)
                anchors[cid] = (x_cur, y_cur, w_f, h_f)
                if anchor_names is not None:
                    anchor_names[cid] = f"{cid}-box"
                saida.extend(els_f)
                x_cur += w_f + gap_h
            y_cur += alt + gap_v * 0.5
        for n, (cid, _, _) in enumerate(feitos, 1):
            seta = {
                "tipo": "seta",
                "id": f"{pid}-seta-{n}",
                "de": hub,
                "para": cid,
                "cor": peca.get("cor_seta") or peca.get("cor") or "verde",
                "curva": "leque"
                if peca.get("curva", "leque") in (True, "auto", "leque")
                else peca["curva"],
                "eixo": "vertical",
            }
            saida.extend(build_piece(b, seta, idx * 10 + n + 50, anchors, anchor_names))
        return saida

    if tipo == "caixa":
        col = float(peca["col"])
        linha = float(peca["linha"])
        largura = float(peca.get("largura", 1))
        altura = float(peca.get("altura", 1))
        x = col_to_x(col)
        y = row_to_y(linha)
        w = span_to_w(largura)
        h = row_span_to_h(linha, altura)
        anchors[pid] = (x, y, w, h)
        if anchor_names is not None:
            anchor_names[pid] = pid

        bg = resolve_cor(peca.get("fundo"), "transparent") if peca.get("fundo") else "transparent"
        estilo = ESTILOS.get(str(peca.get("estilo", "solida")).lower(), "solid")
        els = [b.box(pid, x, y, w, h, stroke=cor, bg=bg, style=estilo)]
        if peca.get("texto"):
            cor_texto = resolve_cor(peca.get("cor_texto"), "giz")
            els.append(b.text(f"{pid}-txt", str(peca["texto"]), x + 22, y + 20, 22, cor_texto))
        return els

    if tipo == "texto":
        col = float(peca["col"])
        linha = float(peca["linha"])
        x = col_to_x(col)
        y = row_to_y(linha)
        tam = peca.get("tamanho", "normal")
        size = float(TAMANHOS_TEXTO.get(str(tam).lower(), tam)) if isinstance(tam, str) else float(tam)
        conteudo = str(peca.get("texto", ""))
        if PADRAO_ATUAL == "completo":
            larg_max = span_to_w(float(peca.get("largura", 2)))
            conteudo = quebrar_linhas(conteudo, larg_max, size)
        els = [b.text(pid, conteudo, x, y, size=size, color=cor)]
        anchors[pid] = (x, y, els[0]["width"], els[0]["height"])
        if anchor_names is not None:
            anchor_names[pid] = pid
        if peca.get("subtitulo"):
            sub_y = y + els[0]["height"] + 10
            sub_size = max(18, size - 4)
            sub_txt = str(peca["subtitulo"])
            if PADRAO_ATUAL == "completo":
                sub_txt = quebrar_linhas(sub_txt, span_to_w(float(peca.get("largura", 2))), sub_size)
            sub_el = b.text(f"{pid}-sub", sub_txt, x, sub_y, size=sub_size, color=CORES["suave"])
            els.append(sub_el)
        return els

    if tipo == "explicacao":
        col = float(peca.get("col", 1))
        linha = float(peca.get("linha", 1))
        largura = float(peca.get("largura", 2))
        x = col_to_x(col)
        y = row_to_y(linha)
        w = span_to_w(largura)
        pad_x = 20.0
        larg_txt = max(60.0, w - pad_x - 10.0)
        cur_y = y + 10.0
        filhos_txt: list[dict[str, Any]] = []
        if peca.get("titulo"):
            tit = quebrar_linhas(str(peca["titulo"]), larg_txt, 24.0)
            t_el = b.text(f"{pid}-t", tit, x + pad_x, cur_y, 24.0, cor)
            filhos_txt.append(t_el)
            cur_y += t_el["height"] + 10.0
        if peca.get("texto"):
            corpo = quebrar_linhas(str(peca["texto"]), larg_txt, 20.0)
            c_el = b.text(f"{pid}-txt", corpo, x + pad_x, cur_y, 20.0, CORES["giz"])
            filhos_txt.append(c_el)
            cur_y += c_el["height"] + 8.0
        for idx_i, item in enumerate(peca.get("itens") or []):
            it_txt = quebrar_linhas(f"• {item}", larg_txt, 20.0)
            i_el = b.text(f"{pid}-it-{idx_i}", it_txt, x + pad_x, cur_y, 20.0, CORES["giz"])
            filhos_txt.append(i_el)
            cur_y += i_el["height"] + 6.0
        h = max(48.0, cur_y - y + 8.0)
        anchors[pid] = (x, y, w, h)
        if anchor_names is not None:
            anchor_names[pid] = f"{pid}-box"
        box_el = b.box(f"{pid}-box", x, y, w, h, stroke="transparent", bg="transparent")
        barra_el = b.box(
            f"{pid}-barra",
            x + 2,
            y + 6,
            4.0,
            max(20.0, h - 12.0),
            stroke=cor,
            bg=cor,
        )
        barra_el["roundness"] = None
        return agrupar([box_el, barra_el, *filhos_txt], pid)

    if tipo == "decisao":
        col = float(peca.get("col", 1))
        linha = float(peca.get("linha", 1))
        largura = float(peca.get("largura", 1))
        altura = float(peca.get("altura", 1.2))
        x = col_to_x(col)
        y = row_to_y(linha)
        w = span_to_w(largura)
        h = row_span_to_h(linha, altura)
        size = float(peca.get("tamanho", 20))
        texto_dec = quebrar_linhas(str(peca.get("texto", "")), max(60.0, w * 0.56), size)
        txt_h = (texto_dec.count("\n") + 1) * size * 1.25
        h = max(h, txt_h + 44.0)
        anchors[pid] = (x, y, w, h)
        if anchor_names is not None:
            anchor_names[pid] = f"{pid}-box"
        losango = b.base("diamond", x, y, w, h, f"{pid}-box", stroke=cor, bg=fundo_escuro(cor))
        losango["fillStyle"] = "hachure"
        losango["roughness"] = 1.6
        txt_el = b.text(f"{pid}-txt", texto_dec, x + w / 2, y + (h - txt_h) / 2, size, cor, "center")
        return agrupar([losango, txt_el], pid)

    if tipo == "linha_do_tempo":
        col = float(peca.get("col", 1))
        linha = float(peca.get("linha", 1))
        largura = float(peca.get("largura", 2))
        x = col_to_x(col)
        y = row_to_y(linha)
        w = span_to_w(largura)
        itens_lt = list(peca.get("itens", []))
        if not itens_lt:
            raise ValueError(f"linha_do_tempo '{pid}': informe ao menos 1 item em 'itens'.")
        x_eixo = x + 150.0
        larg_dir = max(80.0, w - 186.0)
        cur_y = y + 14.0
        filhos_lt: list[dict[str, Any]] = []
        centros_y: list[float] = []
        for idx_lt, it in enumerate(itens_lt, 1):
            it_d = it if isinstance(it, dict) else {"titulo": str(it)}
            iy = cur_y
            quando = quebrar_linhas(str(it_d.get("quando", "")), 124.0, 17.0)
            tit = quebrar_linhas(str(it_d.get("titulo", "")), larg_dir, 21.0)
            q_el = b.text(f"{pid}-q-{idx_lt}", quando, x + 8.0, iy + 2.0, 17.0, CORES["suave"])
            t_el = b.text(f"{pid}-t-{idx_lt}", tit, x_eixo + 24.0, iy, 21.0, cor)
            filhos_lt.extend([q_el, t_el])
            y_dir = iy + t_el["height"]
            if it_d.get("texto"):
                desc = quebrar_linhas(str(it_d["texto"]), larg_dir, 18.0)
                d_el = b.text(f"{pid}-d-{idx_lt}", desc, x_eixo + 24.0, y_dir + 4.0, 18.0, CORES["giz"])
                filhos_lt.append(d_el)
                y_dir += 4.0 + d_el["height"]
            y_fim_it = max(iy + q_el["height"], y_dir, iy + 26.0)
            dot = b.ellipse(f"{pid}-p-{idx_lt}", x_eixo - 7.0, iy + 6.0, 14.0, 14.0, cor, cor)
            filhos_lt.append(dot)
            centros_y.append(iy + 13.0)
            anchors[f"{pid}-{idx_lt}"] = (x, iy - 4.0, w, (y_fim_it - iy) + 8.0)
            cur_y = y_fim_it + 22.0
        h = max(80.0, cur_y - y)
        eixo_el = b.line(
            f"{pid}-eixo",
            x_eixo,
            centros_y[0],
            x_eixo,
            centros_y[-1] if len(centros_y) > 1 else centros_y[0] + 30.0,
            CORES["suave"],
            stroke_width=2,
        )
        box_el = b.box(f"{pid}-box", x, y, w, h, stroke="transparent", bg="transparent")
        anchors[pid] = (x, y, w, h)
        if anchor_names is not None:
            anchor_names[pid] = f"{pid}-box"
        return agrupar([box_el, eixo_el, *filhos_lt], pid)

    if tipo == "sequencia":
        participantes = [str(p) for p in peca.get("participantes", [])]
        if not (2 <= len(participantes) <= 5):
            raise ValueError(f"sequencia '{pid}': informe de 2 a 5 participantes.")
        mensagens = list(peca.get("mensagens", []))
        part_set = set(participantes)
        for m in mensagens:
            if m.get("de") not in part_set or m.get("para") not in part_set:
                raise ValueError(
                    f"sequencia '{pid}': participante desconhecido em mensagem ({m.get('de')} -> {m.get('para')})."
                )
        col = float(peca.get("col", 1))
        linha = float(peca.get("linha", 1))
        largura = float(peca.get("largura", max(2.5, len(participantes) * 0.9)))
        x = col_to_x(col)
        y = row_to_y(linha)
        w = span_to_w(largura)
        n_p = len(participantes)
        slot_w = (w - 24.0) / n_p
        box_w = min(180.0, max(100.0, slot_w - 16.0))
        px: dict[str, float] = {}
        filhos_seq: list[dict[str, Any]] = []
        for k, nome_p in enumerate(participantes):
            cx_p = x + 12.0 + slot_w * (k + 0.5)
            px[nome_p] = cx_p
            p_box = b.box(f"{pid}-p-{k}", cx_p - box_w / 2, y + 10.0, box_w, 46.0, stroke=cor, bg=fundo_escuro(cor))
            p_tit = quebrar_linhas(nome_p, box_w - 16.0, 18.0)
            p_t = b.text(f"{pid}-pt-{k}", p_tit, cx_p, y + 20.0, 18.0, cor, "center")
            filhos_seq.extend([p_box, p_t])
        cur_y = y + 84.0
        msgs_els: list[dict[str, Any]] = []
        for idx_m, m in enumerate(mensagens, 1):
            sx, tx = px[m["de"]], px[m["para"]]
            eh_ret = bool(m.get("retorno"))
            cor_m = CORES["suave"] if eh_ret else cor
            larg_m = max(90.0, abs(tx - sx) - 18.0) if sx != tx else 140.0
            rot_m = quebrar_linhas(f"{idx_m}. {m.get('texto', '')}", larg_m, 17.0)
            t_m = b.text(f"{pid}-mt-{idx_m}", rot_m, (sx + tx) / 2, cur_y, 17.0, cor_m, "center")
            msgs_els.append(t_m)
            ay = cur_y + t_m["height"] + 12.0
            arr = b.arrow(
                f"{pid}-m-{idx_m}",
                sx,
                ay,
                tx if sx != tx else sx + 60.0,
                ay,
                stroke=cor_m,
            )
            if eh_ret:
                arr["strokeStyle"] = "dashed"
            arr["customData"]["interna"] = True
            msgs_els.append(arr)
            cur_y = ay + 24.0
        y_fim = max(y + 130.0, cur_y + 10.0)
        linhas_vida: list[dict[str, Any]] = []
        for k, nome_p in enumerate(participantes):
            lv = b.line(f"{pid}-lv-{k}", px[nome_p], y + 56.0, px[nome_p], y_fim - 8.0, CORES["suave"], stroke_width=1)
            lv["strokeStyle"] = "dashed"
            linhas_vida.append(lv)
        h = y_fim - y
        box_el = b.box(f"{pid}-box", x, y, w, h, stroke="transparent", bg="transparent")
        anchors[pid] = (x, y, w, h)
        if anchor_names is not None:
            anchor_names[pid] = f"{pid}-box"
        return agrupar([box_el, *linhas_vida, *filhos_seq, *msgs_els], pid)

    if tipo == "arvore":
        raiz = peca.get("raiz")
        if not isinstance(raiz, dict):
            raise ValueError(f"arvore '{pid}': informe 'raiz' com 'titulo' e 'filhos'.")
        col = float(peca.get("col", 1))
        linha = float(peca.get("linha", 1))
        largura = float(peca.get("largura", 2.5))
        x = col_to_x(col)
        y = row_to_y(linha)
        w = span_to_w(largura)
        nos: list[tuple[int, str, int | None]] = []

        def _coletar(no: dict[str, Any], nivel: int, pai_idx: int | None) -> None:
            if nivel > 3:
                raise ValueError(f"arvore '{pid}': máximo de 4 níveis (profundidade excedida).")
            meu_idx = len(nos)
            nos.append((nivel, str(no.get("titulo", no.get("texto", ""))), pai_idx))
            for f in no.get("filhos") or []:
                _coletar(f if isinstance(f, dict) else {"titulo": str(f)}, nivel + 1, meu_idx)

        _coletar(raiz, 0, None)
        cur_y = y + 12.0
        caixas_pos: list[tuple[float, float, float, float]] = []
        filhos_arv: list[dict[str, Any]] = []
        for idx_n, (nivel, tit_n, pai_idx) in enumerate(nos):
            nx = x + 16.0 + nivel * 40.0
            nw = max(120.0, w - 28.0 - nivel * 40.0)
            txt_n = quebrar_linhas(tit_n, nw - 24.0, 19.0)
            nh = max(40.0, (txt_n.count("\n") + 1) * 19.0 * 1.25 + 14.0)
            n_cor = cor if nivel == 0 else CORES["giz"]
            nb = b.box(f"{pid}-n-{idx_n}", nx, cur_y, nw, nh, stroke=n_cor, bg=fundo_escuro(n_cor))
            nt = b.text(f"{pid}-nt-{idx_n}", txt_n, nx + 12.0, cur_y + 7.0, 19.0, n_cor)
            filhos_arv.extend([nb, nt])
            if pai_idx is not None:
                px1, py1, _, ph1 = caixas_pos[pai_idx]
                sx = px1 + 16.0
                sy = py1 + ph1
                ty = cur_y + nh / 2
                lv = b.line(f"{pid}-lv-{idx_n}", sx, sy, sx, ty, CORES["suave"], stroke_width=2)
                lh = b.line(f"{pid}-lh-{idx_n}", sx, ty, nx, ty, CORES["suave"], stroke_width=2)
                lv["customData"]["interna"] = True
                lh["customData"]["interna"] = True
                filhos_arv.extend([lv, lh])
            caixas_pos.append((nx, cur_y, nw, nh))
            cur_y += nh + 12.0
        h = max(60.0, cur_y - y)
        box_el = b.box(f"{pid}-box", x, y, w, h, stroke="transparent", bg="transparent")
        anchors[pid] = (x, y, w, h)
        if anchor_names is not None:
            anchor_names[pid] = f"{pid}-box"
        return agrupar([box_el, *filhos_arv], pid)

    if tipo == "seletor":
        col = float(peca.get("col", 1))
        linha = float(peca.get("linha", 1))
        largura = float(peca.get("largura", 1))
        itens = list(peca.get("itens", []))
        row_h = 38.0
        titulo_sel = peca.get("titulo")
        pad_top = 46.0 if titulo_sel else 18.0
        altura_auto = max(1.0, (pad_top + len(itens) * row_h + 14.0) / 170.0)
        altura = float(peca.get("altura", altura_auto))
        x = col_to_x(col)
        y = row_to_y(linha)
        w = span_to_w(largura)
        h = max(row_span_to_h(linha, altura), pad_top + len(itens) * row_h + 14.0)
        anchors[pid] = (x, y, w, h)
        if anchor_names is not None:
            anchor_names[pid] = f"{pid}-box"

        cor_ativa = resolve_cor(peca.get("cor"), "verde")
        ativo = peca.get("ativo")
        box_el = b.box(f"{pid}-box", x, y, w, h, stroke=CORES["suave"], bg="#181b20")
        box_el["opacity"] = 85
        els: list[dict[str, Any]] = [box_el]
        if titulo_sel:
            els.append(
                b.text(f"{pid}-t", str(titulo_sel).upper(), x + 18, y + 14, 15, CORES["suave"])
            )
        for i, item in enumerate(itens):
            texto_item = str(item.get("texto", "") if isinstance(item, dict) else item)
            is_active = (
                bool(item.get("ativo"))
                if isinstance(item, dict) and "ativo" in item
                else (ativo == i + 1 if isinstance(ativo, int) else ativo == texto_item)
            )
            iy = y + pad_top + i * row_h
            dot = b.box(
                f"{pid}-dot-{i}",
                x + 18,
                iy + 9,
                10,
                10,
                stroke=cor_ativa if is_active else CORES["suave"],
                bg=cor_ativa if is_active else "transparent",
            )
            dot["opacity"] = 100 if is_active else 35
            txt = b.text(
                f"{pid}-item-{i}",
                texto_item,
                x + 38,
                iy + 2,
                size=19,
                color=cor_ativa if is_active else CORES["suave"],
            )
            txt["opacity"] = 100 if is_active else 40
            if isinstance(item, dict) and item.get("irParaKey") is not None:
                hit = b.box(
                    f"{pid}-hit-{i}",
                    x + 10,
                    iy,
                    max(20.0, w - 20),
                    row_h,
                    stroke="transparent",
                    bg="transparent",
                )
                hit["_ir_para_key"] = list(item["irParaKey"])
                txt["_ir_para_key"] = list(item["irParaKey"])
                els.append(hit)
            els.extend([dot, txt])
        return els

    if tipo == "seta":
        if not peca.get("cor") and isinstance(peca.get("de"), str):
            cor = COR_CARTOES.get(peca["de"], cor)
        src = resolve_endpoint(peca["de"], anchors)
        dst = resolve_endpoint(peca["para"], anchors)
        x1, y1, x2, y2 = edge_points(src, dst, vertical=peca.get("eixo") == "vertical")
        pontos = curva_pontos(
            x2 - x1, y2 - y1, peca.get("curva"), vertical=peca.get("eixo") == "vertical"
        )
        curva_cfg = peca.get("curva")
        if curva_cfg is True or curva_cfg == "auto":
            # contorna peças que estão no meio do caminho (grupos e as
            # próprias pontas ficam de fora)
            de_k, para_k = peca.get("de"), peca.get("para")
            obst = []
            for k, ret in anchors.items():
                if k in (de_k, para_k) or k.startswith("__"):
                    continue
                if any(
                    ret[0] <= px <= ret[0] + ret[2] and ret[1] <= py <= ret[1] + ret[3]
                    for px, py in ((x1, y1), (x2, y2))
                ):
                    continue  # contém uma das pontas (ex.: grupo envolvente)
                obst.append(ret)
            desvio = rota_desvio(x1, y1, x2, y2, obst)
            if desvio:
                pontos = desvio
        arrow_el = b.arrow(pid, x1, y1, x2, y2, stroke=cor, points=pontos)
        if anchor_names is not None:
            de_ref = peca.get("de")
            para_ref = peca.get("para")
            if isinstance(de_ref, str) and de_ref in anchor_names:
                arrow_el["_start_target"] = anchor_names[de_ref]
            if isinstance(para_ref, str) and para_ref in anchor_names:
                arrow_el["_end_target"] = anchor_names[para_ref]
        els = [arrow_el]
        rotulo = peca.get("rotulo")
        if rotulo:
            mx, my = ponto_medio_curva(pontos)
            texto_rot = str(rotulo)
            if abs(x2 - x1) >= abs(y2 - y1):
                # o rótulo não pode invadir os cartões vizinhos: cabe no vão
                vao = abs(x2 - x1)
                tam_rot = 20.0
                if estimar_largura(texto_rot, tam_rot) > vao - 16:
                    texto_rot, tam_rot = ajustar_texto(texto_rot, vao - 16, 20.0, 15.0)
                    if estimar_largura(texto_rot, tam_rot) > vao - 16:
                        # ainda não coube: quebra palavra a palavra
                        linhas_w: list[str] = []
                        for palavra in texto_rot.replace("\n", " ").split():
                            if linhas_w and estimar_largura(linhas_w[-1] + " " + palavra, tam_rot) <= vao - 16:
                                linhas_w[-1] += " " + palavra
                            else:
                                linhas_w.append(palavra)
                        texto_rot = "\n".join(linhas_w)
                linhas_rot = texto_rot.count("\n") + 1
                rot = b.text(
                    f"{pid}-rot",
                    texto_rot,
                    x1 + mx,
                    y1 + my - 14 - linhas_rot * tam_rot * 1.25,
                    tam_rot,
                    cor,
                    "center",
                )
            else:
                rot = b.text(f"{pid}-rot", texto_rot, x1 + mx + 14, y1 + my - 12, 20, cor)
            els.append(rot)
        return els

    if tipo == "codigo":
        x, y, w, h = grade_rect(peca)
        corpo = str(peca.get("codigo", peca.get("texto", "")))
        linhas = corpo.split("\n")
        size = float(peca.get("tamanho", 18))
        h = max(h, 46 + len(linhas) * size * 1.3 + 24)
        w = max(w, max(len(ln) for ln in linhas) * size * 0.6 + 48)
        anchors[pid] = (x, y, w, h)
        if anchor_names is not None:
            anchor_names[pid] = f"{pid}-box"
        els = [b.box(f"{pid}-box", x, y, w, h, stroke="#30363d", bg="#0d1117")]
        for i, bolinha in enumerate(("#ff5f56", "#ffbd2e", "#27c93f")):
            dot = b.ellipse(f"{pid}-dot-{i}", x + 18 + i * 22, y + 13, 12, 12, bolinha, bolinha)
            dot["strokeWidth"] = 1
            els.append(dot)
        if peca.get("titulo"):
            els.append(
                b.text(
                    f"{pid}-t",
                    str(peca["titulo"]),
                    x + w / 2,
                    y + 11,
                    16,
                    CORES["suave"],
                    "center",
                    font=FONT_CODIGO,
                )
            )
        cor_codigo = resolve_cor(peca["cor"], "giz") if peca.get("cor") else "#c9d1d9"
        els.append(
            b.text(f"{pid}-txt", corpo, x + 24, y + 46, size, cor_codigo, font=FONT_CODIGO)
        )
        return agrupar(els, pid)

    if tipo in ("nota", "postit"):
        x, y, w, h = grade_rect(peca)
        texto_nota = str(peca.get("texto", ""))
        size = float(peca.get("tamanho", 22))
        rotulo = peca.get("rotulo")
        topo = 52.0 if rotulo else 22.0
        if PADRAO_ATUAL == "completo":
            texto_nota = quebrar_linhas(texto_nota, max(40.0, w - 36), size)
            linhas = texto_nota.split("\n")
            h = max(h, topo + len(linhas) * size * 1.3 + 30)
        else:
            linhas = texto_nota.split("\n")
            h = max(h, topo + len(linhas) * size * 1.3 + 30)
            w = max(w, max(len(ln) for ln in linhas) * size * 0.55 + 36)
        anchors[pid] = (x, y, w, h)
        if anchor_names is not None:
            anchor_names[pid] = f"{pid}-box"
        fundo_nota = resolve_nota(peca.get("cor"), "amarelo")
        aviso = bool(peca.get("aviso"))
        caixa = b.base(
            "rectangle",
            x,
            y,
            w,
            h,
            f"{pid}-box",
            stroke="#e03131" if aviso else fundo_nota,
            bg=fundo_nota,
            style="dashed" if aviso else "solid",
        )
        caixa["roughness"] = 0.4
        els = [caixa]
        if rotulo:
            tam_rot_nota = 16 if PADRAO_ATUAL == "completo" else 15
            els.append(
                b.text(f"{pid}-t", str(rotulo).upper(), x + 16, y + 18, tam_rot_nota, "#5c5f66")
            )
        els.append(
            b.text(f"{pid}-txt", texto_nota, x + 16, y + topo, size, COR_TEXTO_NOTA)
        )
        dobra = 28.0
        els.append(
            b.poligono(
                f"{pid}-dobra",
                x + w - dobra,
                y + h,
                [[0, 0], [dobra, -dobra], [0, -dobra], [0, 0]],
                "transparent",
                "#00000033",
            )
        )
        if "angulo" in peca:
            angulo = float(peca["angulo"])
        else:
            angulo = -0.025 if len(pid) % 2 else 0.025
        girar_pecas(els, x + w / 2, y + h / 2, angulo)
        return agrupar(els, pid)

    if tipo == "tabela":
        x, y, w, h = grade_rect(peca)
        colunas = [
            c if isinstance(c, dict) else {"titulo": str(c)}
            for c in peca.get("colunas", [])
        ]
        linhas_tab = list(peca.get("linhas", []))
        ncol = len(colunas) or max((len(r) for r in linhas_tab), default=1)
        pad = 26.0
        col_gap = 28.0
        topo_titulo = 62.0 if peca.get("titulo") else 18.0
        larguras_cfg = peca.get("larguras")
        larg_util = w - 2 * pad
        if larguras_cfg and len(larguras_cfg) == ncol:
            pesos = [max(0.1, float(p)) for p in larguras_cfg]
            soma = sum(pesos)
            col_ws = [larg_util * p / soma for p in pesos]
        else:
            col_ws = [larg_util / ncol] * ncol

        # Em completo, garante largura mínima por coluna para nenhuma palavra estourar
        if PADRAO_ATUAL == "completo" and ncol > 0:
            min_ws = [110.0] * ncol
            for c, col in enumerate(colunas):
                for pal in str(col.get("titulo", "")).split():
                    min_ws[c] = max(min_ws[c], estimar_largura(pal, 21) + col_gap)
            for linha_tab in linhas_tab:
                for c, celula in enumerate(linha_tab):
                    if c >= ncol:
                        continue
                    cel = celula if isinstance(celula, dict) else {"texto": str(celula)}
                    for pal in str(cel.get("texto", "")).split():
                        min_ws[c] = max(min_ws[c], estimar_largura(pal, 19) + col_gap)
            col_ws = [max(cw, mw) for cw, mw in zip(col_ws, min_ws)]
            w = max(w, round(2 * pad + sum(col_ws), 1))

        col_xs: list[float] = []
        acc_x = x + pad
        for cw in col_ws:
            col_xs.append(acc_x)
            acc_x += cw

        if PADRAO_ATUAL == "completo":
            cabs_quebrados = [
                quebrar_linhas(str(col.get("titulo", "")), max(40.0, col_ws[c] - col_gap), 21)
                for c, col in enumerate(colunas)
            ]
            max_lin_cab = max((t.count("\n") + 1 for t in cabs_quebrados), default=1)
            alt_cab = max(46.0, max_lin_cab * 21 * 1.25 + 18) if colunas else 0.0
            celulas_quebradas: list[list[str]] = []
            alturas_linhas: list[float] = []
            for linha_tab in linhas_tab:
                row_txt: list[str] = []
                max_lin_r = 1
                for c, celula in enumerate(linha_tab):
                    cel = celula if isinstance(celula, dict) else {"texto": str(celula)}
                    cw_c = col_ws[c] if c < len(col_ws) else col_ws[-1]
                    t_cel = quebrar_linhas(str(cel.get("texto", "")), max(40.0, cw_c - col_gap), 19)
                    row_txt.append(t_cel)
                    max_lin_r = max(max_lin_r, t_cel.count("\n") + 1)
                celulas_quebradas.append(row_txt)
                alturas_linhas.append(max(44.0, max_lin_r * 19 * 1.25 + 18))
            h = max(h, topo_titulo + alt_cab + sum(alturas_linhas) + 20)
        else:
            cabs_quebrados = [str(col.get("titulo", "")) for col in colunas]
            alt_cab = 44.0 if colunas else 0.0
            alturas_linhas = [42.0] * len(linhas_tab)
            celulas_quebradas = [
                [
                    str((celula if isinstance(celula, dict) else {"texto": str(celula)}).get("texto", ""))
                    for celula in linha_tab
                ]
                for linha_tab in linhas_tab
            ]
            h = max(h, topo_titulo + alt_cab + len(linhas_tab) * 42.0 + 20)

        anchors[pid] = (x, y, w, h)
        if anchor_names is not None:
            anchor_names[pid] = f"{pid}-box"
        cor_tab = resolve_cor(peca.get("cor"), "ambar")
        painel = b.box(f"{pid}-box", x, y, w, h, stroke="#364152", bg="#0f141c")
        els = [painel]
        if peca.get("titulo"):
            faixa_tit = b.box(
                f"{pid}-tit-bg",
                x + 2,
                y + 2,
                w - 4,
                topo_titulo - 4,
                stroke="transparent",
                bg="#161f2c",
            )
            faixa_tit["roughness"] = 0
            faixa_tit["roundness"] = None
            els.append(faixa_tit)
            els.append(
                b.text(
                    f"{pid}-t",
                    str(peca["titulo"]),
                    x + pad,
                    y + 15,
                    28,
                    cor_tab,
                )
            )
        y_corpo = y + topo_titulo + alt_cab
        if colunas:
            faixa_cab = b.box(
                f"{pid}-cab-bg",
                x + 2,
                y + topo_titulo,
                w - 4,
                alt_cab,
                stroke="transparent",
                bg="#1c2736",
            )
            faixa_cab["roughness"] = 0
            faixa_cab["roundness"] = None
            els.append(faixa_cab)
        for c, col in enumerate(colunas):
            cor_cab = resolve_cor(col.get("cor"), cor_tab) if col.get("cor") else cor_tab
            els.append(
                b.text(
                    f"{pid}-h-{c}",
                    cabs_quebrados[c],
                    col_xs[c],
                    y + topo_titulo + 10,
                    21,
                    cor_cab,
                )
            )
        if colunas:
            els.append(
                b.line(
                    f"{pid}-l-cab",
                    x + 12,
                    y_corpo,
                    x + w - 12,
                    y_corpo,
                    cor_tab,
                    stroke_width=1.5,
                )
            )
        # linhas verticais sutis separando as colunas
        for c in range(1, ncol):
            vx = col_xs[c] - col_gap / 2
            els.append(
                b.line(
                    f"{pid}-v-{c}",
                    vx,
                    y + topo_titulo + 4,
                    vx,
                    y + h - 12,
                    "#232c3a",
                    stroke_width=1,
                )
            )
        ry = y_corpo
        for r, linha_tab in enumerate(linhas_tab):
            if r:
                els.append(
                    b.line(
                        f"{pid}-l-{r}",
                        x + 16,
                        ry,
                        x + w - 16,
                        ry,
                        "#1f2733",
                        stroke_width=1,
                    )
                )
            for c, celula in enumerate(linha_tab):
                cel = celula if isinstance(celula, dict) else {"texto": str(celula)}
                cor_col = colunas[c].get("cor") if c < len(colunas) else None
                cx_c = col_xs[c] if c < len(col_xs) else col_xs[-1]
                els.append(
                    b.text(
                        f"{pid}-c-{r}-{c}",
                        celulas_quebradas[r][c],
                        cx_c,
                        ry + 9,
                        19,
                        resolve_cor(cel.get("cor") or cor_col, "giz"),
                    )
                )
            ry += alturas_linhas[r]
        return agrupar(els, pid)

    if tipo == "grupo":
        envolve = peca.get("envolve")
        if envolve:
            caixas = []
            for ref in envolve:
                if ref not in anchors:
                    raise ValueError(
                        f"grupo '{pid}' envolve peça desconhecida '{ref}' "
                        "(declare o grupo depois das peças que ele envolve)"
                    )
                caixas.append(anchors[ref])
            margem = float(peca.get("margem", 32))
            extra_topo = 38.0 if peca.get("titulo") else 0.0
            minx = min(c[0] for c in caixas) - margem
            miny = min(c[1] for c in caixas) - margem - extra_topo
            maxx = max(c[0] + c[2] for c in caixas) + margem
            maxy = max(c[1] + c[3] for c in caixas) + margem
            x, y, w, h = minx, miny, maxx - minx, maxy - miny
        else:
            x, y, w, h = grade_rect(peca)
        anchors[pid] = (x, y, w, h)
        if anchor_names is not None:
            anchor_names[pid] = f"{pid}-box"
        estilo = ESTILOS.get(str(peca.get("estilo", "tracejada")).lower(), "dashed")
        caixa = b.box(f"{pid}-box", x, y, w, h, stroke=cor if peca.get("cor") else CORES["verde"], style=estilo)
        if str(peca.get("preenchimento", "vazio")).lower() == "hachura":
            caixa["backgroundColor"] = fundo_escuro(caixa["strokeColor"])
            caixa["fillStyle"] = "hachure"
            caixa["roughness"] = 1.8
        els = [caixa]
        if peca.get("titulo"):
            els.append(
                b.text(
                    f"{pid}-t",
                    str(peca["titulo"]),
                    x + 20,
                    y + 12,
                    26,
                    caixa["strokeColor"],
                )
            )
        return els

    if tipo == "tese":
        x, y, w, h = grade_rect(peca)
        cor_tese = resolve_cor(peca.get("cor"), "vermelho")
        texto_tese = str(peca.get("texto", peca.get("titulo", ""))).upper()
        tam = float(peca.get("tamanho", 30))
        larg_t = estimar_largura(texto_tese, tam)
        if larg_t + 96 > w:
            w = round(larg_t + 96, 1)
        sub_raw = peca.get("subtitulo")
        sub = quebrar_linhas(str(sub_raw), max(120.0, w - 96), 20) if sub_raw else ""
        if sub:
            larg_s = estimar_largura(sub, 20)
            if larg_s + 96 > w:
                w = round(larg_s + 96, 1)
        altura_t = (texto_tese.count("\n") + 1) * tam * 1.25
        altura_s = ((sub.count("\n") + 1) * 20 * 1.25 + 12) if sub else 0.0
        total = altura_t + altura_s
        h = max(h, round(total + 64, 1))
        anchors[pid] = (x, y, w, h)
        if anchor_names is not None:
            anchor_names[pid] = f"{pid}-box"
        elipse = b.ellipse(f"{pid}-box", x, y, w, h, stroke=cor_tese)
        elipse["roughness"] = 2
        elipse["strokeWidth"] = 3
        els = [elipse]
        ty = y + (h - total) / 2
        els.append(b.text(f"{pid}-t", texto_tese, x + w / 2, ty, tam, cor_tese, "center"))
        if sub:
            els.append(
                b.text(
                    f"{pid}-s",
                    sub,
                    x + w / 2,
                    ty + altura_t + 12,
                    20,
                    "#dce3ec",
                    "center",
                )
            )
        return agrupar(els, pid)

    if tipo == "conclusao":
        x, y, w, h = grade_rect(peca)
        cor_conc = resolve_cor(peca.get("cor"), "verde")
        titulo_c = str(peca.get("titulo") or "Conclusão")
        rotulo = str(peca.get("rotulo") or "").upper()
        texto_c = str(peca.get("texto") or "")
        sub_raw = peca.get("subtitulo")
        pad_l = 40.0
        pad_r = 30.0
        tam_rot = 15.0
        tam_tit = 30.0
        tam_txt = float(peca.get("tamanho", 24))
        tam_sub = 20.0
        larg_disp = max(260.0, w - pad_l - pad_r)
        texto_q = quebrar_linhas(texto_c, larg_disp, tam_txt) if texto_c else ""
        sub_q = quebrar_linhas(str(sub_raw), larg_disp, tam_sub) if sub_raw else ""
        larg_real = max(
            estimar_largura(titulo_c, tam_tit) if titulo_c else 0.0,
            estimar_largura(rotulo, tam_rot) if rotulo else 0.0,
            estimar_largura(texto_q, tam_txt) if texto_q else 0.0,
            estimar_largura(sub_q, tam_sub) if sub_q else 0.0,
        )
        if larg_real + pad_l + pad_r > w:
            w = round(larg_real + pad_l + pad_r, 1)
        alt_rot = tam_rot * 1.25 + 6 if rotulo else 0.0
        alt_tit = tam_tit * 1.25 + 12 if titulo_c else 0.0
        alt_txt = ((texto_q.count("\n") + 1) * tam_txt * 1.25 + (10 if sub_q else 0)) if texto_q else 0.0
        alt_sub = (sub_q.count("\n") + 1) * tam_sub * 1.25 if sub_q else 0.0
        h = max(h, round(26 + alt_rot + alt_tit + alt_txt + alt_sub + 26, 1))
        anchors[pid] = (x, y, w, h)
        if anchor_names is not None:
            anchor_names[pid] = f"{pid}-box"
        painel = b.box(f"{pid}-box", x, y, w, h, stroke="#2d3b4d", bg="#121a24")
        painel["roughness"] = 1
        # barra de acento refinada, embutida dentro do arredondamento do card
        faixa = b.box(f"{pid}-faixa", x + 14, y + 18, 6, max(24.0, h - 36), stroke=cor_conc, bg=cor_conc)
        faixa["roughness"] = 0
        els = [painel, faixa]
        cy = y + 24.0
        if rotulo:
            els.append(b.text(f"{pid}-tag", rotulo, x + pad_l, cy, tam_rot, CORES["suave"]))
            cy += tam_rot * 1.25 + 6
        if titulo_c:
            els.append(b.text(f"{pid}-tit", titulo_c, x + pad_l, cy, tam_tit, cor_conc))
            cy += tam_tit * 1.25 + 12
        if texto_q:
            els.append(b.text(f"{pid}-t", texto_q, x + pad_l, cy, tam_txt, CORES["giz"]))
            cy += (texto_q.count("\n") + 1) * tam_txt * 1.25 + 10
        if sub_q:
            els.append(b.text(f"{pid}-s", sub_q, x + pad_l, cy, tam_sub, "#dce3ec"))
        return agrupar(els, pid)

    if tipo in ("mockup", "navegador"):
        x, y, w, h = grade_rect(peca)
        anchors[pid] = (x, y, w, h)
        if anchor_names is not None:
            anchor_names[pid] = f"{pid}-box"
        barra = 42.0
        els = [b.box(f"{pid}-box", x, y, w, h, stroke="#3b4252", bg="#0f141a")]
        for i, bolinha in enumerate(("#ff5f56", "#ffbd2e", "#27c93f")):
            dot = b.ellipse(f"{pid}-dot-{i}", x + 16 + i * 20, y + 15, 11, 11, bolinha, bolinha)
            dot["strokeWidth"] = 1
            els.append(dot)
        url_x = x + 86
        url = b.box(
            f"{pid}-url",
            url_x,
            y + 9,
            max(40.0, w - 86 - 16),
            24,
            stroke="#30363d",
            bg="#1c2128",
        )
        els.append(url)
        if peca.get("url"):
            els.append(
                b.text(f"{pid}-urltxt", str(peca["url"]), url_x + 12, y + 12, 15, CORES["suave"])
            )
        els.append(
            b.line(f"{pid}-bar", x, y + barra, x + w, y + barra, "#30363d", stroke_width=1)
        )
        corpo_y, corpo_h = y + barra, h - barra
        if peca.get("imagem"):
            ph = b.box(
                f"{pid}-img",
                x + 18,
                corpo_y + 16,
                w - 36,
                max(20.0, corpo_h - 32),
                stroke="#3b4252",
                style="dashed",
            )
            els.append(ph)
            els.append(
                b.text(
                    f"{pid}-imgtxt",
                    f"imagem: {peca['imagem']}",
                    x + w / 2,
                    corpo_y + corpo_h / 2 - 12,
                    18,
                    CORES["suave"],
                    "center",
                )
            )
        elif peca.get("texto"):
            texto_mock = str(peca["texto"])
            tam = float(peca.get("tamanho", 22))
            altura_txt = (texto_mock.count("\n") + 1) * tam * 1.25
            els.append(
                b.text(
                    f"{pid}-txt",
                    texto_mock,
                    x + w / 2,
                    corpo_y + (corpo_h - altura_txt) / 2,
                    tam,
                    resolve_cor(peca.get("cor"), "giz"),
                    "center",
                )
            )
        if peca.get("legenda"):
            els.append(
                b.text(
                    f"{pid}-s",
                    str(peca["legenda"]),
                    x + w / 2,
                    y + h + 12,
                    20,
                    CORES["suave"],
                    "center",
                )
            )
        return agrupar(els, pid)

    raise ValueError(f"Tipo de peça desconhecido: {tipo!r}")


def attach_piece_anim(
    els: list[dict[str, Any]],
    peca: dict[str, Any],
) -> list[dict[str, Any]]:
    anim: dict[str, Any] = {}
    if isinstance(peca.get("animacao"), dict):
        anim.update(peca["animacao"])
    for key in ("ordem", "entrada", "atraso", "duracao", "pulso"):
        if key in peca:
            anim[key] = peca[key]
    if anim:
        # o pulso (halo) vai só na forma principal da peça, não nos textos
        # internos nem nos detalhes (bolinhas, dobra...)
        principal = next(
            (e for e in els if (e.get("customData") or {}).get("name", "").endswith("-box")),
            els[0] if els else None,
        )
        for el in els:
            anim_el = dict(anim)
            if "pulso" in anim_el and el is not principal:
                del anim_el["pulso"]
            if anim_el:
                el.setdefault("customData", {})["anim"] = anim_el

    fluxo = peca.get("fluxo")
    if fluxo:
        if isinstance(fluxo, dict):
            fluxo_cfg = dict(fluxo)
            if "cor" in fluxo_cfg:
                fluxo_cfg["cor"] = resolve_cor(fluxo_cfg["cor"], "verde")
            fluxo_val: Any = fluxo_cfg
        else:
            fluxo_val = True
        for el in els:
            el.setdefault("customData", {})["fluxo"] = fluxo_val
    return els


def build_section_header(
    b: Builder,
    secao_nome: str,
    icone: str,
    y: float,
) -> list[dict[str, Any]]:
    icon_size = 52
    icon_el = b.box(
        "sec-icone",
        MARGIN_X,
        y,
        icon_size,
        icon_size,
        stroke=CORES["verde"],
        bg=CORES["verde"],
    )
    num_el = b.text(
        "sec-num",
        icone,
        MARGIN_X + icon_size / 2,
        y + 8.5,
        size=28,
        color="#121417",
        align="center",
    )
    title_x = MARGIN_X + icon_size + 22
    title_y = y - 11.5
    title_el = b.text(
        "sec-titulo",
        secao_nome.upper(),
        title_x,
        title_y,
        size=60,
        color=CORES["giz"],
    )

    # Sublinhado de giz: um traço contínuo e arredondado (sem emendas quadradas)
    # e, por cima, um traço mais fino e claro que dá o efeito de desvanecer.
    underline_w = title_el["width"] * 1.4
    underline_y = title_y + title_el["height"] + 6
    traco = b.line(
        "sec-linha",
        title_x,
        underline_y,
        title_x + underline_w,
        underline_y,
        stroke=CORES["verde"],
        stroke_width=5,
    )
    brilho = b.line(
        "sec-linha-brilho",
        title_x,
        underline_y,
        title_x + underline_w * 0.6,
        underline_y,
        stroke=CORES["verde"],
        opacity=45,
        stroke_width=2,
    )
    return [icon_el, num_el, title_el, traco, brilho]


def build_cover_slide(
    b: Builder,
    titulo: str,
    subtitulo: str | None,
    secoes: list[dict[str, Any]],
    capa_cfg: Any,
) -> list[dict[str, Any]]:
    cfg = capa_cfg if isinstance(capa_cfg, dict) else {}
    cover_title = str(cfg.get("titulo") or titulo)
    cover_sub = cfg.get("subtitulo", subtitulo)

    tit_el = b.text(
        "capa-titulo",
        cover_title,
        W / 2,
        220,
        size=56,
        color=CORES["giz"],
        align="center",
    )
    els: list[dict[str, Any]] = [tit_el]
    y_fim_topo = tit_el["y"] + tit_el["height"]
    if cover_sub:
        sub_el = b.text(
            "capa-subtitulo",
            str(cover_sub),
            W / 2,
            y_fim_topo + 24,
            size=24,
            color="#b8c4d4",
            align="center",
        )
        els.append(sub_el)
        y_fim_topo = sub_el["y"] + sub_el["height"]

    sec_items = [
        (str(s["icone"]), str(s["secao"]))
        for s in secoes
        if s.get("secao") and s.get("passos")
    ]
    if sec_items:
        # trilha limpa sem caixas: badge numerado colorido (cor única por tópico)
        # + título em giz claro + sublinhado fino colorido em 1 ou 2 colunas alinhadas
        paleta_capa = (
            "#4dabf7",  # azul
            "#69db7c",  # verde
            "#ffd43b",  # amarelo
            "#ffa94d",  # âmbar
            "#da77f2",  # lilás
            "#3bc9db",  # ciano
            "#ff8787",  # coral
            "#a9e34b",  # lima
        )
        tam = 25.0
        badge_sz = 38.0
        badge_gap = 16.0
        row_h = 68.0
        col_gap = 64.0
        n_cols = 2 if len(sec_items) >= 4 else 1
        n_rows = math.ceil(len(sec_items) / n_cols)
        larg_itens = [
            badge_sz + badge_gap + estimar_largura(titulo_s, tam)
            for _, titulo_s in sec_items
        ]
        col_w = min(660.0, max(larg_itens))
        total_w = n_cols * col_w + (n_cols - 1) * col_gap
        x_base = (W - total_w) / 2
        y_base = max(440.0, y_fim_topo + 56.0)
        for idx_s, (ico_s, tit_s) in enumerate(sec_items):
            cor_s = paleta_capa[idx_s % len(paleta_capa)]
            col_i = idx_s % n_cols
            row_i = idx_s // n_cols
            ix = x_base + col_i * (col_w + col_gap)
            iy = y_base + row_i * row_h
            badge = b.box(
                f"capa-secao-{idx_s + 1}-badge",
                ix,
                iy,
                badge_sz,
                badge_sz,
                stroke=cor_s,
                bg=cor_s,
            )
            badge["roughness"] = 1
            els.append(badge)
            els.append(
                b.text(
                    f"capa-secao-{idx_s + 1}-num",
                    ico_s,
                    ix + badge_sz / 2,
                    iy + (badge_sz - 22 * 1.25) / 2,
                    size=22,
                    color="#0d1117",
                    align="center",
                )
            )
            tx_x = ix + badge_sz + badge_gap
            tx_el = b.text(
                f"capa-secao-{idx_s + 1}",
                tit_s,
                tx_x,
                iy + (badge_sz - tam * 1.25) / 2,
                size=tam,
                color=CORES["giz"],
                align="left",
            )
            els.append(tx_el)
            linha_w = min(col_w - badge_sz - badge_gap, tx_el["width"])
            sublinha = b.line(
                f"capa-secao-{idx_s + 1}-linha",
                tx_x,
                iy + badge_sz + 5,
                tx_x + linha_w,
                iy + badge_sz + 5,
                cor_s,
                stroke_width=2,
            )
            sublinha["opacity"] = 70
            els.append(sublinha)
        if n_rows * row_h + y_base > 730:
            pass

    if cfg.get("rodape"):
        els.append(
            b.text(
                "capa-dica",
                str(cfg["rodape"]),
                W / 2,
                760,
                size=18,
                color=CORES["suave"],
                align="center",
            )
        )
    return els


def build_closing_slide(
    b: Builder,
    titulo: str,
    enc_cfg: Any,
) -> list[dict[str, Any]]:
    cfg = enc_cfg if isinstance(enc_cfg, dict) else {}
    closing_title = str(cfg.get("titulo") or "Obrigado!")
    closing_msg = str(cfg.get("mensagem") or "Fim da apresentação")
    hint = str(cfg.get("rodape") or "Home para reiniciar")

    tit_el = b.text(
        "fim-titulo",
        closing_title,
        W / 2,
        260,
        size=64,
        color=CORES["verde"],
        align="center",
    )
    aula_el = b.text(
        "fim-aula",
        titulo,
        W / 2,
        tit_el["y"] + tit_el["height"] + 28,
        size=28,
        color=CORES["giz"],
        align="center",
    )
    msg_el = b.text(
        "fim-msg",
        closing_msg,
        W / 2,
        aula_el["y"] + aula_el["height"] + 22,
        size=22,
        color="#b8c4d4",
        align="center",
    )
    dica_el = b.text(
        "fim-dica",
        hint,
        W / 2,
        max(720.0, msg_el["y"] + msg_el["height"] + 80),
        size=18,
        color=CORES["suave"],
        align="center",
    )
    return [tit_el, aula_el, msg_el, dica_el]


TEMAS_VALIDOS = ("lousa", "estudio", "readme")


def _resolver_caminho_roteiro(caminho: str) -> str:
    if os.path.isabs(caminho):
        return caminho
    base = PASTA_ROTEIRO or os.getcwd()
    return os.path.join(base, caminho)


def ler_material_do_roteiro(roteiro: dict[str, Any]) -> str:
    tem_arq = bool(str(roteiro.get("material_arquivo") or "").strip())
    tem_txt = bool(str(roteiro.get("material_texto") or "").strip())
    if tem_arq and tem_txt:
        raise ValueError("Informe apenas 'material_arquivo' ou 'material_texto', não os dois.")
    if tem_arq:
        arq = _resolver_caminho_roteiro(str(roteiro["material_arquivo"]).strip())
        if not os.path.isfile(arq):
            raise ValueError(f"material_arquivo não encontrado: {roteiro['material_arquivo']!r}")
        with open(arq, "r", encoding="utf-8") as f:
            conteudo = f.read().strip()
        if not conteudo:
            raise ValueError(f"material_arquivo está vazio: {roteiro['material_arquivo']!r}")
        return conteudo
    if tem_txt:
        return str(roteiro["material_texto"]).strip()
    return ""


TIPOS_ITEM_MAPA = (
    "contexto",
    "conceito",
    "definicao",
    "finalidade",
    "componente",
    "mecanismo",
    "etapa",
    "exemplo",
    "caso-de-uso",
    "excecao",
    "erro-comum",
    "consequencia",
    "aplicacao",
)
PRIORIDADES_MAPA = ("essencial", "complementar")


def carregar_e_validar_mapa(roteiro: dict[str, Any]) -> dict[str, Any] | None:
    mapa_raw = roteiro.get("mapa")
    if not mapa_raw:
        return None
    caminho = _resolver_caminho_roteiro(str(mapa_raw).strip())
    if not os.path.isfile(caminho):
        raise ValueError(f"mapa não encontrado: {mapa_raw!r}")
    with open(caminho, "r", encoding="utf-8") as f:
        mapa = json.load(f)
    if not isinstance(mapa, dict):
        raise ValueError("mapa deve ser um objeto JSON.")
    ids_itens: set[str] = set()
    for it in mapa.get("itens") or []:
        iid = str(it.get("id") or "").strip()
        if not iid:
            raise ValueError("Item no mapa sem 'id'.")
        if iid in ids_itens:
            raise ValueError(f"Id duplicado no mapa: '{iid}'.")
        if it.get("tipo") not in TIPOS_ITEM_MAPA:
            raise ValueError(f"Tipo inválido no item '{iid}': {it.get('tipo')!r}.")
        if it.get("prioridade") not in PRIORIDADES_MAPA:
            raise ValueError(f"Prioridade inválida no item '{iid}': {it.get('prioridade')!r}.")
        ids_itens.add(iid)
    ids_rel: set[str] = set()
    for rel in mapa.get("relacoes") or []:
        rid_m = str(rel.get("id") or "").strip()
        if not rid_m:
            raise ValueError("Relação no mapa sem 'id'.")
        if rid_m in ids_itens or rid_m in ids_rel:
            raise ValueError(f"Id duplicado no mapa: '{rid_m}'.")
        if rel.get("de") not in ids_itens or rel.get("para") not in ids_itens:
            raise ValueError(f"Relação '{rid_m}' cita id inexistente ('de'/'para').")
        if rel.get("prioridade") not in PRIORIDADES_MAPA:
            raise ValueError(f"Prioridade inválida na relação '{rid_m}': {rel.get('prioridade')!r}.")
        ids_rel.add(rid_m)
    todos_ids = ids_itens | ids_rel
    for reg in mapa.get("regioes") or []:
        for ref in reg.get("itens") or []:
            if ref not in ids_itens:
                raise ValueError(f"Região '{reg.get('secao')}' cita item inexistente: '{ref}'.")
    for ch in mapa.get("checagem") or []:
        for ref in ch.get("itens") or []:
            if ref not in todos_ids:
                raise ValueError(f"Checagem cita id inexistente: '{ref}'.")
    return mapa


def config_da_aula(roteiro: dict[str, Any]) -> dict[str, Any]:
    """`customData.lousa` da primeira moldura: material de apoio e tema."""
    cfg: dict[str, Any] = {}
    if roteiro.get("material"):
        cfg["material"] = roteiro["material"]
    # texto do Material da Aula (markdown), lido na apresentação pelo botão Material
    mat_txt = ler_material_do_roteiro(roteiro)
    if mat_txt:
        cfg["materialTexto"] = mat_txt
    if roteiro.get("tema"):
        tema = str(roteiro["tema"]).strip().lower()
        if tema not in TEMAS_VALIDOS:
            raise ValueError(
                f"tema inválido: {roteiro['tema']!r}. Use: {', '.join(TEMAS_VALIDOS)}"
            )
        cfg["tema"] = tema
    return cfg


def calcular_posicoes_moldura(
    nomes: list[str],
    step_meta: list[dict[str, Any]],
    roteiro: dict[str, Any],
    is_2d: bool,
) -> list[tuple[float, float, int, int]]:
    """Posição (x, y, coluna, linha) de cada moldura/célula do quadro."""
    moldura_positions: list[tuple[float, float, int, int]] = []
    if not is_2d:
        moldura_ys = y_das_molduras(nomes)
        moldura_positions = [
            (0.0, float(y), 0, i) for i, y in enumerate(moldura_ys)
        ]
    else:
        step_x = float(W + GAP)
        step_y = float(H + GAP)
        dir_deltas = {
            "direita": (1, 0),
            "esquerda": (-1, 0),
            "baixo": (0, 1),
            "cima": (0, -1),
        }
        occupied: set[tuple[int, int]] = set()

        def find_free(c: int, l: int, dc: int, dl: int) -> tuple[int, int]:
            while (c, l) in occupied:
                c += dc
                l += dl
            return (c, l)

        sec_order: list[int] = []
        for m in step_meta:
            if m.get("kind") == "step" and m["sec_idx"] not in sec_order:
                sec_order.append(m["sec_idx"])

        layout_quadro = roteiro.get("layout") == "quadro"
        cols_quadro = max(2, int(roteiro.get("colunas_quadro", 3)))
        sec_base: dict[int, tuple[int, int]] = {}
        cur_sec_c, cur_sec_l = 0, 0
        snake_row_lin = 0
        max_lin_in_row = 0

        # Pré-calcula quantos passos cada seção tem para evitar colisão em serpente
        sec_step_counts: dict[int, int] = {}
        for m in step_meta:
            if m.get("kind") == "step":
                sec_step_counts[m["sec_idx"]] = (
                    sec_step_counts.get(m["sec_idx"], 0) + 1
                )

        for k, s_idx in enumerate(sec_order):
            first_m = next(
                m
                for m in step_meta
                if m.get("kind") == "step" and m["sec_idx"] == s_idx
            )
            explicit_pos = first_m.get("pos")
            direcao = first_m.get("direcao")
            if isinstance(explicit_pos, (list, tuple)) and len(explicit_pos) >= 2:
                c, l = int(explicit_pos[0]), int(explicit_pos[1])
            elif layout_quadro and not direcao:
                row_grp = k // cols_quadro
                pos_in_row = k % cols_quadro
                if k > 0 and pos_in_row == 0:
                    snake_row_lin = max_lin_in_row + 1
                c = (
                    pos_in_row
                    if row_grp % 2 == 0
                    else (cols_quadro - 1 - pos_in_row)
                )
                l = snake_row_lin
                max_lin_in_row = max(
                    max_lin_in_row, l + sec_step_counts.get(s_idx, 1) - 1
                )
            elif k == 0:
                c, l = 0, 0
            else:
                dc, dl = dir_deltas.get(str(direcao or "baixo"), (0, 1))
                c, l = cur_sec_c + dc, cur_sec_l + dl
            sec_base[s_idx] = (c, l)
            cur_sec_c, cur_sec_l = c, l

        # Reserva células dos passos de conteúdo primeiro
        content_coords: dict[int, tuple[int, int]] = {}
        last_by_sec: dict[int, tuple[int, int]] = {}
        last_coord = (0, 0)
        for idx, m in enumerate(step_meta):
            if m.get("kind") != "step":
                continue
            s_idx = m["sec_idx"]
            step_pos = m.get("step_pos")
            if isinstance(step_pos, (list, tuple)) and len(step_pos) >= 2:
                c, l = find_free(int(step_pos[0]), int(step_pos[1]), 0, 1)
            elif s_idx not in last_by_sec:
                bc, bl = sec_base[s_idx]
                dc, dl = dir_deltas.get(str(m.get("direcao") or "baixo"), (0, 1))
                c, l = find_free(bc, bl, dc, dl)
            else:
                pc, pl = last_by_sec[s_idx]
                dc, dl = dir_deltas.get(str(m.get("direcao_passos") or "baixo"), (0, 1))
                c, l = find_free(pc + dc, pl + dl, dc, dl)
            occupied.add((c, l))
            content_coords[idx] = (c, l)
            last_by_sec[s_idx] = (c, l)
            last_coord = (c, l)

        first_content = next(
            (content_coords[idx] for idx, m in enumerate(step_meta) if m.get("kind") == "step"),
            (0, 0),
        )
        for idx, m in enumerate(step_meta):
            kind = m.get("kind")
            if kind == "capa":
                c, l = find_free(first_content[0], first_content[1] - 1, 0, -1)
                occupied.add((c, l))
            elif kind == "encerramento":
                c, l = find_free(last_coord[0] + 1, last_coord[1], 1, 0)
                occupied.add((c, l))
            else:
                c, l = content_coords[idx]
            moldura_positions.append((c * step_x, l * step_y, c, l))
    return moldura_positions

def padrao_do_roteiro(roteiro: dict[str, Any]) -> str:
    raw = roteiro.get("padrao")
    if raw is None:
        return "palco"
    p = str(raw).strip().lower()
    if p not in PADROES_VALIDOS:
        raise ValueError(f"padrao inválido: {raw!r}. Use: {', '.join(PADROES_VALIDOS)}")
    return p


def generate_lesson(roteiro: dict[str, Any]) -> dict[str, Any]:
    global PADRAO_ATUAL
    ARQUIVOS.clear()
    COR_CARTOES.clear()
    PADRAO_ATUAL = padrao_do_roteiro(roteiro)
    try:
        if PADRAO_ATUAL == "completo":
            faltam: list[str] = []
            if roteiro.get("modo") != "fluxograma":
                faltam.append('"modo": "fluxograma"')
            if str(roteiro.get("densidade", "compacto")).strip().lower() != "compacto":
                faltam.append('"densidade": "compacto"')
            if not roteiro.get("mapa"):
                faltam.append('"mapa"')
            if not ler_material_do_roteiro(roteiro):
                faltam.append('"material_arquivo" (ou "material_texto")')
            if faltam:
                raise ValueError(
                    f"Padrão 'completo' exige: {', '.join(faltam)}."
                )
            carregar_e_validar_mapa(roteiro)
        cena = _gerar_cena(roteiro)
    finally:
        PADRAO_ATUAL = "palco"
    cena["files"] = dict(ARQUIVOS)
    return cena


def _gerar_cena(roteiro: dict[str, Any]) -> dict[str, Any]:
    modo = roteiro.get("modo")
    if modo == "fluxograma":
        return generate_fluxograma(roteiro)
    if modo not in (None, "classico", "clássico"):
        raise ValueError(f"modo inválido: {modo!r}. Use \"fluxograma\" ou omita.")
    b = Builder()
    titulo = str(roteiro["titulo"])
    subtitulo = roteiro.get("subtitulo")
    giz_padrao = bool(roteiro.get("giz", True))

    raw_secoes = roteiro.get("secoes")
    if raw_secoes:
        secoes = [
            {
                "secao": str(s["secao"]),
                "icone": str(s.get("icone") or (idx + 1)),
                "passos": s.get("passos", []),
            }
            for idx, s in enumerate(raw_secoes)
        ]
    else:
        passos_diretos = roteiro.get("passos", [])
        if not passos_diretos:
            raise ValueError(
                "O roteiro precisa ter 'secoes' ou pelo menos um passo em 'passos'.",
            )
        secoes = [{"secao": "", "icone": "1", "passos": passos_diretos}]

    anchors: dict[str, tuple[float, float, float, float]] = {}
    anchor_names: dict[str, str] = {}
    step_states: list[tuple[str, bool, str | None, Any, Any, Any, list[dict[str, Any]]]] = []
    step_meta: list[dict[str, Any]] = []
    step_key_to_state_idx: dict[tuple[Any, ...], int] = {}
    content_els: list[dict[str, Any]] = []
    global_idx = 0
    cur_col = 1.0
    cur_linha = 1.0

    visible_secoes = [
        (s_i, s) for s_i, s in enumerate(secoes) if s.get("passos")
    ]

    for sec_idx, sec in enumerate(secoes):
        secao_nome = sec["secao"]
        icone = sec["icone"]
        passos = sec["passos"]
        raw_sec = raw_secoes[sec_idx] if raw_secoes and sec_idx < len(raw_secoes) else {}
        if not passos:
            continue

        if raw_secoes:
            if sec_idx == 0:
                header_els: list[dict[str, Any]] = [
                    b.text("titulo", titulo, MARGIN_X, 55, size=46, color=CORES["giz"]),
                ]
                if subtitulo:
                    header_els.append(
                        b.text(
                            "subtitulo",
                            str(subtitulo),
                            MARGIN_X,
                            130,
                            size=24,
                            color=CORES["suave"],
                        )
                    )
                header_els.extend(
                    build_section_header(b, secao_nome, icone, 200 if subtitulo else 150)
                )
            else:
                header_els = [
                    b.text(
                        "titulo-discreto",
                        titulo,
                        MARGIN_X,
                        32,
                        size=18,
                        color=CORES["suave"],
                    ),
                    *build_section_header(b, secao_nome, icone, 72),
                ]
        else:
            header_els = [
                b.text("titulo", titulo, MARGIN_X, 60, size=46, color=CORES["giz"])
            ]
            if subtitulo:
                header_els.append(
                    b.text(
                        "subtitulo",
                        str(subtitulo),
                        MARGIN_X,
                        145,
                        size=26,
                        color=CORES["suave"],
                    )
                )

        for local_idx, passo in enumerate(passos):
            remover = set(str(r) for r in passo.get("remover", []))
            if remover:
                content_els = [
                    el
                    for el in content_els
                    if el["customData"]["name"] not in remover
                    and not any(
                        el["customData"]["name"].startswith(f"{r}-") for r in remover
                    )
                ]

            giz = bool(passo.get("giz", giz_padrao))
            passo_nome = str(passo["nome"])
            cont_count = 0

            def flush_step(label_suffix: str = "") -> None:
                nonlocal global_idx
                nome_passo = f"{passo_nome}{label_suffix}"
                frame_label = (
                    f"{secao_nome} > {nome_passo}" if secao_nome else nome_passo
                )
                step_icone = (
                    icone
                    if (raw_secoes and local_idx == 0 and cont_count == 0)
                    else None
                )
                step_anim = passo.get("animacao")
                step_foco = passo.get("foco")
                step_camera = passo.get("camera")
                step_states.append(
                    (
                        frame_label,
                        giz,
                        step_icone,
                        step_anim,
                        step_foco,
                        step_camera,
                        list(header_els) + list(content_els),
                    )
                )
                step_meta.append(
                    {
                        "kind": "step",
                        "sec_idx": sec_idx,
                        "direcao": raw_sec.get("direcao"),
                        "pos": raw_sec.get("pos"),
                        "direcao_passos": raw_sec.get("direcao_passos", "baixo"),
                        "step_pos": passo.get("pos"),
                    }
                )
                state_idx = len(step_states) - 1
                step_key_to_state_idx.setdefault(("sec", sec_idx), state_idx)
                step_key_to_state_idx.setdefault(
                    ("step", sec_idx, local_idx), state_idx
                )
                global_idx += 1

            raw_pecas = list(passo.get("pecas", []))
            if passo.get("navegador") and not any(
                p.get("tipo") == "seletor" and p.get("navegador")
                for p in raw_pecas
            ):
                raw_pecas.insert(
                    0,
                    {
                        "tipo": "seletor",
                        "id": "nav",
                        "navegador": passo["navegador"],
                    },
                )

            for piece_idx, peca in enumerate(raw_pecas):
                peca_resolvida = dict(peca)
                tipo = peca_resolvida.get("tipo")
                if tipo == "seletor" and peca_resolvida.get("navegador"):
                    nav_mode = peca_resolvida["navegador"]
                    if nav_mode == "aula":
                        peca_resolvida["itens"] = [
                            {
                                "texto": s["secao"],
                                "irParaKey": ("sec", s_i),
                            }
                            for s_i, s in visible_secoes
                        ]
                        peca_resolvida["ativo"] = next(
                            (
                                idx + 1
                                for idx, (s_i, _) in enumerate(visible_secoes)
                                if s_i == sec_idx
                            ),
                            1,
                        )
                    else:
                        peca_resolvida["itens"] = [
                            {
                                "texto": str(p["nome"]),
                                "irParaKey": ("step", sec_idx, p_i),
                            }
                            for p_i, p in enumerate(passos)
                        ]
                        peca_resolvida["ativo"] = local_idx + 1
                sem_grade = tipo == "seta" or (
                    tipo == "grupo" and bool(peca_resolvida.get("envolve"))
                )
                if not sem_grade and (
                    "col" not in peca_resolvida or "linha" not in peca_resolvida
                ):
                    largura = float(peca_resolvida.get("largura", 1))
                    altura = float(peca_resolvida.get("altura", 1))
                    if "col" not in peca_resolvida and "linha" not in peca_resolvida:
                        if cur_col + largura - 1 > 4:
                            cur_col = 1.0
                            cur_linha += 1.0
                        if cur_linha + altura - 1 > 3:
                            suffix = (
                                ""
                                if cont_count == 0
                                else f" (cont. {cont_count})"
                            )
                            flush_step(suffix)
                            cont_count += 1
                            content_els = []
                            cur_col = 1.0
                            cur_linha = 1.0
                        peca_resolvida["col"] = cur_col
                        peca_resolvida["linha"] = cur_linha
                    else:
                        peca_resolvida.setdefault("col", cur_col)
                        peca_resolvida.setdefault("linha", cur_linha)

                if not sem_grade:
                    largura = float(peca_resolvida.get("largura", 1))
                    used_col = float(peca_resolvida["col"])
                    used_linha = float(peca_resolvida["linha"])
                    next_col = used_col + largura
                    next_linha = used_linha
                    if next_col > 4:
                        next_col = 1.0
                        next_linha = int(used_linha) + 1.0
                    if (next_linha, next_col) > (cur_linha, cur_col):
                        cur_col, cur_linha = next_col, next_linha

                novos_els = attach_piece_anim(
                    build_piece(
                        b,
                        peca_resolvida,
                        global_idx * 100 + piece_idx,
                        anchors,
                        anchor_names,
                    ),
                    peca_resolvida,
                )
                if tipo == "grupo":
                    # contêiner fica atrás das peças que ele envolve
                    content_els[0:0] = novos_els
                else:
                    content_els.extend(novos_els)

            suffix = (
                ""
                if cont_count == 0
                else " (cont.)"
                if cont_count == 1
                else f" (cont. {cont_count})"
            )
            flush_step(suffix)

    if not step_states:
        raise ValueError("O roteiro precisa ter pelo menos um passo.")

    capa_cfg = roteiro.get("capa", True)
    capa_offset = 1 if capa_cfg else 0
    if capa_cfg:
        step_states.insert(
            0,
            (
                "Início > Capa",
                False,
                "▶",
                None,
                None,
                None,
                build_cover_slide(b, titulo, subtitulo, secoes, capa_cfg),
            ),
        )
        step_meta.insert(0, {"kind": "capa"})

    enc_cfg = roteiro.get("encerramento", True)
    if enc_cfg:
        step_states.append(
            (
                "Encerramento > Fim",
                False,
                "✓",
                None,
                None,
                None,
                build_closing_slide(b, titulo, enc_cfg),
            ),
        )
        step_meta.append({"kind": "encerramento"})

    is_2d = (roteiro.get("layout") == "quadro") or any(
        m.get("direcao") or m.get("pos") or m.get("step_pos")
        for m in step_meta
    )

    moldura_positions = calcular_posicoes_moldura(
        [s[0] for s in step_states], step_meta, roteiro, is_2d
    )

    frames: list[dict[str, Any]] = []
    elements: list[dict[str, Any]] = []

    for i, (nome, giz, step_icone, step_anim, step_foco, step_camera, els) in enumerate(step_states):
        fx, fy, col_cell, lin_cell = moldura_positions[i]
        frame = b.base("frame", fx, fy, W, H, f"frame-{i}", stroke=CORES["giz"])
        frame["id"] = rid(b.rng)
        frame["name"] = f"{i + 1:02d} - {nome}"
        custom_data: dict[str, Any] = {
            "ordem": i + 1,
            "pos": [col_cell, lin_cell],
        }
        if giz:
            custom_data["chalkDraw"] = True
        if step_icone:
            custom_data["icone"] = step_icone
        if isinstance(step_anim, dict) and step_anim:
            custom_data["anim"] = step_anim
        if step_foco:
            custom_data["foco"] = True
        if isinstance(step_camera, dict) and step_camera:
            custom_data["camera"] = step_camera
        if i == 0:
            cfg_aula = config_da_aula(roteiro)
            if cfg_aula:
                custom_data["lousa"] = cfg_aula
        frame["customData"] = custom_data
        frames.append(frame)

        focus_ids = (
            {str(fid) for fid in step_foco}
            if isinstance(step_foco, list)
            else None
        )

        frame_els: list[dict[str, Any]] = []
        by_name: dict[str, dict[str, Any]] = {}
        for el in els:
            copy_el = json.loads(json.dumps(el))
            copy_el["id"] = rid(b.rng)
            copy_el["x"] += fx
            copy_el["y"] += fy
            copy_el["frameId"] = frame["id"]
            if copy_el.get("groupIds"):
                # um grupo por moldura: peças iguais de molduras diferentes
                # não podem ser selecionadas juntas no editor
                copy_el["groupIds"] = [f"{g}@{i}" for g in copy_el["groupIds"]]
            if focus_ids is not None:
                el_name_raw = (copy_el.get("customData") or {}).get("name")
                if isinstance(el_name_raw, str) and (
                    el_name_raw in focus_ids
                    or any(el_name_raw.startswith(f"{fid}-") for fid in focus_ids)
                ):
                    copy_el.setdefault("customData", {})["foco"] = True
            frame_els.append(copy_el)
            el_name = (copy_el.get("customData") or {}).get("name")
            if isinstance(el_name, str):
                by_name[el_name] = copy_el

        for copy_el in frame_els:
            start_target = copy_el.pop("_start_target", None)
            end_target = copy_el.pop("_end_target", None)
            if start_target and start_target in by_name:
                target_el = by_name[start_target]
                copy_el["startBinding"] = {
                    "elementId": target_el["id"],
                    "focus": 0,
                    "gap": 14,
                }
                target_el.setdefault("boundElements", []).append(
                    {"id": copy_el["id"], "type": "arrow"}
                )
            if end_target and end_target in by_name:
                target_el = by_name[end_target]
                copy_el["endBinding"] = {
                    "elementId": target_el["id"],
                    "focus": 0,
                    "gap": 14,
                }
                target_el.setdefault("boundElements", []).append(
                    {"id": copy_el["id"], "type": "arrow"}
                )

        elements.extend(frame_els)

    for el in elements:
        ir_key = el.pop("_ir_para_key", None)
        if isinstance(ir_key, list):
            state_idx = step_key_to_state_idx.get(tuple(ir_key))
            if state_idx is not None:
                target_frame_idx = state_idx + capa_offset
                if 0 <= target_frame_idx < len(frames):
                    el.setdefault("customData", {})["irPara"] = frames[
                        target_frame_idx
                    ]["id"]

    return {
        "type": "excalidraw",
        "version": 2,
        "source": "lousa",
        "elements": frames + elements,
        "appState": {
            "viewBackgroundColor": "#121417",
            "theme": "dark",
            "gridSize": None,
        },
        "files": {},
    }


def _caixa_elementos(els: list[dict[str, Any]]) -> tuple[float, float, float, float]:
    minx = min(e["x"] for e in els)
    miny = min(e["y"] for e in els)
    maxx = max(e["x"] + e["width"] for e in els)
    maxy = max(e["y"] + e["height"] for e in els)
    return minx, miny, maxx, maxy


def _deslocar(els: list[dict[str, Any]], dx: float, dy: float) -> None:
    for el in els:
        el["x"] = round(el["x"] + dx, 2)
        el["y"] = round(el["y"] + dy, 2)


def _refluxo_vertical_passo(
    blocos: list[dict[str, Any]],
    ancoras: dict[str, tuple[float, float, float, float]],
    gap: float = 40.0,
) -> None:
    """Empurra blocos do passo para baixo para evitar sobreposição vertical."""
    itens = []
    for bl in blocos:
        if not bl["els"]:
            continue
        minx, miny, maxx, maxy = _caixa_elementos(bl["els"])
        itens.append((miny, minx, maxx, maxy, bl))
    itens.sort(key=lambda it: (it[0], it[1]))
    posicionados: list[tuple[float, float, float, float]] = []
    for miny, minx, maxx, maxy, bl in itens:
        novo_y = miny
        altura = maxy - miny
        mudou = True
        while mudou:
            mudou = False
            for px1, py1, px2, py2 in posicionados:
                if minx < px2 and maxx > px1:
                    if novo_y < py2 + gap and novo_y + altura > py1 - gap:
                        novo_y = py2 + gap
                        mudou = True
        dy = novo_y - miny
        if dy > 0.01:
            _deslocar(bl["els"], 0.0, dy)
            for aid in bl["ids"]:
                if aid in ancoras:
                    ax, ay, aw, ah = ancoras[aid]
                    ancoras[aid] = (ax, ay + dy, aw, ah)
        posicionados.append((minx, novo_y, maxx, novo_y + altura))


def _renomear_unico(els: list[dict[str, Any]], sufixo: str) -> list[dict[str, Any]]:
    """Cabeçalhos se repetem por seção: dá a cada um um nome único."""
    for el in els:
        el["customData"]["name"] = f"{el['customData']['name']}@{sufixo}"
    return els


def generate_fluxograma(roteiro: dict[str, Any]) -> dict[str, Any]:
    """Aula em modo fluxograma contínuo (`"modo": "fluxograma"`).

    Em vez de uma moldura por passo, gera um único quadro contínuo: cada passo
    ganha uma célula (posicionada como as molduras do modo 2D), as peças são
    criadas uma única vez e carregam `customData.passo` (o passo em que passam
    a existir). Uma moldura-raiz com `customData.lousa.modo = "fluxograma"` e a
    lista `lousa.passos` envolve tudo; a apresentação revela as peças passo a
    passo e a câmera enquadra o grupo de cada passo.
    """
    b = Builder()
    titulo = str(roteiro["titulo"])
    subtitulo = roteiro.get("subtitulo")
    giz_padrao = bool(roteiro.get("giz", True))

    raw_secoes = roteiro.get("secoes")
    if raw_secoes:
        secoes = [
            {
                "secao": str(s["secao"]),
                "icone": str(s.get("icone") or (idx + 1)),
                "passos": s.get("passos", []),
                "raw": s,
            }
            for idx, s in enumerate(raw_secoes)
        ]
    else:
        passos_diretos = roteiro.get("passos", [])
        if not passos_diretos:
            raise ValueError(
                "O roteiro precisa ter 'secoes' ou pelo menos um passo em 'passos'.",
            )
        secoes = [{"secao": "", "icone": "1", "passos": passos_diretos, "raw": {}}]

    # 1) lista de passos (capa + conteúdo + encerramento) e seus metadados
    passos: list[dict[str, Any]] = []
    capa_cfg = roteiro.get("capa", True)
    if capa_cfg:
        passos.append(
            {"kind": "capa", "nome": "Capa", "secao": "Início", "icone": "▶", "giz": False}
        )
    for sec_idx, sec in enumerate(secoes):
        for local_idx, passo in enumerate(sec["passos"]):
            if passo.get("remover"):
                raise ValueError(
                    f"Passo '{passo.get('nome')}': 'remover' não existe no modo "
                    "fluxograma (as peças ficam no quadro). Use o modo clássico."
                )
            if passo.get("navegador"):
                raise ValueError(
                    f"Passo '{passo.get('nome')}': 'navegador' não existe no modo fluxograma."
                )
            passos.append(
                {
                    "kind": "step",
                    "nome": str(passo["nome"]),
                    "secao": sec["secao"],
                    "icone": sec["icone"] if local_idx == 0 else None,
                    "giz": bool(passo.get("giz", giz_padrao)),
                    "animacao": passo.get("animacao"),
                    "foco": passo.get("foco"),
                    "camera": passo.get("camera"),
                    "sec_idx": sec_idx,
                    "local_idx": local_idx,
                    "pecas": list(passo.get("pecas", [])),
                    "direcao": sec["raw"].get("direcao"),
                    "pos": sec["raw"].get("pos"),
                    "direcao_passos": sec["raw"].get("direcao_passos"),
                    "step_pos": passo.get("pos"),
                    "posicao": passo.get("posicao"),
                    "ao_lado_de": passo.get("ao_lado_de"),
                    "lado": passo.get("lado"),
                }
            )
    if not any(p["kind"] == "step" for p in passos):
        raise ValueError("O roteiro precisa ter pelo menos um passo.")
    enc_cfg = roteiro.get("encerramento", True)
    if enc_cfg:
        passos.append(
            {
                "kind": "encerramento",
                "nome": "Fim",
                "secao": "Encerramento",
                "icone": "✓",
                "giz": False,
            }
        )

    densidade = str(roteiro.get("densidade", "compacto")).strip().lower()
    if densidade not in ("compacto", "amplo"):
        raise ValueError(
            f"densidade inválida: {roteiro.get('densidade')!r}. Use: compacto, amplo"
        )
    compacto = densidade == "compacto"

    # 2) células (só no modo amplo): mesma lógica de posição das molduras do modo 2D
    posicoes: list[tuple[float, float, float, float]] = []
    if not compacto:
        nomes = [
            f"{p['secao']} > {p['nome']}" if p["secao"] else p["nome"] for p in passos
        ]
        step_meta = [
            {
                "kind": p["kind"],
                "sec_idx": p.get("sec_idx"),
                "direcao": p.get("direcao"),
                "pos": p.get("pos"),
                "direcao_passos": p.get("direcao_passos") or "direita",
                "step_pos": p.get("step_pos"),
            }
            for p in passos
        ]
        posicoes = calcular_posicoes_moldura(nomes, step_meta, roteiro, True)

    # 3) conteúdo local de cada passo (coordenadas da célula, sem deslocar)
    anchors: dict[str, tuple[float, float, float, float]] = {}
    anchor_names: dict[str, str] = {}
    ids_usados: set[str] = set()
    pid_passo: dict[str, int] = {}
    secoes_com_cabecalho: set[int] = set()
    visiveis = [(i, s) for i, s in enumerate(secoes) if s["passos"]]
    primeira_secao = visiveis[0][0] if visiveis else 0
    secao_tem_grupo: set[int] = set()
    for p in passos:
        if p["kind"] == "step" and any(
            pc.get("tipo") == "grupo" and pc.get("envolve") for pc in p["pecas"]
        ):
            secao_tem_grupo.add(p["sec_idx"])

    clusters: list[dict[str, Any]] = []
    for i, passo in enumerate(passos):
        kind = passo["kind"]
        cl: dict[str, Any] = {
            "hdr": [],
            "pcs": [],
            "setas": [],
            "grupos": [],
            "arrows": [],
            "ancoras": {},
            "shift": (0.0, 0.0),
        }
        clusters.append(cl)
        if kind == "capa":
            cl["pcs"].extend(
                agrupar(build_cover_slide(b, titulo, subtitulo, secoes, capa_cfg), "capa")
            )
            continue
        if kind == "encerramento":
            cl["pcs"].extend(agrupar(build_closing_slide(b, titulo, enc_cfg), "fim"))
            continue

        sec_idx = passo["sec_idx"]
        if sec_idx not in secoes_com_cabecalho:
            secoes_com_cabecalho.add(sec_idx)
            sec = secoes[sec_idx]
            cab: list[dict[str, Any]] = []
            if raw_secoes:
                if sec_idx == primeira_secao and not (compacto and capa_cfg):
                    cab.append(b.text("titulo", titulo, MARGIN_X, 55, size=46, color=CORES["giz"]))
                    if subtitulo:
                        cab.append(
                            b.text("subtitulo", str(subtitulo), MARGIN_X, 130, size=24, color=CORES["suave"])
                        )
                    cab.extend(
                        build_section_header(b, sec["secao"], sec["icone"], 200 if subtitulo else 150)
                    )
                else:
                    if not compacto:
                        cab.append(
                            b.text("titulo-discreto", titulo, MARGIN_X, 32, size=18, color=CORES["suave"])
                        )
                    cab.extend(build_section_header(b, sec["secao"], sec["icone"], 72))
            else:
                cab.append(b.text("titulo", titulo, MARGIN_X, 60, size=46, color=CORES["giz"]))
                if subtitulo:
                    cab.append(
                        b.text("subtitulo", str(subtitulo), MARGIN_X, 145, size=26, color=CORES["suave"])
                    )
            _renomear_unico(cab, str(sec_idx))
            cl["hdr"] = agrupar(cab, f"sec{sec_idx}")

        cur_col, cur_linha = 1.0, 1.0
        blocos_refluxo: list[dict[str, Any]] = []
        for piece_idx, peca in enumerate(passo["pecas"]):
            pr = dict(peca)
            tipo = pr.get("tipo")
            pid = str(pr.get("id") or f"p-{i}-{piece_idx}")
            pr["id"] = pid
            if tipo != "seta" and pid in ids_usados:
                raise ValueError(
                    f"A peça '{pid}' aparece mais de uma vez: no modo fluxograma "
                    "cada peça existe uma única vez (use ids diferentes)."
                )
            if tipo != "seta":
                ids_usados.add(pid)
                pid_passo[pid] = i
            if tipo == "seta":
                cl["setas"].append((piece_idx, pr))
                continue
            if tipo == "grupo" and pr.get("envolve"):
                cl["grupos"].append(pr)
                continue
            if tipo == "seletor" and pr.get("navegador"):
                raise ValueError("'navegador' não existe no modo fluxograma.")
            if tipo == "leque":
                antes = set(cl["ancoras"])
                novos = attach_piece_anim(
                    build_piece(b, pr, i * 100 + piece_idx, cl["ancoras"], anchor_names), pr
                )
                novos_ids = sorted(set(cl["ancoras"]) - antes)
                for k_novo in novos_ids:
                    ids_usados.add(k_novo)
                    pid_passo[k_novo] = i
                cl["pcs"].extend(novos)
                hub_id = pr.get("de")
                bloco_hub = next(
                    (bl for bl in blocos_refluxo if hub_id in bl["ids"]), None
                )
                if bloco_hub is not None:
                    bloco_hub["els"].extend(novos)
                    bloco_hub["ids"].extend(novos_ids)
                else:
                    blocos_refluxo.append({"els": list(novos), "ids": novos_ids})
                continue
            largura = float(pr.get("largura", 1))
            altura = float(pr.get("altura", 1))
            if "col" not in pr and "linha" not in pr:
                if cur_col + largura - 1 > 4:
                    cur_col = 1.0
                    cur_linha += 1.0
                if cur_linha + altura - 1 > 3 and PADRAO_ATUAL != "completo":
                    raise ValueError(
                        f"O passo '{passo['nome']}' tem peças demais para a grade "
                        f"4x3 (peça '{pid}'). Divida em dois passos ou use col/linha."
                    )
                pr["col"], pr["linha"] = cur_col, cur_linha
            else:
                pr.setdefault("col", cur_col)
                pr.setdefault("linha", cur_linha)
            usado_col = float(pr["col"])
            usado_linha = float(pr["linha"])
            prox_col, prox_linha = usado_col + largura, usado_linha
            if prox_col > 4:
                prox_col, prox_linha = 1.0, int(usado_linha) + 1.0
            if (prox_linha, prox_col) > (cur_linha, cur_col):
                cur_col, cur_linha = prox_col, prox_linha

            novos = attach_piece_anim(
                build_piece(b, pr, i * 100 + piece_idx, cl["ancoras"], anchor_names),
                pr,
            )
            if pr.get("clique_expande"):
                # pista visual de peça clicável: marca » no canto superior direito
                caixa_cl = next(
                    (e for e in novos if e["customData"].get("name") == f"{pid}-box"), None
                )
                if caixa_cl is not None:
                    novos.append(
                        b.text(
                            f"{pid}-ir",
                            "»",
                            caixa_cl["x"] + caixa_cl["width"] - 30,
                            caixa_cl["y"] + 6,
                            22,
                            caixa_cl["strokeColor"],
                        )
                    )
                for el in novos:
                    el["customData"]["cliqueExpande"] = True
            cl["pcs"].extend(novos)
            blocos_refluxo.append({"els": list(novos), "ids": [pid]})

        if PADRAO_ATUAL == "completo" and len(blocos_refluxo) > 1:
            _refluxo_vertical_passo(blocos_refluxo, cl["ancoras"], gap=40.0)

    # 4) posição de cada passo
    def _grupos_do_passo(i: int, ancoras: dict[str, tuple[float, float, float, float]]):
        saida: list[dict[str, Any]] = []
        for pr in clusters[i]["grupos"]:
            novos = attach_piece_anim(
                build_piece(b, pr, i * 100 + 90, ancoras, anchor_names), pr
            )
            ref_passos = [pid_passo[r] for r in pr.get("envolve", []) if r in pid_passo]
            for el in novos:
                el["customData"]["passo"] = min(ref_passos + [i])
            saida.extend(novos)
        return saida

    atras: list[dict[str, Any]] = []  # contêineres (grupo) ficam atrás de tudo
    if not compacto:
        for i, cl in enumerate(clusters):
            fx, fy, _, _ = posicoes[i]
            cl["shift"] = (fx, fy)
            _deslocar(cl["hdr"] + cl["pcs"], fx, fy)
            for pid, (ax, ay, aw, ah) in cl["ancoras"].items():
                anchors[pid] = (ax + fx, ay + fy, aw, ah)
        for i in range(len(clusters)):
            atras.extend(_grupos_do_passo(i, anchors))
    else:
        blocos: list[tuple[Any, list[int]]] = []
        for i, p in enumerate(passos):
            chave = ("sec", p["sec_idx"]) if p["kind"] == "step" else (p["kind"],)
            if blocos and blocos[-1][0] == chave:
                blocos[-1][1].append(i)
            else:
                blocos.append((chave, [i]))
        mapa_dir = {"baixo": "abaixo", "abaixo": "abaixo", "cima": "abaixo",
                    "direita": "direita", "esquerda": "esquerda"}
        y_cursor = 0.0
        for chave, idxs in blocos:
            sec_anch: dict[str, tuple[float, float, float, float]] = {}
            caixa_sec: list[float] | None = None
            prev: tuple[float, float, float, float] | None = None
            eixo_x = 0.0
            for i in idxs:
                cl = clusters[i]
                passo = passos[i]
                if cl["hdr"] and cl["pcs"]:
                    pminy = min(e["y"] for e in cl["pcs"])
                    hmaxy = max(e["y"] + e["height"] for e in cl["hdr"])
                    folga = 110.0 if passo.get("sec_idx") in secao_tem_grupo else 60.0
                    _deslocar(cl["hdr"], 0, pminy - folga - hmaxy)
                conteudo = cl["hdr"] + cl["pcs"]
                if not conteudo:
                    continue
                minx, miny, maxx, maxy = _caixa_elementos(conteudo)
                w, h = maxx - minx, maxy - miny
                ao = passo.get("ao_lado_de")
                pos_cfg = passo.get("posicao")
                if not pos_cfg:
                    pos_cfg = mapa_dir.get(str(passo.get("direcao_passos") or "abaixo"), "abaixo")
                if prev is None or caixa_sec is None:
                    px, py = 0.0, 0.0
                    eixo_x = w / 2
                elif ao:
                    if ao not in sec_anch:
                        raise ValueError(
                            f"Passo '{passo['nome']}': 'ao_lado_de' aponta para '{ao}', "
                            "que não existe nesta seção (use uma peça de um passo anterior da mesma seção)."
                        )
                    ax, ay, aw, ah = sec_anch[ao]
                    lado = str(passo.get("lado", "direita"))
                    if lado == "direita":
                        px, py = ax + aw + GAP_ALA_FLUXO, ay
                    elif lado == "esquerda":
                        px, py = ax - GAP_ALA_FLUXO - w, ay
                    elif lado == "abaixo":
                        px, py = ax + aw / 2 - w / 2, ay + ah + GAP_ALA_FLUXO
                    else:
                        raise ValueError(
                            f"Passo '{passo['nome']}': 'lado' inválido ({lado!r}). "
                            "Use direita, esquerda ou abaixo."
                        )
                elif pos_cfg == "direita":
                    px, py = prev[2] + GAP_PASSO_FLUXO, prev[1]
                elif pos_cfg == "esquerda":
                    px, py = prev[0] - GAP_PASSO_FLUXO - w, prev[1]
                elif pos_cfg == "abaixo":
                    px, py = eixo_x - w / 2, caixa_sec[3] + GAP_PASSO_FLUXO
                else:
                    raise ValueError(
                        f"Passo '{passo['nome']}': 'posicao' inválida ({pos_cfg!r}). "
                        "Use abaixo, direita ou esquerda."
                    )
                sx, sy = px - minx, py - miny
                _deslocar(conteudo, sx, sy)
                cl["shift"] = (sx, sy)
                for pid, (ax, ay, aw, ah) in cl["ancoras"].items():
                    sec_anch[pid] = (ax + sx, ay + sy, aw, ah)
                prev = (px, py, px + w, py + h)
                if caixa_sec is None:
                    caixa_sec = [px, py, px + w, py + h]
                else:
                    caixa_sec = [
                        min(caixa_sec[0], px),
                        min(caixa_sec[1], py),
                        max(caixa_sec[2], px + w),
                        max(caixa_sec[3], py + h),
                    ]
            sec_grupos: list[dict[str, Any]] = []
            for i in idxs:
                sec_grupos.extend(_grupos_do_passo(i, sec_anch))
            todos_sec = [e for i in idxs for e in clusters[i]["hdr"] + clusters[i]["pcs"]]
            todos_sec += sec_grupos
            if not todos_sec:
                continue
            sminx, sminy, smaxx, smaxy = _caixa_elementos(todos_sec)
            dx = round(-(sminx + smaxx) / 2, 2)
            dy = round(y_cursor - sminy, 2)
            _deslocar(todos_sec, dx, dy)
            for i in idxs:
                ssx, ssy = clusters[i]["shift"]
                clusters[i]["shift"] = (ssx + dx, ssy + dy)
            for pid, (ax, ay, aw, ah) in sec_anch.items():
                anchors[pid] = (ax + dx, ay + dy, aw, ah)
            atras.extend(sec_grupos)
            y_cursor = smaxy + dy + GAP_SECAO_FLUXO

    # 5) setas (já com as peças de todos os passos posicionadas)
    for i, cl in enumerate(clusters):
        sx, sy = cl["shift"]
        for piece_idx, pr in cl["setas"]:
            pid = pr["id"]
            for lado in ("de", "para"):
                ref = pr.get(lado)
                if isinstance(ref, list) and len(ref) == 2:
                    # extremidade por [coluna, linha]: vira âncora da célula
                    tmp = f"__{lado}_{pid}"
                    ax, ay, aw, ah = resolve_endpoint(ref, {})
                    anchors[tmp] = (ax + sx, ay + sy, aw, ah)
                    pr[lado] = tmp
            if "curva" not in pr:
                pr["curva"] = "auto"
            cl["arrows"].extend(
                attach_piece_anim(
                    build_piece(b, pr, i * 100 + 95, anchors, anchor_names), pr
                )
            )

    todos: list[dict[str, Any]] = []
    for i, cl in enumerate(clusters):
        meus = cl["hdr"] + cl["pcs"] + cl["arrows"]
        for el in meus:
            el["customData"]["passo"] = i
        todos.extend(meus)

    todos = atras + todos
    if not todos:
        raise ValueError("O roteiro não gerou nenhuma peça.")

    # 4) moldura-raiz envolvendo todo o quadro
    minx, miny, maxx, maxy = _caixa_elementos(todos)
    margem = 120.0
    ox, oy = round(minx - margem, 2), round(miny - margem, 2)
    frame = b.base(
        "frame",
        ox,
        oy,
        maxx - minx + 2 * margem,
        maxy - miny + 2 * margem,
        "frame-fluxograma",
        stroke=CORES["giz"],
    )
    frame["id"] = rid(b.rng)
    frame["name"] = f"01 - {titulo}"

    metas: list[dict[str, Any]] = []
    for i, p in enumerate(passos):
        meta: dict[str, Any] = {"nome": p["nome"]}
        if p.get("secao"):
            meta["secao"] = p["secao"]
        if p.get("icone"):
            meta["icone"] = p["icone"]
        if p.get("giz"):
            meta["giz"] = True
        if isinstance(p.get("animacao"), dict) and p["animacao"]:
            meta["animacao"] = p["animacao"]
        if p.get("foco"):
            meta["foco"] = p["foco"]
        cam = p.get("camera")
        if isinstance(cam, dict) and cam:
            cam = dict(cam)
            if all(isinstance(cam.get(k), (int, float)) for k in ("x", "y", "width", "height")):
                # `x`/`y` são relativos à célula do passo; viram coordenadas da moldura
                fx, fy = clusters[i]["shift"]
                cam["x"] = round(fx + cam["x"] - ox, 2)
                cam["y"] = round(fy + cam["y"] - oy, 2)
            meta["camera"] = cam
        metas.append(meta)
    frame["customData"] = {
        "ordem": 1,
        "lousa": {
            "modo": "fluxograma",
            "passos": metas,
            **config_da_aula(roteiro),
        },
    }

    elements: list[dict[str, Any]] = []
    for el in todos:
        copia = json.loads(json.dumps(el))
        copia["id"] = rid(b.rng)
        copia["frameId"] = frame["id"]
        elements.append(copia)

    by_name = {
        e["customData"]["name"]: e for e in elements if e["customData"].get("name")
    }
    for el in elements:
        for chave, campo in (("_start_target", "startBinding"), ("_end_target", "endBinding")):
            alvo = el.pop(chave, None)
            if alvo and alvo in by_name:
                alvo_el = by_name[alvo]
                el[campo] = {"elementId": alvo_el["id"], "focus": 0, "gap": 14}
                alvo_el.setdefault("boundElements", []).append(
                    {"id": el["id"], "type": "arrow"}
                )
        el.pop("_ir_para_key", None)

    return {
        "type": "excalidraw",
        "version": 2,
        "source": "lousa",
        "elements": [frame] + elements,
        "appState": {
            "viewBackgroundColor": "#121417",
            "theme": "dark",
            "gridSize": None,
        },
        "files": {},
    }


# --------------------------------------------------------------------------
# Validador geométrico (aviso determinístico antes de abrir o navegador)
# --------------------------------------------------------------------------
SALTO_MAX_X = 1500.0
SALTO_MAX = 1900.0

Retangulo = tuple[float, float, float, float]


def _tipos_do_roteiro(roteiro: dict[str, Any] | None) -> dict[str, str]:
    tipos: dict[str, str] = {}
    if not roteiro:
        return tipos
    passos: list[dict[str, Any]] = []
    for sec in roteiro.get("secoes") or []:
        passos.extend(sec.get("passos", []))
    passos.extend(roteiro.get("passos") or [])
    for passo in passos:
        for peca in passo.get("pecas", []):
            if peca.get("id"):
                tipos[str(peca["id"])] = str(peca.get("tipo"))
    return tipos


def _retangulo(el: dict[str, Any], encolher: float = 0.0) -> Retangulo:
    return (
        el["x"] + encolher,
        el["y"] + encolher,
        max(0.0, el["width"] - 2 * encolher),
        max(0.0, el["height"] - 2 * encolher),
    )


def _intersecta(a: Retangulo, b: Retangulo) -> bool:
    return a[0] < b[0] + b[2] and b[0] < a[0] + a[2] and a[1] < b[1] + b[3] and b[1] < a[1] + a[3]


def _contem_ponto(r: Retangulo, x: float, y: float) -> bool:
    return r[0] <= x <= r[0] + r[2] and r[1] <= y <= r[1] + r[3]


def _pecas_do_roteiro(roteiro: dict[str, Any] | None) -> list[tuple[str, dict[str, Any]]]:
    saida: list[tuple[str, dict[str, Any]]] = []
    if not roteiro:
        return saida
    passos: list[dict[str, Any]] = []
    for sec in roteiro.get("secoes") or []:
        passos.extend(sec.get("passos", []))
    passos.extend(roteiro.get("passos") or [])
    for passo in passos:
        for peca in passo.get("pecas", []):
            if peca.get("id"):
                saida.append((str(peca["id"]), peca))
    return saida


def _peca_tem_texto_visivel(
    pid: str,
    peca: dict[str, Any],
    elementos: list[dict[str, Any]],
) -> bool:
    tipo = str(peca.get("tipo") or "")
    if tipo == "seta":
        return bool(str(peca.get("rotulo") or "").strip())
    prefixo = pid + "-"
    for el in elementos:
        if el.get("type") != "text":
            continue
        n = str((el.get("customData") or {}).get("name") or "")
        if (n == pid or n.startswith(prefixo)) and str(el.get("text") or "").strip():
            return True
    return False


def calcular_cobertura(
    cena: dict[str, Any], roteiro: dict[str, Any]
) -> dict[str, Any] | None:
    mapa = carregar_e_validar_mapa(roteiro)
    if not mapa:
        return None
    elementos = [e for e in cena["elements"] if not e.get("isDeleted")]
    itens_ess = {it["id"] for it in (mapa.get("itens") or []) if it.get("prioridade") == "essencial"}
    itens_comp = {it["id"] for it in (mapa.get("itens") or []) if it.get("prioridade") == "complementar"}
    rel_ess = {r["id"] for r in (mapa.get("relacoes") or []) if r.get("prioridade") == "essencial"}
    rel_comp = {r["id"] for r in (mapa.get("relacoes") or []) if r.get("prioridade") == "complementar"}
    todos_ids = itens_ess | itens_comp | rel_ess | rel_comp
    cobertos: set[str] = set()
    desconhecidos: list[tuple[str, str]] = []
    sem_texto: list[str] = []
    for pid, peca in _pecas_do_roteiro(roteiro):
        cobre = peca.get("cobre")
        if not cobre:
            continue
        if isinstance(cobre, str):
            cobre = [cobre]
        tem_txt = _peca_tem_texto_visivel(pid, peca, elementos)
        if not tem_txt:
            sem_texto.append(pid)
        for ref in cobre:
            ref_s = str(ref)
            if ref_s not in todos_ids:
                desconhecidos.append((pid, ref_s))
            elif tem_txt:
                cobertos.add(ref_s)
    ess_tot = itens_ess | rel_ess
    comp_tot = itens_comp | rel_comp
    return {
        "essenciais_cobertos": len(ess_tot & cobertos),
        "essenciais_total": len(ess_tot),
        "complementares_cobertos": len(comp_tot & cobertos),
        "complementares_total": len(comp_tot),
        "nao_cobertos": sorted(ess_tot - cobertos),
        "desconhecidos": desconhecidos,
        "sem_texto": sem_texto,
    }


def validar_geometria(
    cena: dict[str, Any], roteiro: dict[str, Any] | None = None
) -> list[dict[str, Any]]:
    """Procura defeitos visuais na cena gerada e devolve avisos acionáveis.

    Cada aviso é um dict `{"classe", "peca", "passo", "mensagem"}`. Classes:
    `sobreposicao`, `rotulo`, `seta-cruza`, `salto`, `texto-estoura`, e no
    padrão `completo` também `passo-grande`, `fonte-pequena`, `nao-coberto`,
    `id-desconhecido`, `cobre-sem-texto`.
    """
    tipos = _tipos_do_roteiro(roteiro)
    eh_completo = bool(roteiro and padrao_do_roteiro(roteiro) == "completo")
    pecas_roteiro = dict(_pecas_do_roteiro(roteiro))
    elementos = [e for e in cena["elements"] if not e.get("isDeleted")]
    molduras = {e["id"]: e for e in elementos if e["type"] == "frame"}
    por_id = {e["id"]: e for e in elementos}
    avisos: list[dict[str, Any]] = []
    vistos: set[tuple[Any, ...]] = set()

    def passo_de(el: dict[str, Any]) -> str:
        meta = (el.get("customData") or {}).get("passo")
        if meta is not None:
            raiz = molduras.get(el.get("frameId") or "")
            passos = ((raiz or {}).get("customData") or {}).get("lousa", {}).get("passos")
            if passos and 0 <= meta < len(passos):
                return str(passos[meta].get("nome", meta))
            return str(meta)
        fr = molduras.get(el.get("frameId") or "")
        return str(fr.get("name", "")) if fr else ""

    def avisar(classe: str, peca: str, el: dict[str, Any], msg: str) -> None:
        chave = (classe, peca, msg)
        if chave in vistos:
            return
        vistos.add(chave)
        avisos.append({"classe": classe, "peca": peca, "passo": passo_de(el), "mensagem": msg})

    def nome(el: dict[str, Any]) -> str:
        return str((el.get("customData") or {}).get("name") or "")

    # peças = elementos `<id>-box` + peças `texto` soltas (sem `-box`)
    por_moldura: dict[str, list[tuple[str, dict[str, Any]]]] = {}
    for el in elementos:
        n = nome(el)
        if n.endswith("-box") and el["type"] != "text":
            por_moldura.setdefault(el.get("frameId") or "", []).append((n[:-4], el))
        elif el["type"] == "text" and tipos.get(n) == "texto":
            por_moldura.setdefault(el.get("frameId") or "", []).append((n, el))
        elif el["type"] == "text" and n.endswith("-sub") and tipos.get(n[:-4]) == "texto":
            por_moldura.setdefault(el.get("frameId") or "", []).append((n, el))

    for fid, pecas in por_moldura.items():
        conteudo = [(pid, el) for pid, el in pecas if tipos.get(pid) != "grupo"]
        grupos = [(pid, el) for pid, el in pecas if tipos.get(pid) == "grupo"]
        ids_pecas = {pid for pid, _ in pecas}

        # 1) caixas sobrepostas e cabeçalho invadindo peça/grupo
        for k, (pa, ea) in enumerate(conteudo):
            for pb, eb in conteudo[k + 1 :]:
                if _intersecta(_retangulo(ea, 2), _retangulo(eb, 2)):
                    avisar("sobreposicao", f"{pa}, {pb}", ea, f"'{pa}' e '{pb}' se sobrepõem.")
        cabecalho = [
            e for e in elementos
            if e.get("frameId") == fid and nome(e).startswith("sec-") and e["width"] > 1 and e["height"] > 1
        ]
        for h in cabecalho:
            for pid, el in conteudo + grupos:
                if _intersecta(_retangulo(h, 1), _retangulo(el, 1)):
                    avisar("sobreposicao", pid, h, f"o cabeçalho da seção invade '{pid}'.")

        # 2) rótulo de seta tocando qualquer peça
        for rot in (e for e in elementos if e.get("frameId") == fid and nome(e).endswith("-rot")):
            for pid, el in conteudo:
                if _intersecta(_retangulo(rot, 1), _retangulo(el, 1)):
                    avisar("rotulo", nome(rot)[:-4], rot, f"o rótulo '{nome(rot)}' toca '{pid}'.")

        # 3 e 4) setas
        for seta in (e for e in elementos if e.get("frameId") == fid and e["type"] == "arrow"):
            if (seta.get("customData") or {}).get("interna"):
                continue
            pts = [(seta["x"] + px, seta["y"] + py) for px, py in seta["points"]]
            ligados = {
                (seta.get(c) or {}).get("elementId") for c in ("startBinding", "endBinding")
            }
            ligados_nomes = {nome(por_id[i]) for i in ligados if i in por_id}
            ponta_a, ponta_b = pts[0], pts[-1]
            if abs(ponta_b[0] - ponta_a[0]) > SALTO_MAX_X or math.hypot(
                ponta_b[0] - ponta_a[0], ponta_b[1] - ponta_a[1]
            ) > SALTO_MAX:
                avisar(
                    "salto", nome(seta), seta,
                    f"a seta '{nome(seta)}' liga nós muito distantes (aproxime os passos)."
                )
            for pid, el in conteudo:
                if nome(el) in ligados_nomes:
                    continue
                ret = _retangulo(el, 4)
                if any(_contem_ponto(_retangulo(e2, 0), *p) for p in (ponta_a, ponta_b) for e2 in [el]):
                    continue
                for (xa, ya), (xb, yb) in zip(pts, pts[1:]):
                    if _segmento_cruza(xa, ya, xb, yb, ret):
                        avisar(
                            "seta-cruza", nome(seta), seta,
                            f"a seta '{nome(seta)}' atravessa '{pid}'."
                        )
                        break

        # 5) texto estourando a caixa (cartão, nota, tabela, código, explicação, novas)
        ordenados = sorted(ids_pecas, key=len, reverse=True)
        for t in (e for e in elementos if e.get("frameId") == fid and e["type"] == "text"):
            n = nome(t)
            if n.endswith("-rot"):
                continue
            if eh_completo and float(t.get("fontSize") or 0) < 16:
                avisar("fonte-pequena", n, t, f"o texto '{n}' usa fonte < 16 ({t.get('fontSize')}).")
            dono = next((pid for pid in ordenados if n.startswith(pid + "-")), None)
            if dono is None and eh_completo and tipos.get(n) == "texto":
                larg_t = span_to_w(float(pecas_roteiro.get(n, {}).get("largura", 2)))
                if t["width"] > larg_t + 2.0:
                    avisar(
                        "texto-estoura",
                        n,
                        t,
                        f"o texto '{n}' passa da largura ({t['width']:.0f} > {larg_t:.0f}): aumente 'largura', quebre em outra peça ou divida o passo.",
                    )
                continue
            if dono is None or tipos.get(dono, "cartao") in ("grupo", "texto"):
                continue
            if tipos.get(dono) in ("mockup", "navegador") and n.endswith("-s"):
                continue  # legenda do mockup fica de propósito abaixo da janela
            caixa = next(e for pid, e in pecas if pid == dono)
            tol = 6.0 if abs(caixa.get("angle", 0)) > 0.001 else 2.0
            if (
                t["x"] < caixa["x"] - tol
                or t["y"] < caixa["y"] - tol
                or t["x"] + t["width"] > caixa["x"] + caixa["width"] + tol
                or t["y"] + t["height"] > caixa["y"] + caixa["height"] + tol
            ):
                if eh_completo:
                    avisar(
                        "texto-estoura",
                        dono,
                        t,
                        f"o texto '{n}' passa da caixa de '{dono}': aumente 'largura', quebre em outra peça ou divida o passo.",
                    )
                else:
                    avisar("texto-estoura", dono, t, f"o texto '{n}' passa da caixa de '{dono}'.")

        # 6) legibilidade por passo e cobertura (só em completo)
        if eh_completo:
            passos_meta = ((molduras.get(fid) or {}).get("customData") or {}).get("lousa", {}).get("passos") or []
            por_passo: dict[int, list[dict[str, Any]]] = {}
            for el in elementos:
                if el.get("frameId") != fid:
                    continue
                n_el = nome(el)
                if n_el.startswith("sec-") or n_el.startswith("titulo"):
                    continue
                p_idx = (el.get("customData") or {}).get("passo")
                if isinstance(p_idx, int):
                    por_passo.setdefault(p_idx, []).append(el)
            for p_idx, els_p in por_passo.items():
                if not els_p:
                    continue
                p_minx, p_miny, p_maxx, p_maxy = _caixa_elementos(els_p)
                pw, ph = p_maxx - p_minx, p_maxy - p_miny
                if pw > 1600.0 or ph > 1000.0:
                    nome_p = str(passos_meta[p_idx].get("nome", p_idx)) if p_idx < len(passos_meta) else str(p_idx)
                    avisar(
                        "passo-grande",
                        nome_p,
                        els_p[0],
                        f"a caixa do passo '{nome_p}' mede {pw:.0f}x{ph:.0f} (> 1600x1000): divida em dois passos.",
                    )

    if eh_completo and roteiro:
        cov = calcular_cobertura(cena, roteiro)
        if cov:
            ref_el = elementos[0] if elementos else {}
            for missing_id in cov["nao_cobertos"]:
                avisar("nao-coberto", missing_id, ref_el, f"item/relação essencial '{missing_id}' não está coberto no quadro.")
            for pid, bad_id in cov["desconhecidos"]:
                avisar("id-desconhecido", pid, ref_el, f"a peça '{pid}' cita '{bad_id}' em 'cobre', mas o id não existe no mapa.")
            for pid in cov["sem_texto"]:
                avisar("cobre-sem-texto", pid, ref_el, f"a peça '{pid}' declara 'cobre' mas não produz texto visível no quadro.")
    return avisos


def extrair_texto_visivel(cena: dict[str, Any]) -> str:
    """Extrai, na ordem de seções e passos, apenas os textos visíveis no quadro."""
    elementos = [e for e in cena["elements"] if not e.get("isDeleted")]
    molduras = sorted(
        (e for e in elementos if e["type"] == "frame"),
        key=lambda f: (f.get("customData") or {}).get("ordem", 0),
    )
    linhas_out: list[str] = []
    for fr in molduras:
        lousa_meta = ((fr.get("customData") or {}).get("lousa") or {})
        passos_meta = lousa_meta.get("passos")
        if lousa_meta.get("modo") == "fluxograma" and isinstance(passos_meta, list):
            for idx_p, meta in enumerate(passos_meta):
                sec = meta.get("secao")
                cab = f"[{sec} > {meta.get('nome', idx_p)}]" if sec else f"[{meta.get('nome', idx_p)}]"
                textos_p = [
                    str(e.get("text") or "").strip()
                    for e in elementos
                    if e.get("frameId") == fr["id"]
                    and e.get("type") == "text"
                    and (e.get("customData") or {}).get("passo") == idx_p
                    and str(e.get("text") or "").strip()
                ]
                if textos_p:
                    linhas_out.append(cab)
                    linhas_out.extend(textos_p)
                    linhas_out.append("")
        else:
            textos_f = [
                str(e.get("text") or "").strip()
                for e in elementos
                if e.get("frameId") == fr["id"]
                and e.get("type") == "text"
                and str(e.get("text") or "").strip()
            ]
            if textos_f:
                linhas_out.append(f"[{fr.get('name', 'Passo')}]")
                linhas_out.extend(textos_f)
                linhas_out.append("")
    return "\n".join(linhas_out).strip()


def formatar_avisos(avisos: list[dict[str, Any]], limite: int = 12) -> str:
    if not avisos:
        return "0 avisos geométricos"
    linhas = [f"{len(avisos)} aviso(s) geométrico(s):"]
    for a in avisos[:limite]:
        onde = f" [passo: {a['passo']}]" if a["passo"] else ""
        linhas.append(f"  - ({a['classe']}) {a['mensagem']}{onde}")
    if len(avisos) > limite:
        linhas.append(f"  ... e mais {len(avisos) - limite}.")
    return "\n".join(linhas)


def main(argv: list[str]) -> int:
    flags = {a for a in argv[1:] if a.startswith("--")}
    args = [a for a in argv[1:] if not a.startswith("--")]
    desconhecidas = flags - {"--strict", "--json-avisos", "--texto"}
    if len(args) != 2 or desconhecidas:
        print(
            "Uso: python scripts/lousa/gerar_aula.py roteiro.json saida.excalidraw "
            "[--strict] [--json-avisos] [--texto]",
            file=sys.stderr,
        )
        return 1

    roteiro_path, saida_path = args
    global PASTA_ROTEIRO
    PASTA_ROTEIRO = os.path.dirname(os.path.abspath(roteiro_path))
    with open(roteiro_path, "r", encoding="utf-8") as f:
        roteiro = json.load(f)

    scene = generate_lesson(roteiro)
    saida_dir = os.path.dirname(saida_path)
    if saida_dir:
        os.makedirs(saida_dir, exist_ok=True)

    with open(saida_path, "w", encoding="utf-8") as f:
        json.dump(scene, f, ensure_ascii=False, indent=1)

    if "--texto" in flags:
        print(extrair_texto_visivel(scene))
        return 0

    avisos = validar_geometria(scene, roteiro)
    if "--json-avisos" in flags:
        print(json.dumps(avisos, ensure_ascii=False, indent=1))
    else:
        n_frames = sum(1 for e in scene["elements"] if e["type"] == "frame")
        n_els = len(scene["elements"]) - n_frames
        print(f"{n_frames} passos, {n_els} elementos -> {saida_path}")
        if padrao_do_roteiro(roteiro) == "completo":
            cov = calcular_cobertura(scene, roteiro)
            if cov:
                print(
                    f"cobertura: {cov['essenciais_cobertos']}/{cov['essenciais_total']} essenciais, "
                    f"{cov['complementares_cobertos']}/{cov['complementares_total']} complementares"
                )
        print(formatar_avisos(avisos))
    return 1 if avisos and "--strict" in flags else 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
