import { useEffect, useMemo, useRef, useState } from "react";
import { Excalidraw } from "@excalidraw/excalidraw";
import { restore } from "@excalidraw/excalidraw/data/restore";

import type {
  ExcalidrawImperativeAPI,
  NormalizedZoomValue,
} from "@excalidraw/excalidraw/types";

import { resolverLousaConfig } from "../lousa/config";
import { loadAulaFromUrl } from "../lousa/loadAula";
import { ordenarMolduras } from "../lousa/passoAtual";
import { estiloPontilhado, obterTema } from "../lousa/temas";

import { cameraDoEspelho } from "./controleRemoto";
import { prefersReducedMotion } from "./efeitos/camada";
import { expandirFluxograma } from "./fluxograma";
import { cenaDoPasso } from "./visibilidade";

import type { EstadoControle } from "./controleRemoto";

const TRANSICAO_MS = 250;
// quanto esperar a câmera nova antes de trocar as peças de um passo novo
const ESPERA_CAMERA_MS = 900;

export interface CameraTela {
  scrollX: number;
  scrollY: number;
  zoom: number;
}

const cache = new Map<string, ReturnType<typeof carregar>>();

const carregar = async (aula: string) => {
  const data = await loadAulaFromUrl(aula);
  const { elements } = restore(data, null, null, { repairBindings: true });
  return {
    ...expandirFluxograma(elements, ordenarMolduras(elements)),
    tema: obterTema(resolverLousaConfig(elements).tema),
    files: Object.values(data.files ?? {}),
  };
};

const carregarAula = (aula: string) => {
  let p = cache.get(aula);
  if (!p) {
    p = carregar(aula);
    cache.set(aula, p);
    // sem rede agora: tenta de novo na próxima
    p.catch(() => cache.delete(aula));
  }
  return p;
};

type Cena = Awaited<ReturnType<typeof carregar>>;

/** A aula do computador, no mesmo passo e enquadramento. */
export const EspelhoAula = ({
  estado,
  aoMoverCamera,
  aoFalhar,
}: {
  estado: EstadoControle & { aula: string };
  aoMoverCamera: (camera: CameraTela) => void;
  aoFalhar: () => void;
}) => {
  const { aula, camera, passo, quadroInteiro, destaque, ocultos } = estado;
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const [cena, setCena] = useState<Cena | null>(null);
  const [tamanho, setTamanho] = useState({ w: 0, h: 0 });
  const [pronto, setPronto] = useState(0);
  const raizRef = useRef<HTMLDivElement>(null);
  const fundoRef = useRef<HTMLDivElement>(null);
  const aoMoverRef = useRef(aoMoverCamera);
  aoMoverRef.current = aoMoverCamera;
  const aoFalharRef = useRef(aoFalhar);
  aoFalharRef.current = aoFalhar;

  useEffect(() => {
    window.EXCALIDRAW_THROTTLE_RENDER = false;
    const el = raizRef.current!;
    const obs = new ResizeObserver(() =>
      setTamanho({ w: el.clientWidth, h: el.clientHeight }),
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    let ativo = true;
    setCena(null);
    carregarAula(aula).then(
      (c) => ativo && setCena(c),
      () => ativo && aoFalharRef.current(),
    );
    return () => {
      ativo = false;
    };
  }, [aula]);

  // o que o computador mostra agora
  const alvo = useMemo(
    () => ({ passo, quadroInteiro, destaque, ocultos: ocultos.join("\n") }),
    [passo, quadroInteiro, destaque, ocultos],
  );
  const [aplicado, setAplicado] = useState(alvo);
  const cameraRef = useRef("");
  const chaveCamera = JSON.stringify(camera);

  // passo novo: a câmera dele chega um instante depois; troca tudo junto
  useEffect(() => {
    const mudouVista =
      alvo.passo !== aplicado.passo ||
      alvo.quadroInteiro !== aplicado.quadroInteiro;
    if (!mudouVista || chaveCamera !== cameraRef.current) {
      cameraRef.current = chaveCamera;
      setAplicado(alvo);
      return;
    }
    const id = window.setTimeout(() => setAplicado(alvo), ESPERA_CAMERA_MS);
    return () => window.clearTimeout(id);
  }, [alvo, aplicado, chaveCamera]);

  useEffect(() => {
    if (!api || !cena || !pronto) {
      return;
    }
    api.addFiles(cena.files);
    api.updateScene({
      elements: cenaDoPasso(cena, {
        ...aplicado,
        ocultos: aplicado.ocultos.split("\n"),
      }),
      appState: {
        viewBackgroundColor: "transparent",
        frameRendering: {
          enabled: true,
          clip: false,
          name: false,
          outline: false,
        },
      },
    });
  }, [api, cena, aplicado, pronto]);

  const pintarFundo = (c: CameraTela) => {
    if (fundoRef.current && cena) {
      Object.assign(
        fundoRef.current.style,
        estiloPontilhado(cena.tema, c.scrollX, c.scrollY, c.zoom),
      );
    }
    aoMoverRef.current(c);
  };

  const primeiraRef = useRef(true);
  useEffect(() => {
    if (!api || !cena || !pronto || !tamanho.w) {
      return;
    }
    // sem câmera ainda: enquadra o passo inteiro
    const frame = cena.frames[aplicado.passo];
    const para = camera
      ? cameraDoEspelho(camera, tamanho.w, tamanho.h)
      : cameraDoEspelho(
          {
            x: (frame?.width ?? 1200) / 2,
            y: (frame?.height ?? 700) / 2,
            zoom: 1,
            w: frame?.width ?? 1200,
            h: frame?.height ?? 700,
          },
          tamanho.w,
          tamanho.h,
        );
    const st = api.getAppState();
    const de = {
      scrollX: st.scrollX,
      scrollY: st.scrollY,
      zoom: st.zoom.value as number,
    };
    const duracao =
      primeiraRef.current || prefersReducedMotion() ? 0 : TRANSICAO_MS;
    primeiraRef.current = false;
    let raf = 0;
    let inicio: number | null = null;
    const tick = (ts: number) => {
      inicio ??= ts;
      const bruto = duracao ? Math.min(1, (ts - inicio) / duracao) : 1;
      const t = 1 - (1 - bruto) ** 3;
      const c = {
        scrollX: de.scrollX + (para.scrollX - de.scrollX) * t,
        scrollY: de.scrollY + (para.scrollY - de.scrollY) * t,
        zoom: de.zoom + (para.zoom - de.zoom) * t,
      };
      api.updateScene({
        appState: {
          scrollX: c.scrollX,
          scrollY: c.scrollY,
          zoom: { value: c.zoom as NormalizedZoomValue },
        },
      });
      pintarFundo(c);
      if (bruto < 1) {
        raf = requestAnimationFrame(tick);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [api, cena, pronto, tamanho, chaveCamera, aplicado.passo]); // eslint-disable-line react-hooks/exhaustive-deps

  // a cada inicialização o Excalidraw troca a cena pela vazia: redesenha depois
  const iniciar = useMemo(
    () => async () => {
      window.setTimeout(() => setPronto((n) => n + 1), 0);
      return null;
    },
    [],
  );

  return (
    <div
      className="lousa-espelho"
      ref={raizRef}
      style={{ background: cena?.tema.fundo }}
    >
      <div className="lousa-espelho__pontos" ref={fundoRef} />
      <Excalidraw
        excalidrawAPI={setApi}
        initialData={iniciar}
        viewModeEnabled
        zenModeEnabled
        langCode="pt-BR"
        detectScroll={false}
        handleKeyboardGlobally={false}
      />
      {!cena && <p className="lousa-espelho__carregando">Abrindo a aula…</p>}
    </div>
  );
};
