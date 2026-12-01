"""Gera uma aula em lousa: uma moldura por passo, e cada passo repete as
peças anteriores (mesmo nome) e acrescenta as novas, que surgem com fade."""
import json, random, string, sys

random.seed(7)
W, H, GAP = 1600, 900, 400
CHALK, MUTED = "#e9ecef", "#868e96"
GREEN, YELLOW, BLUE, RED = "#69db7c", "#ffd43b", "#4dabf7", "#ff8787"
FONT = 5  # Excalifont (traço à mão)

def rid():
    return "".join(random.choice(string.ascii_letters + string.digits) for _ in range(12))

_seed = [100]
def base(t, x, y, w, h, name, stroke=CHALK, bg="transparent", **kw):
    _seed[0] += 1
    return {
        "type": t, "x": x, "y": y, "width": w, "height": h, "angle": 0,
        "strokeColor": stroke, "backgroundColor": bg, "fillStyle": kw.get("fill", "solid"),
        "strokeWidth": kw.get("sw", 2), "strokeStyle": kw.get("style", "solid"),
        "roughness": 1, "opacity": 100, "groupIds": [], "index": None,
        "roundness": kw.get("roundness"), "seed": _seed[0], "version": 1,
        "versionNonce": _seed[0] * 13, "isDeleted": False, "boundElements": [],
        "updated": 1796100000000, "link": None, "locked": False,
        "customData": {"name": name},
    }

def text(name, s, x, y, size=28, color=CHALK, align="left"):
    lines = s.split("\n")
    w = max(len(l) for l in lines) * size * 0.55
    h = len(lines) * size * 1.25
    if align == "center":
        x -= w / 2
    e = base("text", x, y, w, h, name, stroke=color)
    e.update({"text": s, "originalText": s, "fontSize": size, "fontFamily": FONT,
              "textAlign": align, "verticalAlign": "top", "containerId": None,
              "autoResize": True, "lineHeight": 1.25})
    return e

def box(name, x, y, w, h, stroke=CHALK, bg="transparent", style="solid"):
    return base("rectangle", x, y, w, h, name, stroke=stroke, bg=bg,
                roundness={"type": 3}, style=style)

def arrow(name, x1, y1, x2, y2, stroke=CHALK):
    e = base("arrow", x1, y1, x2 - x1, y2 - y1, name, stroke=stroke, roundness={"type": 2})
    e.update({"points": [[0, 0], [x2 - x1, y2 - y1]], "lastCommittedPoint": None,
              "startBinding": None, "endBinding": None, "startArrowhead": None,
              "endArrowhead": "arrow", "elbowed": False})
    return e

def card(prefix, x, y, w, h, title, sub, color):
    return [box(prefix + "-box", x, y, w, h, stroke=color),
            text(prefix + "-t", title, x + w / 2, y + 22, 30, color, "center"),
            text(prefix + "-s", sub, x + w / 2, y + 70, 21, MUTED, "center")]

# --- conteúdo (fatos das notas do HC Auditor na base) ------------------------
steps = []
def step(name, *new_elements, drop=()):
    prev = steps[-1][1] if steps else []
    kept = [e for e in prev if e["customData"]["name"] not in drop]
    steps.append((name, kept + [e for group in new_elements for e in (group if isinstance(group, list) else [group])]))

title = text("titulo", "HC Auditor: como funciona", 80, 60, 46)
step("A ideia", title,
     text("ideia", "Auditor automático de código e documentação\n(backend FastAPI, frontend React)", 80, 150, 26, MUTED))

y0 = 330
step("Pendência vira job",
     card("pend", 80, y0, 270, 130, "Pendência", "algo mudou\nno repositório", CHALK),
     arrow("a1", 365, y0 + 65, 455, y0 + 65),
     card("job", 470, y0, 270, 130, "Job", "auditoria\nna fila", YELLOW))
step("Regras + IA",
     arrow("a2", 755, y0 + 65, 845, y0 + 65),
     card("ia", 860, y0, 300, 130, "Regras + IA", "Haiku com contexto\n(padrão)", GREEN))
step("Relatório",
     arrow("a3", 1175, y0 + 65, 1265, y0 + 65),
     card("rel", 1280, y0, 240, 130, "Relatório", "tabela por\ncategoria", BLUE))
step("Por que Haiku com contexto",
     box("custo-box", 860, y0 + 190, 300, 150, stroke=GREEN, style="dashed"),
     text("custo", "US$ 0,026 por execução\n3,3 de 12 pontos\n13% de falsos positivos", 880, y0 + 210, 22, CHALK),
     arrow("a4", 1010, y0 + 145, 1010, y0 + 185, GREEN),
     text("custo-nota", "o agêntico acha mais (6,0),\nmas custa o dobro", 1180, y0 + 230, 21, MUTED))
step("Qualidade medida",
     text("q", "madrugada de 21/11: precisão 48% → 73%", 80, y0 + 230, 26, YELLOW),
     text("q2", "falsos positivos 37 → 15", 80, y0 + 275, 22, MUTED))
step("Foco agora",
     box("foco-box", 60, 690, 1480, 90, stroke=RED, style="dashed"),
     text("foco", "Foco: over-engineering. Só conta o que apaga código sem mudar comportamento; o resto vira \"Duvidoso\".", 85, 720, 22, CHALK))

frames, elements = [], []
for i, (name, els) in enumerate(steps):
    fy = i * (H + GAP)
    f = base("frame", 0, fy, W, H, f"frame-{i}")
    f.pop("customData")
    f["id"] = rid()
    f["name"] = f"{i + 1:02d} - {name}"
    frames.append(f)
    for e in els:
        c = json.loads(json.dumps(e))
        c["id"] = rid()
        c["y"] += fy
        c["frameId"] = f["id"]
        elements.append(c)

scene = {"type": "excalidraw", "version": 2, "source": "lousa",
         "elements": frames + elements,
         "appState": {"viewBackgroundColor": "#121417", "theme": "dark", "gridSize": None},
         "files": {}}
json.dump(scene, open(sys.argv[1], "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(len(frames), "passos,", len(elements), "elementos")
