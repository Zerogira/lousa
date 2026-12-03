from gerar_aula import GAP, GAP_SECAO, H, y_das_molduras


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


if __name__ == "__main__":
    test_espaco_entre_secoes_e_menor_que_entre_passos()
    print("ok")
