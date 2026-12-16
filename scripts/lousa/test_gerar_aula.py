import json
import os
import tempfile
from pathlib import Path
from gerar_aula import GAP, GAP_SECAO, H, extrair_texto_visivel, generate_lesson, main as cli_main, validar_geometria, y_das_molduras


def test_espaco_entre_secoes_e_menor_que_entre_passos():
    ys = y_das_molduras(
        [
            "Início > Capa",
            "A lousa > Um",
            "A lousa > Dois",
            "Fluxo > Um",
        ]
    )
    entre_passos = ys[2] - ys[1] - H
    entre_secoes = ys[1] - ys[0] - H
    entre_fluxo = ys[3] - ys[2] - H
    assert entre_passos == GAP
    assert entre_secoes == GAP_SECAO
    assert entre_fluxo == GAP_SECAO
    assert entre_secoes < entre_passos
    assert ys[2] > ys[1] > ys[0]


def _aula(pecas, **extra):
    roteiro = {
        "titulo": "Teste",
        "capa": False,
        "encerramento": False,
        "passos": [{"nome": "Um", "pecas": pecas}],
    }
    roteiro.update(extra)
    return generate_lesson(roteiro)


def _por_nome(cena, nome):
    return [
        e
        for e in cena["elements"]
        if (e.get("customData") or {}).get("name") == nome
    ]


def test_cartao_tem_hachura_escura_por_padrao():
    cena = _aula([{"tipo": "cartao", "id": "a", "col": 1, "linha": 1, "titulo": "A", "cor": "verde"}])
    (caixa,) = _por_nome(cena, "a-box")
    assert caixa["fillStyle"] == "hachure"
    assert caixa["roughness"] == 1.8
    assert caixa["backgroundColor"] == "#132419"


def test_cartao_preenchimento_vazio_e_solido():
    cena = _aula(
        [
            {"tipo": "cartao", "id": "v", "col": 1, "linha": 1, "preenchimento": "vazio"},
            {"tipo": "cartao", "id": "s", "col": 2, "linha": 1, "preenchimento": "solido"},
            {"tipo": "cartao", "id": "f", "col": 3, "linha": 1, "fundo": "azul"},
        ]
    )
    assert _por_nome(cena, "v-box")[0]["backgroundColor"] == "transparent"
    assert _por_nome(cena, "s-box")[0]["fillStyle"] == "solid"
    f = _por_nome(cena, "f-box")[0]
    assert f["fillStyle"] == "solid" and f["backgroundColor"] == "#4dabf7"


def test_cartao_icone_e_borda_dupla():
    cena = _aula(
        [
            {
                "tipo": "cartao",
                "id": "a",
                "col": 1,
                "linha": 1,
                "titulo": "Ideia",
                "icone": "💡",
                "borda_dupla": True,
                "roughness": 2.4,
            }
        ]
    )
    assert _por_nome(cena, "a-t")[0]["text"].startswith("💡")
    assert len(_por_nome(cena, "a-box2")) == 1
    assert _por_nome(cena, "a-box")[0]["roughness"] == 2.4


def test_seta_curva_ganha_pontos_intermediarios_e_rotulo():
    cena = _aula(
        [
            {"tipo": "cartao", "id": "a", "col": 1, "linha": 1},
            {"tipo": "cartao", "id": "b", "col": 3, "linha": 2},
            {"tipo": "seta", "id": "s", "de": "a", "para": "b", "curva": "auto", "rotulo": "sim"},
            {"tipo": "seta", "id": "r", "de": "a", "para": "b"},
        ]
    )
    (curva,) = _por_nome(cena, "s")
    (reta,) = _por_nome(cena, "r")
    assert len(curva["points"]) >= 4
    assert len(reta["points"]) == 2
    assert curva["roundness"] == {"type": 2}
    (rot,) = _por_nome(cena, "s-rot")
    assert rot["text"] == "sim"
    # a seta curva termina no mesmo ponto da reta
    assert curva["points"][-1] == reta["points"][-1]


def test_seta_curva_alinhada_fica_reta_no_auto_e_arco_no_suave():
    base = [
        {"tipo": "cartao", "id": "a", "col": 1, "linha": 1},
        {"tipo": "cartao", "id": "b", "col": 3, "linha": 1},
    ]
    auto = _aula(base + [{"tipo": "seta", "id": "s", "de": "a", "para": "b", "curva": "auto"}])
    suave = _aula(base + [{"tipo": "seta", "id": "s", "de": "a", "para": "b", "curva": "suave"}])
    assert len(_por_nome(auto, "s")[0]["points"]) == 2
    assert len(_por_nome(suave, "s")[0]["points"]) == 3


NOVOS = [
    {"tipo": "codigo", "id": "cod", "col": 1, "linha": 1, "largura": 2, "titulo": "app.py", "codigo": "print('oi')\nx = 1"},
    {"tipo": "nota", "id": "nt", "col": 3, "linha": 1, "cor": "menta", "rotulo": "dica", "texto": "Lembrar disto"},
    {"tipo": "postit", "id": "pt", "col": 4, "linha": 1, "cor": "rosa", "aviso": True, "texto": "Cuidado"},
    {
        "tipo": "tabela",
        "id": "tab",
        "col": 1,
        "linha": 2,
        "largura": 2,
        "titulo": "Antes e depois",
        "colunas": [{"titulo": "Antes", "cor": "vermelho"}, {"titulo": "Depois", "cor": "verde"}],
        "linhas": [["lento", "rápido"], ["caro", {"texto": "barato", "cor": "amarelo"}]],
    },
    {"tipo": "tese", "id": "ts", "col": 3, "linha": 2, "largura": 2, "texto": "tudo é fluxo", "subtitulo": "tese"},
    {"tipo": "mockup", "id": "mk", "col": 1, "linha": 3, "largura": 2, "url": "https://exemplo.com", "texto": "página", "legenda": "tela"},
    {"tipo": "navegador", "id": "nv", "col": 3, "linha": 3, "imagem": "foto.png"},
]


def test_seis_componentes_novos_geram_sem_erro_e_tem_ancora_para_setas():
    pecas = list(NOVOS)
    ids = [p["id"] for p in NOVOS]
    for a, b in zip(ids, ids[1:]):
        pecas.append({"tipo": "seta", "id": f"{a}-{b}", "de": a, "para": b})
    cena = _aula(pecas)
    setas = [e for e in cena["elements"] if e["type"] == "arrow"]
    assert len(setas) == len(ids) - 1
    for seta in setas:
        assert seta["startBinding"] is not None
        assert seta["endBinding"] is not None
    for pid in ids:
        assert _por_nome(cena, f"{pid}-box"), pid


def test_componentes_compostos_ficam_agrupados_por_moldura():
    cena = _aula(
        [
            {"tipo": "codigo", "id": "cod", "col": 1, "linha": 1, "codigo": "a"},
            {"tipo": "nota", "id": "nt", "col": 3, "linha": 1, "texto": "x"},
        ]
    )
    cod = _por_nome(cena, "cod-box")[0]
    cod_txt = _por_nome(cena, "cod-txt")[0]
    nt = _por_nome(cena, "nt-box")[0]
    assert cod["groupIds"] and cod["groupIds"] == cod_txt["groupIds"]
    assert cod["groupIds"] != nt["groupIds"]


def test_grupos_nao_se_repetem_entre_molduras():
    roteiro = {
        "titulo": "T",
        "capa": False,
        "encerramento": False,
        "passos": [
            {"nome": "Um", "pecas": [{"tipo": "codigo", "id": "c", "col": 1, "linha": 1, "codigo": "a"}]},
            {"nome": "Dois", "pecas": [{"tipo": "cartao", "id": "k", "col": 3, "linha": 1}]},
        ],
    }
    cena = generate_lesson(roteiro)
    grupos_por_frame = {}
    for e in cena["elements"]:
        if e["type"] != "frame" and e.get("groupIds"):
            grupos_por_frame.setdefault(e["frameId"], set()).update(e["groupIds"])
    assert len(grupos_por_frame) == 2
    a, b = grupos_por_frame.values()
    assert a.isdisjoint(b)


def test_nota_e_inclinada_e_tem_dobra():
    cena = _aula([{"tipo": "nota", "id": "n", "col": 1, "linha": 1, "texto": "oi", "angulo": 0.025}])
    assert _por_nome(cena, "n-box")[0]["angle"] == 0.025
    (dobra,) = _por_nome(cena, "n-dobra")
    assert dobra["type"] == "line" and dobra["polygon"] is True
    assert _por_nome(cena, "n-txt")[0]["strokeColor"] == "#121417"


def test_grupo_envolve_calcula_caixa_e_fica_atras():
    cena = _aula(
        [
            {"tipo": "cartao", "id": "a", "col": 1, "linha": 1},
            {"tipo": "cartao", "id": "b", "col": 2, "linha": 1},
            {"tipo": "grupo", "id": "g", "envolve": ["a", "b"], "titulo": "Bloco", "margem": 30},
        ]
    )
    (g,) = _por_nome(cena, "g-box")
    (a,) = _por_nome(cena, "a-box")
    (b,) = _por_nome(cena, "b-box")
    assert g["strokeStyle"] == "dashed"
    assert g["x"] == a["x"] - 30
    assert g["x"] + g["width"] == b["x"] + b["width"] + 30
    ordem = [e["customData"]["name"] for e in cena["elements"] if e["type"] != "frame"]
    assert ordem.index("g-box") < ordem.index("a-box")


def test_grupo_com_peca_desconhecida_da_erro_claro():
    try:
        _aula([{"tipo": "grupo", "id": "g", "envolve": ["nada"]}])
    except ValueError as e:
        assert "nada" in str(e)
    else:
        raise AssertionError("era esperado ValueError")


def test_preenchimento_invalido_da_erro_claro():
    try:
        _aula([{"tipo": "cartao", "id": "a", "col": 1, "linha": 1, "preenchimento": "xis"}])
    except ValueError as e:
        assert "preenchimento" in str(e)
    else:
        raise AssertionError("era esperado ValueError")


def _fluxo():
    return {
        "titulo": "Fluxo",
        "modo": "fluxograma",
        "secoes": [
            {
                "secao": "Pipeline",
                "icone": "1",
                "passos": [
                    {
                        "nome": "Entrada",
                        "pecas": [
                            {"tipo": "cartao", "id": "a", "titulo": "A", "cor": "verde"},
                            {"tipo": "cartao", "id": "b", "titulo": "B", "clique_expande": True},
                        ],
                    },
                    {
                        "nome": "Processo",
                        "camera": {"x": 0, "y": 0, "width": 1600, "height": 900},
                        "pecas": [
                            {"tipo": "codigo", "id": "cod", "linha": 2, "col": 1, "codigo": "x = 1"},
                            {"tipo": "seta", "id": "ab", "de": "a", "para": "cod", "rotulo": "vai"},
                            {"tipo": "grupo", "id": "g", "envolve": ["cod"], "titulo": "Bloco"},
                        ],
                    },
                ],
            },
            {
                "secao": "Saída",
                "icone": "2",
                "passos": [
                    {"nome": "Fim", "pecas": [{"tipo": "nota", "id": "n", "texto": "ok"}]},
                ],
            },
        ],
    }


def _sem_moldura(cena):
    return [e for e in cena["elements"] if e["type"] != "frame"]


def test_fluxograma_gera_uma_moldura_raiz_e_pecas_unicas():
    cena = generate_lesson(_fluxo())
    molduras = [e for e in cena["elements"] if e["type"] == "frame"]
    assert len(molduras) == 1
    lousa = molduras[0]["customData"]["lousa"]
    assert lousa["modo"] == "fluxograma"
    nomes_passos = [(p.get("secao"), p["nome"]) for p in lousa["passos"]]
    assert nomes_passos == [
        ("Início", "Capa"),
        ("Pipeline", "Entrada"),
        ("Pipeline", "Processo"),
        ("Saída", "Fim"),
        ("Encerramento", "Fim"),
    ]
    nomes = [e["customData"]["name"] for e in _sem_moldura(cena)]
    assert len(nomes) == len(set(nomes)), "cada peça deve existir uma única vez"
    ids = [e["id"] for e in cena["elements"]]
    assert len(ids) == len(set(ids))
    assert all(e["frameId"] == molduras[0]["id"] for e in _sem_moldura(cena))


def test_fluxograma_passo_coerente_com_a_ordem_dos_passos():
    cena = generate_lesson(_fluxo())
    por_nome = {e["customData"]["name"]: e for e in _sem_moldura(cena)}
    assert por_nome["capa-titulo"]["customData"]["passo"] == 0
    assert por_nome["a-box"]["customData"]["passo"] == 1
    assert por_nome["b-box"]["customData"]["passo"] == 1
    assert por_nome["cod-box"]["customData"]["passo"] == 2
    assert por_nome["ab"]["customData"]["passo"] == 2
    assert por_nome["ab-rot"]["customData"]["passo"] == 2
    assert por_nome["g-box"]["customData"]["passo"] == 2
    assert por_nome["n-box"]["customData"]["passo"] == 3
    assert por_nome["fim-titulo"]["customData"]["passo"] == 4
    # cabeçalho da seção entra junto com o primeiro passo dela
    assert por_nome["sec-titulo@0"]["customData"]["passo"] == 1
    assert por_nome["sec-titulo@1"]["customData"]["passo"] == 3
    passos = {e["customData"]["passo"] for e in _sem_moldura(cena)}
    assert passos == {0, 1, 2, 3, 4}


def test_fluxograma_nao_sobrepoe_pecas_de_passos_diferentes():
    cena = generate_lesson(_fluxo())
    caixas = [
        e
        for e in _sem_moldura(cena)
        if e["customData"]["name"].endswith("-box") and not e["customData"]["name"].startswith("g-")
    ]
    for i, a in enumerate(caixas):
        for b in caixas[i + 1 :]:
            separados = (
                a["x"] + a["width"] <= b["x"]
                or b["x"] + b["width"] <= a["x"]
                or a["y"] + a["height"] <= b["y"]
                or b["y"] + b["height"] <= a["y"]
            )
            assert separados, (a["customData"]["name"], b["customData"]["name"])


def test_fluxograma_seta_liga_pecas_de_passos_diferentes_com_curva_e_rotulo():
    cena = generate_lesson(_fluxo())
    por_nome = {e["customData"]["name"]: e for e in _sem_moldura(cena)}
    seta = por_nome["ab"]
    assert seta["startBinding"]["elementId"] == por_nome["a-box"]["id"]
    assert seta["endBinding"]["elementId"] == por_nome["cod-box"]["id"]
    assert len(seta["points"]) >= 3  # curva "auto" por padrão no fluxograma
    assert por_nome["ab-rot"]["text"] == "vai"


def test_fluxograma_grupo_fica_atras_e_cliqueExpande_marca_as_pecas():
    cena = generate_lesson(_fluxo())
    ordem = [e["customData"]["name"] for e in _sem_moldura(cena)]
    assert ordem[0] == "g-box"
    por_nome = {e["customData"]["name"]: e for e in _sem_moldura(cena)}
    assert por_nome["b-box"]["customData"]["cliqueExpande"] is True
    assert "cliqueExpande" not in por_nome["a-box"]["customData"]


def test_fluxograma_camera_explicita_vira_coordenada_da_moldura():
    cena = generate_lesson(_fluxo())
    moldura = next(e for e in cena["elements"] if e["type"] == "frame")
    cam = moldura["customData"]["lousa"]["passos"][2]["camera"]
    por_nome = {e["customData"]["name"]: e for e in _sem_moldura(cena)}
    # a célula do passo 2 é a do `cod`: a câmera parte do canto da célula
    assert cam["width"] == 1600 and cam["height"] == 900
    assert cam["x"] <= por_nome["cod-box"]["x"] - moldura["x"]


def test_fluxograma_peca_repetida_e_erro_claro():
    roteiro = _fluxo()
    roteiro["secoes"][1]["passos"][0]["pecas"].append(
        {"tipo": "cartao", "id": "a", "titulo": "outra"}
    )
    try:
        generate_lesson(roteiro)
    except ValueError as e:
        assert "'a'" in str(e)
    else:
        raise AssertionError("era esperado ValueError")


def test_fluxograma_nao_aceita_remover_nem_excesso_de_pecas():
    roteiro = _fluxo()
    roteiro["secoes"][0]["passos"][0]["remover"] = ["a"]
    try:
        generate_lesson(roteiro)
    except ValueError as e:
        assert "remover" in str(e)
    else:
        raise AssertionError("era esperado ValueError")

    cheio = _fluxo()
    cheio["secoes"][0]["passos"][0]["pecas"] = [
        {"tipo": "cartao", "id": f"c{i}"} for i in range(13)
    ]
    try:
        generate_lesson(cheio)
    except ValueError as e:
        assert "peças demais" in str(e)
    else:
        raise AssertionError("era esperado ValueError")


def test_modo_invalido_da_erro():
    try:
        generate_lesson({"titulo": "T", "modo": "xis", "passos": [{"nome": "a"}]})
    except ValueError as e:
        assert "modo" in str(e)
    else:
        raise AssertionError("era esperado ValueError")


def test_material_e_tema_vao_para_a_primeira_moldura():
    cena = _aula([{"tipo": "cartao", "id": "a", "col": 1, "linha": 1}], material=["https://exemplo.com/a"], tema="readme", capa=True)
    molduras = [e for e in cena["elements"] if e["type"] == "frame"]
    assert molduras[0]["customData"]["lousa"] == {
        "material": ["https://exemplo.com/a"],
        "tema": "readme",
    }
    assert "lousa" not in molduras[1]["customData"]
    cena_fluxo = generate_lesson({**_fluxo(), "material": "https://exemplo.com/b", "tema": "estudio"})
    raiz = next(e for e in cena_fluxo["elements"] if e["type"] == "frame")
    assert raiz["customData"]["lousa"]["material"] == "https://exemplo.com/b"
    assert raiz["customData"]["lousa"]["tema"] == "estudio"
    assert raiz["customData"]["lousa"]["modo"] == "fluxograma"


def test_tema_invalido_da_erro():
    try:
        _aula([{"tipo": "cartao", "id": "a", "col": 1, "linha": 1}], tema="neon")
    except ValueError as e:
        assert "tema" in str(e)
    else:
        raise AssertionError("era esperado ValueError")


def _caixa_pecas(cena, nomes):
    els = [e for e in cena["elements"] if e.get("customData", {}).get("name") in nomes]
    assert els, nomes
    return (
        min(e["x"] for e in els),
        min(e["y"] for e in els),
        max(e["x"] + e["width"] for e in els),
        max(e["y"] + e["height"] for e in els),
    )


def _fluxo_longo(**extra):
    secoes = []
    for s in range(4):
        passos = []
        for p in range(3):
            passos.append(
                {
                    "nome": f"P{s}{p}",
                    "pecas": [
                        {"tipo": "cartao", "id": f"c{s}{p}a", "col": 1, "linha": 1, "titulo": "A"},
                        {"tipo": "cartao", "id": f"c{s}{p}b", "col": 2, "linha": 1, "titulo": "B"},
                    ],
                }
            )
        secoes.append({"secao": f"S{s}", "icone": str(s + 1), "passos": passos})
    return {"titulo": "Longo", "modo": "fluxograma", "secoes": secoes, **extra}


def test_compacto_e_bem_menor_que_o_grid_amplo_e_sem_vaos_grandes():
    compacto = generate_lesson(_fluxo_longo())
    amplo = generate_lesson(_fluxo_longo(densidade="amplo"))
    fc = next(e for e in compacto["elements"] if e["type"] == "frame")
    fa = next(e for e in amplo["elements"] if e["type"] == "frame")
    assert fc["width"] * fc["height"] < 0.25 * fa["width"] * fa["height"]
    assert fc["width"] < 2400
    # vão entre seções consecutivas <= 180 px
    caixas = []
    for s in range(4):
        nomes = {f"c{s}{p}{l}-box" for p in range(3) for l in "ab"}
        caixas.append(_caixa_pecas(compacto, nomes))
    topos = [
        min(e["y"] for e in compacto["elements"] if str(e["customData"].get("name", "")).endswith(f"@{s}"))
        for s in range(4)
    ]
    for a, topo in zip(caixas, topos[1:]):
        assert 100 <= topo - a[3] <= 180  # ~120 px entre o fim de uma seção e o cabeçalho da próxima


def test_densidade_invalida_da_erro():
    try:
        generate_lesson(_fluxo_longo(densidade="gigante"))
    except ValueError as e:
        assert "densidade" in str(e)
    else:
        raise AssertionError("era esperado ValueError")


def test_ao_lado_de_cola_a_ala_na_peca_alvo():
    r = {
        "titulo": "Ala",
        "modo": "fluxograma",
        "capa": False,
        "encerramento": False,
        "secoes": [
            {
                "secao": "S",
                "passos": [
                    {"nome": "Base", "pecas": [{"tipo": "cartao", "id": "api", "col": 1, "linha": 1, "titulo": "API"}]},
                    {
                        "nome": "Ala",
                        "ao_lado_de": "api",
                        "lado": "direita",
                        "pecas": [{"tipo": "nota", "id": "nt", "col": 1, "linha": 1, "texto": "x"}],
                    },
                ],
            }
        ],
    }
    cena = generate_lesson(r)
    api = _caixa_pecas(cena, {"api-box"})
    nt = _caixa_pecas(cena, {"nt-box"})
    assert 80 <= nt[0] - api[2] <= 100
    assert abs(nt[1] - api[1]) < 40


def test_grupo_envolve_pecas_de_dois_passos_e_cabecalho_nao_colide():
    r = {
        "titulo": "G",
        "modo": "fluxograma",
        "secoes": [
            {
                "secao": "S",
                "passos": [
                    {"nome": "um", "pecas": [{"tipo": "cartao", "id": "a", "col": 1, "linha": 1, "titulo": "A"}]},
                    {
                        "nome": "dois",
                        "pecas": [
                            {"tipo": "cartao", "id": "b", "col": 1, "linha": 1, "titulo": "B"},
                            {"tipo": "grupo", "id": "g", "envolve": ["a", "b"], "titulo": "Juntos"},
                        ],
                    },
                ],
            }
        ],
    }
    cena = generate_lesson(r)
    g = _caixa_pecas(cena, {"g-box"})
    a = _caixa_pecas(cena, {"a-box"})
    b = _caixa_pecas(cena, {"b-box"})
    assert g[0] < min(a[0], b[0]) and g[2] > max(a[2], b[2])
    assert g[1] < a[1] and g[3] > b[3]
    box = next(e for e in cena["elements"] if e["customData"].get("name") == "g-box")
    passo_a = next(e for e in cena["elements"] if e["customData"].get("name") == "a-box")["customData"]["passo"]
    assert box["customData"]["passo"] == passo_a
    # cabeçalho da seção (primeira) não invade o grupo
    cab = [e for e in cena["elements"] if str(e["customData"].get("name", "")).endswith("@0")]
    assert cab and max(e["y"] + e["height"] for e in cab) < g[1]


def test_capa_ligada_nao_repete_titulo_gigante_e_capa_false_nao_deixa_buraco():
    r = _fluxo()
    cena = generate_lesson(r)
    nomes = {e["customData"].get("name") for e in cena["elements"] if e["type"] != "frame"}
    assert "titulo@0" not in nomes
    cena2 = generate_lesson({**r, "capa": False, "encerramento": False})
    nomes2 = {e["customData"].get("name") for e in cena2["elements"] if e["type"] != "frame"}
    assert "titulo@0" in nomes2
    fr = next(e for e in cena2["elements"] if e["type"] == "frame")
    assert fr["y"] > -400


def _el(cena, nome):
    return next(e for e in cena["elements"] if e.get("customData", {}).get("name") == nome)


def test_cartao_pill_fica_baixo_e_largura_segue_o_texto():
    cena = _aula([{"tipo": "cartao", "id": "p", "col": 1, "linha": 1, "titulo": "Gemini", "variante": "pill"}])
    box = _el(cena, "p-box")
    assert 56 <= box["height"] <= 68
    assert 130 <= box["width"] <= 260


def test_variante_invalida_da_erro():
    try:
        _aula([{"tipo": "cartao", "id": "p", "col": 1, "linha": 1, "variante": "gigante"}])
    except ValueError as e:
        assert "variante" in str(e)
    else:
        raise AssertionError("era esperado ValueError")


def test_titulo_longo_nao_vaza_do_cartao_largura_1():
    titulo = "Autenticação por token rotativo"
    cena = _aula([{"tipo": "cartao", "id": "c", "col": 1, "linha": 1, "titulo": titulo, "subtitulo": "x"}])
    box = _el(cena, "c-box")
    t = _el(cena, "c-t")
    assert t["width"] <= box["width"] - 30
    assert t["x"] >= box["x"] and t["x"] + t["width"] <= box["x"] + box["width"]
    assert t["y"] + t["height"] <= box["y"] + box["height"]


def test_rotulo_de_seta_cabe_no_vao_curto():
    cena = _aula(
        [
            {"tipo": "cartao", "id": "a", "col": 1, "linha": 1, "titulo": "A"},
            {"tipo": "cartao", "id": "b", "col": 2, "linha": 1, "titulo": "B"},
            {"tipo": "seta", "id": "ab", "de": "a", "para": "b", "rotulo": "libera transporte agora"},
        ]
    )
    rot = _el(cena, "ab-rot")
    a, b = _el(cena, "a-box"), _el(cena, "b-box")
    vao = b["x"] - (a["x"] + a["width"])
    assert rot["width"] <= vao + 40  # dentro do vão (com a folga das pontas da seta)
    assert rot["fontSize"] < 20


def test_postit_com_4_linhas_cresce_e_rotulo_nao_encosta_na_borda():
    cena = _aula([{"tipo": "nota", "id": "n", "col": 1, "linha": 1, "rotulo": "dica", "texto": "um\ndois\ntres\nquatro"}])
    box = _el(cena, "n-box")
    txt = _el(cena, "n-txt")
    assert box["height"] >= 4 * 22 * 1.25 + 50
    assert txt["y"] + txt["height"] <= box["y"] + box["height"]


def test_seta_auto_desvia_de_cartao_intermediario():
    cena = _aula(
        [
            {"tipo": "cartao", "id": "a", "col": 1, "linha": 1, "titulo": "A"},
            {"tipo": "cartao", "id": "meio", "col": 2, "linha": 1, "titulo": "M"},
            {"tipo": "cartao", "id": "c", "col": 3, "linha": 1, "titulo": "C"},
            {"tipo": "seta", "id": "ac", "de": "a", "para": "c", "curva": "auto"},
            {"tipo": "seta", "id": "ab", "de": "a", "para": "meio", "curva": "auto"},
        ]
    )
    ac = _el(cena, "ac")
    assert len(ac["points"]) == 4 and abs(ac["points"][1][1]) > 20
    ab = _el(cena, "ab")
    assert len(ab["points"]) == 2  # sem obstáculo, continua reta


def test_curva_cima_e_baixo_forcam_arco():
    for modo, sinal in (("cima", -1), ("baixo", 1)):
        cena = _aula(
            [
                {"tipo": "cartao", "id": "a", "col": 1, "linha": 1, "titulo": "A"},
                {"tipo": "cartao", "id": "b", "col": 3, "linha": 1, "titulo": "B"},
                {"tipo": "seta", "id": "ab", "de": "a", "para": "b", "curva": modo},
            ]
        )
        pts = _el(cena, "ab")["points"]
        assert pts[1][1] * sinal > 20


def test_leque_distribui_filhos_centrados_abaixo_do_hub():
    r = {
        "titulo": "L",
        "modo": "fluxograma",
        "capa": False,
        "encerramento": False,
        "secoes": [
            {
                "secao": "S",
                "passos": [
                    {
                        "nome": "um",
                        "pecas": [
                            {"tipo": "cartao", "id": "hub", "col": 2, "linha": 1, "titulo": "Hub"},
                            {"tipo": "leque", "id": "f", "de": "hub", "itens": ["A", "B", "C", "D", "E"]},
                        ],
                    }
                ],
            }
        ],
    }
    cena = generate_lesson(r)
    hub = _el(cena, "hub-box")
    filhos = [_el(cena, f"f-{k}-box") for k in range(1, 6)]
    assert all(f["y"] > hub["y"] + hub["height"] + 60 for f in filhos)
    cx = (min(f["x"] for f in filhos) + max(f["x"] + f["width"] for f in filhos)) / 2
    assert abs(cx - (hub["x"] + hub["width"] / 2)) < 2
    assert sum(1 for e in cena["elements"] if e["type"] == "arrow") == 5


def _classes(avisos):
    return {a["classe"] for a in avisos}


def test_validador_roteiro_limpo_tem_zero_avisos():
    pecas = [
        {"tipo": "cartao", "id": "a", "col": 1, "linha": 1, "titulo": "A"},
        {"tipo": "cartao", "id": "b", "col": 3, "linha": 1, "titulo": "B"},
        {"tipo": "seta", "id": "ab", "de": "a", "para": "b", "rotulo": "vai"},
    ]
    assert validar_geometria(_aula(pecas)) == []


def test_validador_sobreposicao():
    cena = _aula(
        [
            {"tipo": "cartao", "id": "a", "col": 1, "linha": 1, "titulo": "A"},
            {"tipo": "cartao", "id": "b", "col": 1, "linha": 1, "titulo": "B"},
        ]
    )
    assert "sobreposicao" in _classes(validar_geometria(cena))


def test_validador_sobreposicao_com_peca_texto():
    r = {
        "titulo": "T",
        "modo": "fluxograma",
        "secoes": [
            {
                "secao": "S",
                "passos": [
                    {
                        "nome": "um",
                        "pecas": [
                            {"tipo": "texto", "id": "tx", "col": 1, "linha": 1, "largura": 2, "texto": "Linha solta no quadro"},
                            {"tipo": "cartao", "id": "c", "col": 1, "linha": 1, "titulo": "Em cima do texto"},
                        ],
                    }
                ],
            }
        ],
    }
    cena = generate_lesson(r)
    assert "sobreposicao" in _classes(validar_geometria(cena, r))


def test_cartao_cresce_dinamicamente_e_subtitulo_legivel():
    cena = _aula(
        [
            {
                "tipo": "cartao",
                "id": "c",
                "col": 1,
                "linha": 1,
                "largura": 1,
                "titulo": "LOG_IMPRESSAO_ETIQUETA_COMPLETO",
                "subtitulo": "Grava usuario e impressora",
            }
        ]
    )
    box = _el(cena, "c-box")
    tit = _el(cena, "c-t")
    sub = _el(cena, "c-s")
    assert box["width"] >= tit["width"] + 40
    assert sub["strokeColor"] == "#dce3ec"


def test_seta_curva_monotonica_sem_laco():
    cena = _aula(
        [
            {"tipo": "cartao", "id": "a", "col": 1, "linha": 1, "titulo": "A"},
            {"tipo": "cartao", "id": "b", "col": 3, "linha": 2, "titulo": "B"},
            {"tipo": "seta", "id": "ab", "de": "a", "para": "b", "curva": "auto"},
        ]
    )
    pts = _el(cena, "ab")["points"]
    ys = [p[1] for p in pts]
    assert ys == sorted(ys) and len(pts) >= 5


def test_tabela_cabecalho_destacado_e_divisorias_verticais():
    with tempfile.TemporaryDirectory() as d:
        roteiro = _com_completo(
            {
                "titulo": "Tab",
                "capa": False,
                "encerramento": False,
                "secoes": [
                    {
                        "secao": "Um",
                        "passos": [
                            {
                                "nome": "Um",
                                "pecas": [
                                    {
                                        "tipo": "tabela",
                                        "id": "tb",
                                        "col": 1,
                                        "linha": 1,
                                        "largura": 2,
                                        "cor": "azul",
                                        "titulo": "Comparativo",
                                        "colunas": ["Coluna A", "Coluna B"],
                                        "linhas": [["REMOTE_ADDRESS_LONGO", "OK"]],
                                        "cobre": ["k1"],
                                    }
                                ],
                            }
                        ],
                    }
                ],
            },
            d,
        )
        cena = generate_lesson(roteiro)
    assert _el(cena, "tb-cab-bg")["type"] == "rectangle"
    assert _el(cena, "tb-v-1")["type"] == "line"
    assert _el(cena, "tb-h-0")["strokeColor"] != _el(cena, "tb-c-0-0")["strokeColor"]


def test_conclusao_banner_retangular_sem_oval():
    cena = _aula(
        [
            {
                "tipo": "conclusao",
                "id": "fim",
                "col": 1,
                "linha": 1,
                "largura": 3,
                "cor": "verde",
                "rotulo": "REGRA DE BOLSO",
                "texto": "REMWEB = gráfico + IP",
                "subtitulo": "DBAMV = térmico + usuário MV",
            }
        ]
    )
    assert _el(cena, "fim-box")["type"] == "rectangle"
    assert _el(cena, "fim-faixa")["type"] == "rectangle"
    assert _el(cena, "fim-faixa")["x"] > _el(cena, "fim-box")["x"]
    assert _el(cena, "fim-tit")["text"] == "Conclusão"
    assert _el(cena, "fim-tag")["text"] == "REGRA DE BOLSO"
    assert _el(cena, "fim-s")["strokeColor"] == "#dce3ec"


def test_capa_trilha_limpa_com_cores_unicas_e_subtitulo_abaixo():
    r = {
        "titulo": "Linha Um\nLinha Dois",
        "subtitulo": "Subtítulo abaixo",
        "capa": True,
        "encerramento": False,
        "secoes": [
            {"secao": "Sec A", "icone": "1", "passos": [{"nome": "P1", "pecas": [{"tipo": "cartao", "id": "a", "col": 1, "linha": 1, "titulo": "A"}]}]},
            {"secao": "Sec B", "icone": "2", "passos": [{"nome": "P2", "pecas": [{"tipo": "cartao", "id": "b", "col": 1, "linha": 1, "titulo": "B"}]}]},
        ],
    }
    cena = generate_lesson(r)
    tit = _el(cena, "capa-titulo")
    sub = _el(cena, "capa-subtitulo")
    assert sub["y"] > tit["y"] + tit["height"]
    b1 = _el(cena, "capa-secao-1-badge")
    b2 = _el(cena, "capa-secao-2-badge")
    assert b1["backgroundColor"] != b2["backgroundColor"]


def test_validador_rotulo_que_toca_cartao():
    cena = _aula(
        [
            {"tipo": "cartao", "id": "a", "col": 1, "linha": 1, "titulo": "A"},
            {"tipo": "cartao", "id": "b", "col": 2, "linha": 1, "titulo": "B"},
            {"tipo": "seta", "id": "ab", "de": "a", "para": "b", "rotulo": "supercalifragilisticexpialidoso"},
        ]
    )
    assert "rotulo" in _classes(validar_geometria(cena))


def test_validador_seta_que_cruza_peca_intermediaria():
    cena = _aula(
        [
            {"tipo": "cartao", "id": "a", "col": 1, "linha": 1, "titulo": "A"},
            {"tipo": "cartao", "id": "meio", "col": 2, "linha": 1, "titulo": "M"},
            {"tipo": "cartao", "id": "c", "col": 3, "linha": 1, "titulo": "C"},
            {"tipo": "seta", "id": "ac", "de": "a", "para": "c", "curva": False},
        ]
    )
    avisos = validar_geometria(cena)
    assert "seta-cruza" in _classes(avisos)
    ok = _aula(
        [
            {"tipo": "cartao", "id": "a", "col": 1, "linha": 1, "titulo": "A"},
            {"tipo": "cartao", "id": "meio", "col": 2, "linha": 1, "titulo": "M"},
            {"tipo": "cartao", "id": "c", "col": 3, "linha": 1, "titulo": "C"},
            {"tipo": "seta", "id": "ac", "de": "a", "para": "c", "curva": "auto"},
        ]
    )
    assert "seta-cruza" not in _classes(validar_geometria(ok))


def test_validador_salto_excessivo_entre_nos():
    cena = _aula(
        [
            {"tipo": "cartao", "id": "a", "col": 1, "linha": 1, "titulo": "A"},
            {"tipo": "cartao", "id": "b", "col": 2, "linha": 1, "titulo": "B"},
            {"tipo": "seta", "id": "ab", "de": "a", "para": "b"},
        ]
    )
    seta = _el(cena, "ab")
    seta["points"][-1][0] += 2500
    assert "salto" in _classes(validar_geometria(cena))


def test_validador_texto_que_estoura_a_caixa():
    cena = _aula([{"tipo": "cartao", "id": "a", "col": 1, "linha": 1, "titulo": "A"}])
    _el(cena, "a-t")["width"] = 900
    assert "texto-estoura" in _classes(validar_geometria(cena))


def test_validador_cabecalho_invadindo_grupo():
    r = {
        "titulo": "G",
        "modo": "fluxograma",
        "secoes": [
            {
                "secao": "S",
                "passos": [
                    {
                        "nome": "um",
                        "pecas": [
                            {"tipo": "cartao", "id": "a", "col": 1, "linha": 1, "titulo": "A"},
                            {"tipo": "grupo", "id": "g", "envolve": ["a"], "titulo": "G"},
                        ],
                    }
                ],
            }
        ],
    }
    cena = generate_lesson(r)
    assert validar_geometria(cena, r) == []
    cab = next(e for e in cena["elements"] if e["customData"].get("name", "").startswith("sec-titulo"))
    g = _el(cena, "g-box")
    cab["y"] = g["y"] + 5
    assert "sobreposicao" in _classes(validar_geometria(cena, r))


def test_pulso_so_na_forma_principal_da_peca():
    cena = _aula([{"tipo": "tese", "id": "t", "col": 1, "linha": 1, "texto": "oi", "pulso": True, "entrada": "fade"}])
    box = _el(cena, "t-box")
    assert box["customData"]["anim"]["pulso"] is True
    outros = [e for e in cena["elements"] if e.get("customData", {}).get("name", "").startswith("t-") and e is not box]
    assert outros
    for e in outros:
        anim = e["customData"].get("anim", {})
        assert "pulso" not in anim
        assert anim.get("entrada") == "fade"


def test_clique_expande_ganha_seta_de_pista_visual_e_continua_clicavel():
    cena = generate_lesson(_fluxo())
    ir = [e for e in cena["elements"] if e.get("customData", {}).get("name") == "b-ir"]
    assert len(ir) == 1
    assert ir[0]["text"] == "»"
    assert ir[0]["customData"]["cliqueExpande"] is True
    box = _el(cena, "b-box")
    assert box["x"] <= ir[0]["x"] and ir[0]["x"] + ir[0]["width"] <= box["x"] + box["width"]


def test_leque_setas_saem_do_mesmo_ponto_em_curva_densa_sem_laco():
    cena = _aula(
        [
            {"tipo": "cartao", "id": "hub", "col": 2, "linha": 1, "titulo": "Hub"},
            {"tipo": "leque", "id": "f", "de": "hub", "itens": ["A", "B", "C", "D", "E", "F"]},
        ]
    )
    setas = [e for e in cena["elements"] if e["type"] == "arrow"]
    assert len(setas) == 6
    origens = {(e["x"], e["y"]) for e in setas}
    assert len(origens) == 1
    for e in setas:
        pts = e["points"]
        ys = [p[1] for p in pts]
        assert ys == sorted(ys), "a seta nunca volta para cima (sem laço)"
        if len(pts) > 2:
            # chega na vertical: os últimos pontos têm o mesmo x
            assert abs(pts[-1][0] - pts[-2][0]) <= 0.03 * abs(pts[-1][0]) + 1


def test_cor_branco_neutro_e_fundo_colorido_em_hachura():
    cena = _aula(
        [
            {"tipo": "cartao", "id": "n", "col": 1, "linha": 1, "titulo": "Neutro", "cor": "branco", "preenchimento": "vazio"},
            {"tipo": "cartao", "id": "h", "col": 2, "linha": 1, "titulo": "Hachura", "cor": "branco", "fundo": "verde", "preenchimento": "hachura"},
        ]
    )
    n = _el(cena, "n-box")
    h = _el(cena, "h-box")
    assert n["strokeColor"] == "#e9ecef" and n["backgroundColor"] == "transparent"
    assert h["strokeColor"] == "#e9ecef"
    assert h["fillStyle"] == "hachure"
    assert h["backgroundColor"] == "#132419"  # tom escuro e sutil do verde, não o verde vivo


def test_logo_embute_imagem_no_cartao_e_em_files():
    import os, tempfile, base64
    png = base64.b64decode(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="
    )
    with tempfile.TemporaryDirectory() as d:
        caminho = os.path.join(d, "x.png")
        with open(caminho, "wb") as f:
            f.write(png)
        cena = _aula([{"tipo": "cartao", "id": "g", "col": 1, "linha": 1, "titulo": "Gemini", "logo": caminho}])
    img = _el(cena, "g-logo")
    assert img["type"] == "image" and img["fileId"] in cena["files"]
    assert cena["files"][img["fileId"]]["dataURL"].startswith("data:image/png;base64,")
    box = _el(cena, "g-box")
    assert box["x"] <= img["x"] and img["x"] + img["width"] <= box["x"] + box["width"]
    txt = _el(cena, "g-t")
    assert txt["x"] >= img["x"] + img["width"]  # texto à direita do logo
    # outra aula não herda arquivos
    assert _aula([{"tipo": "cartao", "id": "z", "col": 1, "linha": 1, "titulo": "Z"}])["files"] == {}


def test_logo_inexistente_da_erro_claro():
    try:
        _aula([{"tipo": "cartao", "id": "g", "col": 1, "linha": 1, "titulo": "G", "logo": "nao-existe.png"}])
    except ValueError as e:
        assert "nao-existe.png" in str(e)
    else:
        raise AssertionError("deveria falhar")


def _com_completo(roteiro_dict, tmpdir):
    mapa_p = Path(tmpdir) / "m.mapa.json"
    mat_p = Path(tmpdir) / "m.md"
    mapa_p.write_text(
        json.dumps(
            {
                "assunto": "Teste",
                "pergunta_focal": "Como funciona?",
                "objetivo": {"verbo": "entender", "texto": "Teste"},
                "publico": "Devs",
                "conhecimento_previo": [],
                "fontes": [],
                "itens": [{"id": "k1", "tipo": "conceito", "prioridade": "essencial", "texto": "Conceito 1"}],
                "relacoes": [],
                "regioes": [],
                "checagem": [],
            }
        ),
        encoding="utf-8",
    )
    mat_p.write_text("# Material\nTexto de apoio completo.", encoding="utf-8")
    r = dict(roteiro_dict)
    r.setdefault("modo", "fluxograma")
    r.setdefault("densidade", "compacto")
    r["padrao"] = "completo"
    r["mapa"] = str(mapa_p)
    r["material_arquivo"] = str(mat_p)
    return r


def test_quebra_automatica_em_padrao_completo():
    longo = " ".join(["explicacao"] * 28)  # > 300 caracteres
    assert len(longo) > 300
    with tempfile.TemporaryDirectory() as d:
        roteiro = _com_completo(
            {
                "titulo": "Teste",
                "capa": False,
                "encerramento": False,
                "secoes": [
                    {
                        "secao": "Um",
                        "passos": [
                            {
                                "nome": "Um",
                                "pecas": [
                                    {"tipo": "texto", "id": "tx", "col": 1, "linha": 1, "largura": 2, "texto": longo, "subtitulo": longo, "cobre": ["k1"]},
                                    {"tipo": "nota", "id": "nt", "col": 3, "linha": 1, "largura": 1, "texto": longo},
                                    {"tipo": "cartao", "id": "ct", "col": 4, "linha": 1, "largura": 1, "titulo": "Card", "subtitulo": longo},
                                    {
                                        "tipo": "tabela",
                                        "id": "tb",
                                        "col": 1,
                                        "linha": 3,
                                        "largura": 2,
                                        "larguras": [1, 2],
                                        "colunas": ["A", "Coluna bem longa de cabecalho"],
                                        "linhas": [["Curto", longo], ["Outro", "Fim"]],
                                    },
                                ],
                            }
                        ],
                    }
                ],
            },
            d,
        )
        cena = generate_lesson(roteiro)
    tx = _el(cena, "tx")
    assert "\n" in tx["text"] and tx["width"] <= 680 + 1
    nt_box, nt_txt = _el(cena, "nt-box"), _el(cena, "nt-txt")
    assert nt_box["width"] == 300.0
    assert "\n" in nt_txt["text"] and nt_txt["width"] <= 300.0 - 20
    assert nt_box["height"] >= nt_txt["height"] + 40
    ct_box, ct_s = _el(cena, "ct-box"), _el(cena, "ct-s")
    assert "\n" in ct_s["text"] and ct_s["width"] <= 300.0 - 20
    assert ct_box["height"] >= (ct_s["y"] - ct_box["y"]) + ct_s["height"]
    c01, c11 = _el(cena, "tb-c-0-1"), _el(cena, "tb-c-1-1")
    assert "\n" in c01["text"]
    assert c11["y"] >= c01["y"] + c01["height"]


def test_sem_padrao_nao_quebra_nota_e_valida_padrao_invalido():
    longo = " ".join(["palavra"] * 25)
    cena = _aula([{"tipo": "nota", "id": "nt", "col": 1, "linha": 1, "largura": 1, "texto": longo}])
    nt_txt = _el(cena, "nt-txt")
    assert "\n" not in nt_txt["text"]
    try:
        _aula([], padrao="invalido")
    except ValueError as e:
        assert "padrao" in str(e)
    else:
        raise AssertionError("deveria rejeitar padrao inválido")


def test_refluxo_vertical_e_cinco_linhas_em_completo():
    longo = " ".join(["detalhe"] * 35)
    with tempfile.TemporaryDirectory() as d:
        roteiro = _com_completo(
            {
                "titulo": "Refluxo",
                "capa": False,
                "encerramento": False,
                "secoes": [
                    {
                        "secao": "Um",
                        "passos": [
                            {
                                "nome": "Empurra baixo",
                                "pecas": [
                                    {"tipo": "nota", "id": "n1", "col": 1, "linha": 1, "largura": 1, "texto": longo, "cobre": ["k1"]},
                                    {"tipo": "cartao", "id": "c1", "col": 1, "linha": 2, "largura": 1, "titulo": "Abaixo"},
                                    {"tipo": "cartao", "id": "hub", "col": 2, "linha": 1, "titulo": "Hub"},
                                    {"tipo": "leque", "id": "lq", "de": "hub", "itens": ["X", "Y"]},
                                    {"tipo": "grupo", "id": "g1", "envolve": ["n1", "c1"], "titulo": "Grupo"},
                                ],
                            },
                            {
                                "nome": "Cinco linhas",
                                "pecas": [
                                    {"tipo": "cartao", "id": f"k{idx}", "largura": 4, "titulo": f"Item {idx}"}
                                    for idx in range(5)
                                ],
                            },
                        ],
                    }
                ],
            },
            d,
        )
        cena = generate_lesson(roteiro)
        avisos = validar_geometria(cena, roteiro)
    sobrep = [a for a in avisos if a["classe"] == "sobreposicao"]
    assert sobrep == [], f"não devia sobrepor: {sobrep}"
    n1, c1, g1 = _el(cena, "n1-box"), _el(cena, "c1-box"), _el(cena, "g1-box")
    assert c1["y"] >= n1["y"] + n1["height"] + 39
    assert g1["y"] + g1["height"] >= c1["y"] + c1["height"]


def test_explicacao_e_novas_representacoes_sem_avisos():
    with tempfile.TemporaryDirectory() as d:
        roteiro = _com_completo(
            {
                "titulo": "Novas peças",
                "capa": False,
                "encerramento": False,
                "secoes": [
                    {
                        "secao": "Todas",
                        "passos": [
                            {
                                "nome": "Explicacao e decisao",
                                "pecas": [
                                    {
                                        "tipo": "explicacao",
                                        "id": "e1",
                                        "col": 1,
                                        "linha": 1,
                                        "largura": 2,
                                        "titulo": "Por que existe a trava",
                                        "texto": "Parágrafo explicativo detalhado.\n\nSegundo parágrafo.",
                                        "itens": ["ponto um", "ponto dois"],
                                        "cor": "verde",
                                        "cobre": ["k1"],
                                    },
                                    {"tipo": "decisao", "id": "d1", "col": 3.5, "linha": 1, "texto": "Saldo zerado?", "cor": "amarelo"},
                                    {"tipo": "seta", "id": "s-ed", "de": "e1", "para": "d1", "rotulo": "sim"},
                                ],
                            },
                            {
                                "nome": "Tempo",
                                "pecas": [
                                    {
                                        "tipo": "linha_do_tempo",
                                        "id": "lt1",
                                        "col": 1,
                                        "linha": 1,
                                        "largura": 2,
                                        "itens": [
                                            {"quando": "Dia 1", "titulo": "Abertura", "texto": "Inicia ciclo"},
                                            {"quando": "Dia 2", "titulo": "Fechamento"},
                                        ],
                                    }
                                ],
                            },
                            {
                                "nome": "Sequencia",
                                "pecas": [
                                    {
                                        "tipo": "sequencia",
                                        "id": "sq1",
                                        "col": 1,
                                        "linha": 1,
                                        "largura": 2.5,
                                        "participantes": ["UI", "API", "Oracle"],
                                        "mensagens": [
                                            {"de": "UI", "para": "API", "texto": "GET /estoque"},
                                            {"de": "API", "para": "Oracle", "texto": "SELECT"},
                                            {"de": "Oracle", "para": "UI", "texto": "200 OK", "retorno": True},
                                        ],
                                    }
                                ],
                            },
                            {
                                "nome": "Arvore e leque dois niveis",
                                "pecas": [
                                    {
                                        "tipo": "arvore",
                                        "id": "av1",
                                        "col": 1,
                                        "linha": 1,
                                        "largura": 2,
                                        "raiz": {
                                            "titulo": "Suprimentos",
                                            "filhos": [
                                                {"titulo": "Gestão", "filhos": [{"titulo": "Consumo"}]},
                                                {"titulo": "Inventário"},
                                            ],
                                        },
                                    },
                                    {"tipo": "cartao", "id": "hb", "col": 3.5, "linha": 1, "titulo": "Hub"},
                                    {"tipo": "leque", "id": "lq1", "de": "hb", "itens": ["A", "B"]},
                                    {"tipo": "leque", "id": "lq2", "de": "lq1-2", "itens": ["B1", "B2"]},
                                ],
                            },
                        ],
                    }
                ],
            },
            d,
        )
        cena = generate_lesson(roteiro)
        avisos = validar_geometria(cena, roteiro)
    assert avisos == [], f"avisos inesperados: {avisos}"
    e1_box = _el(cena, "e1-box")
    assert e1_box["strokeColor"] == "transparent"
    assert _el(cena, "d1-box")["type"] == "diamond"
    try:
        _aula([{"tipo": "sequencia", "id": "sqx", "participantes": ["A", "B"], "mensagens": [{"de": "A", "para": "C", "texto": "x"}]}])
    except ValueError as err:
        assert "desconhecido" in str(err)
    else:
        raise AssertionError("deveria falhar com participante desconhecido")
    try:
        _aula([{"tipo": "arvore", "id": "avx", "raiz": {"titulo": "0", "filhos": [{"titulo": "1", "filhos": [{"titulo": "2", "filhos": [{"titulo": "3", "filhos": [{"titulo": "4"}]}]}]}]}}])
    except ValueError as err:
        assert "níveis" in str(err)
    else:
        raise AssertionError("deveria falhar com >4 níveis")


def test_material_arquivo_e_cobertura_e_legibilidade_e_texto():
    with tempfile.TemporaryDirectory() as d:
        mat = Path(d) / "aula.md"
        mat.write_text("# Segredo do Material\nConteúdo longo.", encoding="utf-8")
        mapa = Path(d) / "aula.mapa.json"
        mapa.write_text(
            json.dumps(
                {
                    "assunto": "A",
                    "pergunta_focal": "P?",
                    "objetivo": {"verbo": "explicar", "texto": "O"},
                    "publico": "Devs",
                    "conhecimento_previo": [],
                    "fontes": [],
                    "itens": [
                        {"id": "k1", "tipo": "conceito", "prioridade": "essencial", "texto": "Um"},
                        {"id": "k2", "tipo": "mecanismo", "prioridade": "essencial", "texto": "Dois"},
                    ],
                    "relacoes": [{"id": "r1", "de": "k1", "verbo": "gera", "para": "k2", "prioridade": "essencial"}],
                    "regioes": [],
                    "checagem": [],
                }
            ),
            encoding="utf-8",
        )
        rot_path = Path(d) / "r.roteiro.json"
        out_path = Path(d) / "r.excalidraw"
        # Caso com nao-coberto, id-desconhecido e cobre-sem-texto (seta sem rótulo)
        rot_broken = {
            "titulo": "Cov",
            "padrao": "completo",
            "modo": "fluxograma",
            "densidade": "compacto",
            "mapa": "aula.mapa.json",
            "material_arquivo": "aula.md",
            "capa": False,
            "encerramento": False,
            "secoes": [
                {
                    "secao": "S1",
                    "passos": [
                        {
                            "nome": "P1",
                            "pecas": [
                                {"tipo": "cartao", "id": "c1", "col": 1, "linha": 1, "titulo": "Um", "cobre": ["k1", "inexistente"]},
                                {"tipo": "cartao", "id": "c2", "col": 2.5, "linha": 1, "titulo": "Dois"},
                                {"tipo": "seta", "id": "s1", "de": "c1", "para": "c2", "cobre": ["r1"]},
                            ],
                        }
                    ],
                }
            ],
        }
        rot_path.write_text(json.dumps(rot_broken), encoding="utf-8")
        assert cli_main(["g", str(rot_path), str(out_path), "--strict"]) == 1
        cena_broken = json.loads(out_path.read_text(encoding="utf-8"))
        assert "Segredo do Material" in cena_broken["elements"][0]["customData"]["lousa"]["materialTexto"]
        classes = {a["classe"] for a in validar_geometria(cena_broken, rot_broken)}
        assert {"nao-coberto", "id-desconhecido", "cobre-sem-texto"} <= classes

        # Caso limpo + --texto
        rot_ok = json.loads(json.dumps(rot_broken))
        rot_ok["secoes"][0]["passos"][0]["pecas"][0]["cobre"] = ["k1"]
        rot_ok["secoes"][0]["passos"][0]["pecas"][1]["cobre"] = ["k2"]
        rot_ok["secoes"][0]["passos"][0]["pecas"][2]["rotulo"] = "gera"
        rot_path.write_text(json.dumps(rot_ok), encoding="utf-8")
        assert cli_main(["g", str(rot_path), str(out_path), "--strict"]) == 0
        txt = extrair_texto_visivel(json.loads(out_path.read_text(encoding="utf-8")))
        assert "gera" in txt and "Segredo do Material" not in txt

        # Legibilidade: passo-grande e fonte-pequena
        rot_leg = _com_completo(
            {
                "titulo": "Leg",
                "capa": False,
                "encerramento": False,
                "secoes": [
                    {
                        "secao": "S",
                        "passos": [
                            {
                                "nome": "Gigante",
                                "pecas": [
                                    {"tipo": "cartao", "id": "a", "col": 1, "linha": 1, "titulo": "A", "cobre": ["k1"]},
                                    {"tipo": "cartao", "id": "b", "col": 5.5, "linha": 1, "titulo": "B"},
                                    {"tipo": "texto", "id": "t", "col": 1, "linha": 2, "texto": "Pequeno", "tamanho": 12},
                                ],
                            }
                        ],
                    }
                ],
            },
            d,
        )
        cena_leg = generate_lesson(rot_leg)
        cls_leg = {a["classe"] for a in validar_geometria(cena_leg, rot_leg)}
        assert "passo-grande" in cls_leg and "fonte-pequena" in cls_leg


if __name__ == "__main__":
    testes = [v for k, v in sorted(globals().items()) if k.startswith("test_")]
    for t in testes:
        t()
    print(f"ok ({len(testes)} testes)")
