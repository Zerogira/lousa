"""Gera uma aula .excalidraw em lousa escura a partir de um roteiro JSON.

Uso:
    python scripts/lousa/gerar_aula.py roteiro.json saida.excalidraw
"""

from __future__ import annotations

import json
import os
import random
import string
import sys
from typing import Any

W, H, GAP = 1600, 900, 400
GAP_SECAO = 160
FONT = 5  # Excalifont (traço à mão)

CORES = {
    "giz": "#e9ecef",
    "suave": "#868e96",
    "cinza": "#868e96",
    "verde": "#69db7c",
    "amarelo": "#ffd43b",
    "azul": "#4dabf7",
    "vermelho": "#ff8787",
}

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
    ) -> dict[str, Any]:
        lines = content.split("\n") or [""]
        factor = 0.72 if content == content.upper() else 0.55
        w = max(len(line) for line in lines) * size * factor
        h = len(lines) * size * 1.25
        tx = x - w / 2 if align == "center" else x
        el = self.base("text", tx, y, w, h, name, stroke=color)
        el.update(
            {
                "text": content,
                "originalText": content,
                "fontSize": size,
                "fontFamily": FONT,
                "textAlign": align,
                "verticalAlign": "top",
                "containerId": None,
                "autoResize": True,
                "lineHeight": 1.25,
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
    ) -> dict[str, Any]:
        dx, dy = x2 - x1, y2 - y1
        el = self.base(
            "arrow",
            x1,
            y1,
            dx,
            dy,
            name,
            stroke=stroke,
            roundness={"type": 2},
        )
        el.update(
            {
                "points": [[0, 0], [round(dx, 2), round(dy, 2)]],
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


def edge_points(
    src: tuple[float, float, float, float],
    dst: tuple[float, float, float, float],
    gap: float = 14.0,
) -> tuple[float, float, float, float]:
    sx, sy, sw, sh = src
    dx, dy, dw, dh = dst
    scx, scy = sx + sw / 2, sy + sh / 2
    dcx, dcy = dx + dw / 2, dy + dh / 2
    vx, vy = dcx - scx, dcy - scy

    if abs(vx) >= abs(vy):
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
    cor = resolve_cor(peca.get("cor"), "giz")

    if tipo == "cartao":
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
            anchor_names[pid] = f"{pid}-box"

        titulo = str(peca.get("titulo", ""))
        sub = str(peca.get("subtitulo", ""))
        bg = resolve_cor(peca.get("fundo"), "transparent") if peca.get("fundo") else "transparent"
        estilo = ESTILOS.get(str(peca.get("estilo", "solida")).lower(), "solid")

        els = [b.box(f"{pid}-box", x, y, w, h, stroke=cor, bg=bg, style=estilo)]
        if titulo:
            els.append(b.text(f"{pid}-t", titulo, x + w / 2, y + 22, 30, cor, "center"))
        if sub:
            els.append(b.text(f"{pid}-s", sub, x + w / 2, y + 70, 21, CORES["suave"], "center"))
        return els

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
        els = [b.text(pid, conteudo, x, y, size=size, color=cor)]
        anchors[pid] = (x, y, els[0]["width"], els[0]["height"])
        if anchor_names is not None:
            anchor_names[pid] = pid
        if peca.get("subtitulo"):
            sub_y = y + els[0]["height"] + 10
            sub_el = b.text(f"{pid}-sub", str(peca["subtitulo"]), x, sub_y, size=max(18, size - 4), color=CORES["suave"])
            els.append(sub_el)
        return els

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
        src = resolve_endpoint(peca["de"], anchors)
        dst = resolve_endpoint(peca["para"], anchors)
        x1, y1, x2, y2 = edge_points(src, dst)
        arrow_el = b.arrow(pid, x1, y1, x2, y2, stroke=cor)
        if anchor_names is not None:
            de_ref = peca.get("de")
            para_ref = peca.get("para")
            if isinstance(de_ref, str) and de_ref in anchor_names:
                arrow_el["_start_target"] = anchor_names[de_ref]
            if isinstance(para_ref, str) and para_ref in anchor_names:
                arrow_el["_end_target"] = anchor_names[para_ref]
        return [arrow_el]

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
        for el in els:
            el.setdefault("customData", {})["anim"] = dict(anim)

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

    # Sublinhado em degradê: 9 traços seguidos com opacidade caindo de 100% para ~5%
    underline_w = title_el["width"] * 1.4
    underline_y = title_y + title_el["height"] + 6
    segments = 9
    seg_w = underline_w / segments
    lines = [
        b.line(
            f"sec-linha-{i + 1}",
            title_x + i * seg_w,
            underline_y,
            title_x + (i + 1) * seg_w,
            underline_y,
            stroke=CORES["verde"],
            opacity=round(100 - i * (95 / (segments - 1))),
            stroke_width=3,
        )
        for i in range(segments)
    ]
    return [icon_el, num_el, title_el, *lines]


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
    hint = str(cfg.get("rodape") or "→ para começar")

    els: list[dict[str, Any]] = [
        b.text(
            "capa-titulo",
            cover_title,
            W / 2,
            250,
            size=56,
            color=CORES["giz"],
            align="center",
        ),
    ]
    if cover_sub:
        els.append(
            b.text(
                "capa-subtitulo",
                str(cover_sub),
                W / 2,
                345,
                size=24,
                color=CORES["suave"],
                align="center",
            )
        )

    line_w = 520.0
    line_x = (W - line_w) / 2
    line_y = 425.0
    segments = 9
    seg_w = line_w / segments
    for i in range(segments):
        opacity = round(100 - (95 * i) / (segments - 1))
        els.append(
            b.line(
                f"capa-linha-{i + 1}",
                line_x + i * seg_w,
                line_y,
                line_x + (i + 1) * seg_w,
                line_y,
                stroke=CORES["verde"],
                opacity=max(5, opacity),
                stroke_width=4,
            )
        )

    sec_labels = [
        f"{s['icone']}. {s['secao']}"
        for s in secoes
        if s.get("secao") and s.get("passos")
    ]
    if sec_labels:
        els.append(
            b.text(
                "capa-secoes",
                "   ·   ".join(sec_labels),
                W / 2,
                480,
                size=22,
                color=CORES["verde"],
                align="center",
            )
        )

    els.append(
        b.text(
            "capa-dica",
            hint,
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
    hint = str(cfg.get("rodape") or "← para voltar · Home para reiniciar")

    return [
        b.text(
            "fim-titulo",
            closing_title,
            W / 2,
            280,
            size=64,
            color=CORES["verde"],
            align="center",
        ),
        b.text(
            "fim-aula",
            titulo,
            W / 2,
            390,
            size=28,
            color=CORES["giz"],
            align="center",
        ),
        b.text(
            "fim-msg",
            closing_msg,
            W / 2,
            455,
            size=22,
            color=CORES["suave"],
            align="center",
        ),
        b.text(
            "fim-dica",
            hint,
            W / 2,
            760,
            size=18,
            color=CORES["suave"],
            align="center",
        ),
    ]


def generate_lesson(roteiro: dict[str, Any]) -> dict[str, Any]:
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
                if tipo != "seta" and (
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

                if tipo != "seta":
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

                content_els.extend(
                    attach_piece_anim(
                        build_piece(
                            b,
                            peca_resolvida,
                            global_idx * 100 + piece_idx,
                            anchors,
                            anchor_names,
                        ),
                        peca_resolvida,
                    )
                )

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

    frames: list[dict[str, Any]] = []
    elements: list[dict[str, Any]] = []
    moldura_ys = y_das_molduras([s[0] for s in step_states])

    for i, (nome, giz, step_icone, step_anim, step_foco, step_camera, els) in enumerate(step_states):
        fy = moldura_ys[i]
        frame = b.base("frame", 0, fy, W, H, f"frame-{i}", stroke=CORES["giz"])
        frame["id"] = rid(b.rng)
        frame["name"] = f"{i + 1:02d} - {nome}"
        custom_data: dict[str, Any] = {}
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
        if custom_data:
            frame["customData"] = custom_data
        else:
            frame.pop("customData", None)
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
            copy_el["y"] += fy
            copy_el["frameId"] = frame["id"]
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


def main(argv: list[str]) -> int:
    if len(argv) != 3:
        print("Uso: python scripts/lousa/gerar_aula.py roteiro.json saida.excalidraw", file=sys.stderr)
        return 1

    roteiro_path, saida_path = argv[1], argv[2]
    with open(roteiro_path, "r", encoding="utf-8") as f:
        roteiro = json.load(f)

    scene = generate_lesson(roteiro)
    saida_dir = os.path.dirname(saida_path)
    if saida_dir:
        os.makedirs(saida_dir, exist_ok=True)

    with open(saida_path, "w", encoding="utf-8") as f:
        json.dump(scene, f, ensure_ascii=False, indent=1)

    n_frames = sum(1 for e in scene["elements"] if e["type"] == "frame")
    n_els = len(scene["elements"]) - n_frames
    print(f"{n_frames} passos, {n_els} elementos -> {saida_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
