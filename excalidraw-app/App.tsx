import {
  Excalidraw,
  LiveCollaborationTrigger,
  TTDDialogTrigger,
  CaptureUpdateAction,
  reconcileElements,
} from "@excalidraw/excalidraw";
import { trackEvent } from "@excalidraw/excalidraw/analytics";
import { getDefaultAppState } from "@excalidraw/excalidraw/appState";
import {
  CommandPalette,
  DEFAULT_CATEGORIES,
} from "@excalidraw/excalidraw/components/CommandPalette/CommandPalette";
import { ErrorDialog } from "@excalidraw/excalidraw/components/ErrorDialog";
import { OverwriteConfirmDialog } from "@excalidraw/excalidraw/components/OverwriteConfirm/OverwriteConfirm";
import { openConfirmModal } from "@excalidraw/excalidraw/components/OverwriteConfirm/OverwriteConfirmState";
import { ShareableLinkDialog } from "@excalidraw/excalidraw/components/ShareableLinkDialog";
import Trans from "@excalidraw/excalidraw/components/Trans";
import {
  APP_NAME,
  EVENT,
  THEME,
  TITLE_TIMEOUT,
  VERSION_TIMEOUT,
  debounce,
  getVersion,
  getFrame,
  isTestEnv,
  preventUnload,
  resolvablePromise,
  isRunningInIframe,
  isDevEnv,
} from "@excalidraw/common";
import polyfill from "@excalidraw/excalidraw/polyfill";
import { useCallback, useEffect, useRef, useState } from "react";
import { loadFromBlob } from "@excalidraw/excalidraw/data/blob";
import {
  loadFromJSON,
  serializeAsJSON,
} from "@excalidraw/excalidraw/data/json";
import { useCallbackRefState } from "@excalidraw/excalidraw/hooks/useCallbackRefState";
import { t } from "@excalidraw/excalidraw/i18n";

import {
  GithubIcon,
  XBrandIcon,
  DiscordIcon,
  ExcalLogo,
  usersIcon,
  exportToPlus,
  share,
  youtubeIcon,
} from "@excalidraw/excalidraw/components/icons";
import { isElementLink } from "@excalidraw/element";
import { restore, restoreAppState } from "@excalidraw/excalidraw/data/restore";
import { newElementWith } from "@excalidraw/element";
import { isInitializedImageElement } from "@excalidraw/element";
import clsx from "clsx";
import {
  parseLibraryTokensFromUrl,
  useHandleLibrary,
} from "@excalidraw/excalidraw/data/library";

import type { RemoteExcalidrawElement } from "@excalidraw/excalidraw/data/reconcile";
import type { RestoredDataState } from "@excalidraw/excalidraw/data/restore";
import type {
  FileId,
  NonDeletedExcalidrawElement,
  OrderedExcalidrawElement,
} from "@excalidraw/element/types";
import type {
  AppState,
  ExcalidrawImperativeAPI,
  BinaryFiles,
  ExcalidrawInitialDataState,
  UIAppState,
} from "@excalidraw/excalidraw/types";
import type { ResolutionType } from "@excalidraw/common/utility-types";
import type { ResolvablePromise } from "@excalidraw/common/utils";

import { DuplicationHandler } from "./presentation/DuplicationHandler";
import { ApresentacaoSobreposta } from "./presentation/ApresentacaoSobreposta";
import {
  ELEMENTS_CHANNEL_NAME,
  isPresentationLink,
  NEED_DATA_MESSAGE,
  Presentation,
} from "./presentation/Presentation";
import CustomStats from "./CustomStats";
import {
  Provider,
  useAtom,
  useAtomValue,
  useAtomWithInitialValue,
  appJotaiStore,
} from "./app-jotai";
import {
  FIREBASE_STORAGE_PREFIXES,
  isExcalidrawPlusSignedUser,
  STORAGE_KEYS,
  SYNC_BROWSER_TABS_TIMEOUT,
} from "./app_constants";
import Collab, {
  collabAPIAtom,
  isCollaboratingAtom,
  isOfflineAtom,
} from "./collab/Collab";
import { AppFooter } from "./components/AppFooter";
import { AppMainMenu } from "./components/AppMainMenu";
import { AppWelcomeScreen } from "./components/AppWelcomeScreen";
import {
  ExportToExcalidrawPlus,
  exportToExcalidrawPlus,
} from "./components/ExportToExcalidrawPlus";
import { TopErrorBoundary } from "./components/TopErrorBoundary";

import {
  exportToBackend,
  getCollaborationLinkData,
  isCollaborationLink,
  loadScene,
} from "./data";

import { updateStaleImageStatuses } from "./data/FileManager";
import {
  importFromLocalStorage,
  importUsernameFromLocalStorage,
} from "./data/localStorage";

import { loadFilesFromFirebase } from "./data/firebase";
import {
  LibraryIndexedDBAdapter,
  LibraryLocalStorageMigrationAdapter,
  LocalData,
} from "./data/LocalData";
import { isBrowserStorageStateNewer } from "./data/tabSync";
import { ShareDialog, shareDialogStateAtom } from "./share/ShareDialog";
import CollabError, { collabErrorIndicatorAtom } from "./collab/CollabError";
import { useHandleAppTheme } from "./useHandleAppTheme";
import {
  resolverLousaConfig,
  salvarConfigLocal,
  sincronizarConfigDoServidor,
} from "./lousa/config";
import { aplicarTemaNoDocumento, obterTema } from "./lousa/temas";
import { AulasMenu } from "./lousa/AulasMenu";
import { AnimacaoMenu } from "./lousa/AnimacaoPainel";
import { TelaInicial } from "./lousa/TelaInicial";
import { ConfirmacaoVinculo } from "./lousa/VinculoCelular";
import { vinculo } from "./presentation/vinculoCelular";
import { TelaControle } from "./presentation/TelaControle";
import { NavegadorEditor } from "./lousa/NavegadorEditor";
import { CaminhoOverlay } from "./lousa/CaminhoOverlay";

import { fetchAulasList, loadAulaFromUrl } from "./lousa/loadAula";
import {
  escolherAulaNoSistema,
  MODO_PUBLICO,
  registrarRecente,
  salvarAulaNoDisco,
  salvarPastaAulas,
  buscarEstadoLocal,
  PASTA_PADRAO,
} from "./lousa/pastaAulas";
import {
  centroDaTela,
  indicePassoAtual,
  ordenarMolduras,
  passoDoHash,
} from "./lousa/passoAtual";
import {
  alternarFluxoNasSetas,
  criarNovaSecao,
  criarNovoPasso,
  criarNovoPassoComFoco,
  criarSlideFinal,
  criarTelaInicial,
} from "./lousa/novoBloco";
import { getPreferredLanguage } from "./app-language/language-detector";
import { useAppLangCode } from "./app-language/language-state";
import DebugCanvas, {
  debugRenderer,
  isVisualDebuggerEnabled,
  loadSavedDebugState,
} from "./components/DebugCanvas";
import { AIComponents } from "./components/AI";
import { ExcalidrawPlusIframeExport } from "./ExcalidrawPlusIframeExport";

import "./index.scss";

import type { CollabAPI } from "./collab/Collab";
import type { DirecaoBloco } from "./lousa/novoBloco";
import type { LousaConfig } from "./lousa/config";
import type { AulaInfo } from "./lousa/loadAula";

polyfill();

window.EXCALIDRAW_THROTTLE_RENDER = true;

declare global {
  interface BeforeInstallPromptEventChoiceResult {
    outcome: "accepted" | "dismissed";
  }

  interface BeforeInstallPromptEvent extends Event {
    prompt(): Promise<void>;
    userChoice: Promise<BeforeInstallPromptEventChoiceResult>;
  }

  interface WindowEventMap {
    beforeinstallprompt: BeforeInstallPromptEvent;
  }
}

let pwaEvent: BeforeInstallPromptEvent | null = null;

// Adding a listener outside of the component as it may (?) need to be
// subscribed early to catch the event.
//
// Also note that it will fire only if certain heuristics are met (user has
// used the app for some time, etc.)
window.addEventListener(
  "beforeinstallprompt",
  (event: BeforeInstallPromptEvent) => {
    // prevent Chrome <= 67 from automatically showing the prompt
    event.preventDefault();
    // cache for later use
    pwaEvent = event;
  },
);

let isSelfEmbedding = false;

if (window.self !== window.top) {
  try {
    const parentUrl = new URL(document.referrer);
    const currentUrl = new URL(window.location.href);
    if (parentUrl.origin === currentUrl.origin) {
      isSelfEmbedding = true;
    }
  } catch (error) {
    // ignore
  }
}

const shareableLinkConfirmDialog = {
  title: t("overwriteConfirm.modal.shareableLink.title"),
  description: (
    <Trans
      i18nKey="overwriteConfirm.modal.shareableLink.description"
      bold={(text) => <strong>{text}</strong>}
      br={() => <br />}
    />
  ),
  actionLabel: t("overwriteConfirm.modal.shareableLink.button"),
  color: "danger",
} as const;

const initializeScene = async (opts: {
  collabAPI: CollabAPI | null;
  excalidrawAPI: ExcalidrawImperativeAPI;
}): Promise<
  { scene: ExcalidrawInitialDataState | null } & (
    | { isExternalScene: true; id: string; key: string }
    | { isExternalScene: false; id?: null; key?: null }
  )
> => {
  const searchParams = new URLSearchParams(window.location.search);
  const id = searchParams.get("id");
  const aula = searchParams.get("aula");
  const jsonBackendMatch = window.location.hash.match(
    /^#json=([a-zA-Z0-9_-]+),([a-zA-Z0-9_-]+)$/,
  );
  const externalUrlMatch = window.location.hash.match(/^#url=(.*)$/);

  const localDataState = importFromLocalStorage();

  let scene: RestoredDataState & {
    scrollToContent?: boolean;
  } = await loadScene(null, null, localDataState);

  let roomLinkData = getCollaborationLinkData(window.location.href);
  const isExternalScene = !!(id || jsonBackendMatch || roomLinkData);
  if (isExternalScene) {
    if (
      // don't prompt if scene is empty
      !scene.elements.length ||
      // don't prompt for collab scenes because we don't override local storage
      roomLinkData ||
      // otherwise, prompt whether user wants to override current scene
      (await openConfirmModal(shareableLinkConfirmDialog))
    ) {
      if (jsonBackendMatch) {
        scene = await loadScene(
          jsonBackendMatch[1],
          jsonBackendMatch[2],
          localDataState,
        );
      }
      scene.scrollToContent = true;
      if (!roomLinkData) {
        window.history.replaceState({}, APP_NAME, window.location.origin);
      }
    } else {
      // https://github.com/excalidraw/excalidraw/issues/1919
      if (document.hidden) {
        return new Promise((resolve, reject) => {
          window.addEventListener(
            "focus",
            () => initializeScene(opts).then(resolve).catch(reject),
            {
              once: true,
            },
          );
        });
      }

      roomLinkData = null;
      window.history.replaceState({}, APP_NAME, window.location.origin);
    }
  } else if (aula) {
    try {
      registrarRecente(aula);
      const data = await loadAulaFromUrl(aula);
      return { scene: data, isExternalScene: false };
    } catch (error: any) {
      return {
        scene: {
          appState: {
            errorMessage:
              error instanceof Error
                ? error.message
                : "Não foi possível carregar a aula.",
          },
        },
        isExternalScene: false,
      };
    }
  } else if (externalUrlMatch) {
    window.history.replaceState({}, APP_NAME, window.location.origin);

    const url = externalUrlMatch[1];
    try {
      const request = await fetch(window.decodeURIComponent(url));
      const data = await loadFromBlob(await request.blob(), null, null);
      if (
        !scene.elements.length ||
        (await openConfirmModal(shareableLinkConfirmDialog))
      ) {
        return { scene: data, isExternalScene };
      }
    } catch (error: any) {
      return {
        scene: {
          appState: {
            errorMessage: t("alerts.invalidSceneUrl"),
          },
        },
        isExternalScene,
      };
    }
  }

  if (roomLinkData && opts.collabAPI) {
    const { excalidrawAPI } = opts;

    const scene = await opts.collabAPI.startCollaboration(roomLinkData);

    return {
      // when collaborating, the state may have already been updated at this
      // point (we may have received updates from other clients), so reconcile
      // elements and appState with existing state
      scene: {
        ...scene,
        appState: {
          ...restoreAppState(
            {
              ...scene?.appState,
              theme: localDataState?.appState?.theme || scene?.appState?.theme,
            },
            excalidrawAPI.getAppState(),
          ),
          // necessary if we're invoking from a hashchange handler which doesn't
          // go through App.initializeScene() that resets this flag
          isLoading: false,
        },
        elements: reconcileElements(
          scene?.elements || [],
          excalidrawAPI.getSceneElementsIncludingDeleted() as RemoteExcalidrawElement[],
          excalidrawAPI.getAppState(),
        ),
      },
      isExternalScene: true,
      id: roomLinkData.roomId,
      key: roomLinkData.roomKey,
    };
  } else if (scene) {
    return isExternalScene && jsonBackendMatch
      ? {
          scene,
          isExternalScene,
          id: jsonBackendMatch[1],
          key: jsonBackendMatch[2],
        }
      : { scene, isExternalScene: false };
  }
  return { scene: null, isExternalScene: false };
};

const ExcalidrawWrapper = () => {
  const [errorMessage, setErrorMessage] = useState("");
  const [currentAula, setCurrentAula] = useState<string | null>(() =>
    new URLSearchParams(window.location.search).get("aula"),
  );
  const isCollabDisabled =
    isRunningInIframe() || import.meta.env.VITE_APP_ENABLE_COLLAB === "false";
  const isPlusEnabled = import.meta.env.VITE_APP_ENABLE_PLUS !== "false";

  const { editorTheme, appTheme, setAppTheme } = useHandleAppTheme();

  const [langCode, setLangCode] = useAppLangCode();

  // initial state
  // ---------------------------------------------------------------------------

  const initialStatePromiseRef = useRef<{
    promise: ResolvablePromise<ExcalidrawInitialDataState | null>;
  }>({ promise: null! });
  if (!initialStatePromiseRef.current.promise) {
    initialStatePromiseRef.current.promise =
      resolvablePromise<ExcalidrawInitialDataState | null>();
  }

  const debugCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    trackEvent("load", "frame", getFrame());
    // Delayed so that the app has a time to load the latest SW
    setTimeout(() => {
      trackEvent("load", "version", getVersion());
    }, VERSION_TIMEOUT);
  }, []);

  const [excalidrawAPI, excalidrawRefCallback] =
    useCallbackRefState<ExcalidrawImperativeAPI>();
  const [lousaConfig, setLousaConfig] = useState<LousaConfig>(() =>
    resolverLousaConfig(),
  );
  // tema da lousa (cor de destaque da interface) em todo o app
  useEffect(() => {
    aplicarTemaNoDocumento(obterTema(lousaConfig.tema));
  }, [lousaConfig.tema]);
  const [mostrarInicio, setMostrarInicio] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("aula") || params.get("id")) {
      return false;
    }
    if (
      isPresentationLink(window.location.href) ||
      isCollaborationLink(window.location.href)
    ) {
      return false;
    }
    const hash = window.location.hash;
    return !hash.startsWith("#json=") && !hash.startsWith("#url=");
  });
  const [pastaAulas, setPastaAulas] = useState(PASTA_PADRAO);

  useEffect(() => {
    buscarEstadoLocal()
      .then((estado) => setPastaAulas(estado.pastaAulas))
      .catch(() => {
        // a pasta padrão vale até o serviço local responder
      });
  }, []);

  const handleChangeConfig = useCallback(
    (patch: Partial<LousaConfig>) => {
      salvarConfigLocal(patch);
      const next = resolverLousaConfig(
        excalidrawAPI?.getSceneElementsIncludingDeleted(),
      );
      setLousaConfig(next);
      if (excalidrawAPI && patch.bordaEditor !== undefined) {
        const cur = excalidrawAPI.getAppState().frameRendering;
        excalidrawAPI.updateScene({
          appState: {
            frameRendering: {
              ...cur,
              name: next.bordaEditor,
              outline: next.bordaEditor,
            },
          },
        });
      }
    },
    [excalidrawAPI],
  );

  useEffect(() => {
    if (!excalidrawAPI) {
      return;
    }
    const cur = excalidrawAPI.getAppState().frameRendering;
    if (
      cur.outline !== lousaConfig.bordaEditor ||
      cur.name !== lousaConfig.bordaEditor
    ) {
      excalidrawAPI.updateScene({
        appState: {
          frameRendering: {
            ...cur,
            name: lousaConfig.bordaEditor,
            outline: lousaConfig.bordaEditor,
          },
        },
      });
    }
  }, [excalidrawAPI, lousaConfig.bordaEditor]);

  // Celular vinculado: lista de aulas e "abrir aula X" (apresenta direto)
  const abrirPeloCelularRef = useRef<(aula: string) => void>(() => {});
  useEffect(() => {
    vinculo.definirAulas(async () =>
      (await fetchAulasList()).map((a) => ({
        path: a.path,
        title: a.title,
        passos: a.passos,
      })),
    );
    // escuta o celular desde o início (recarregar no meio da aula não desvincula)
    vinculo.ligar();
    const desfazer = vinculo.tratarComandos((cmd) => {
      if (cmd.tipo === "abrir") {
        abrirPeloCelularRef.current(cmd.aula);
      }
    });
    const aoAbrir = (e: Event) =>
      abrirPeloCelularRef.current(String((e as CustomEvent).detail));
    window.addEventListener("lousa:abrir-aula", aoAbrir);
    return () => {
      desfazer();
      window.removeEventListener("lousa:abrir-aula", aoAbrir);
    };
  }, []);

  const handleSelectAula = useCallback(
    async (aula: AulaInfo) => {
      if (!excalidrawAPI) {
        return;
      }
      try {
        const data = await loadAulaFromUrl(aula.path);
        if (data.files) {
          excalidrawAPI.addFiles(Object.values(data.files));
        }
        const restored = restore(data, null, null, { repairBindings: true });
        const nextCfg = resolverLousaConfig(restored.elements);
        setLousaConfig(nextCfg);
        excalidrawAPI.updateScene({
          ...data,
          ...restored,
          appState: {
            ...restored.appState,
            frameRendering: {
              ...excalidrawAPI.getAppState().frameRendering,
              ...restored.appState.frameRendering,
              name: nextCfg.bordaEditor,
              outline: nextCfg.bordaEditor,
            },
          },
          captureUpdate: CaptureUpdateAction.IMMEDIATELY,
        });
        if (data.elements?.length) {
          excalidrawAPI.scrollToContent(data.elements, { fitToContent: true });
        }
        setCurrentAula(aula.path);
        registrarRecente(aula.path);
        setMostrarInicio(false);
        window.history.replaceState(
          {},
          APP_NAME,
          `?aula=${encodeURIComponent(aula.path)}`,
        );
      } catch (error: any) {
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Não foi possível carregar a aula.",
        );
      }
    },
    [excalidrawAPI],
  );
  abrirPeloCelularRef.current = (caminho: string) => {
    setMostrarInicio(false);
    handleSelectAula({ path: caminho, title: caminho }).then(() => {
      window.setTimeout(() => {
        window.location.hash = "#presentation=0";
      }, 300);
    });
  };

  // Põe na tela uma aula lida de arquivo (Abrir ou Abrir Aulas).
  const aplicarAulaDeArquivo = useCallback(
    (data: Awaited<ReturnType<typeof loadFromBlob>>) => {
      if (!excalidrawAPI) {
        return;
      }
      if (data.files) {
        excalidrawAPI.addFiles(Object.values(data.files));
      }
      const restored = restore(data, null, null, { repairBindings: true });
      const nextCfg = resolverLousaConfig(restored.elements);
      setLousaConfig(nextCfg);
      excalidrawAPI.updateScene({
        ...restored,
        appState: {
          ...restored.appState,
          frameRendering: {
            ...excalidrawAPI.getAppState().frameRendering,
            ...restored.appState.frameRendering,
            name: nextCfg.bordaEditor,
            outline: nextCfg.bordaEditor,
          },
        },
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
      if (restored.elements?.length) {
        excalidrawAPI.scrollToContent(restored.elements, {
          fitToContent: true,
        });
      }
      setCurrentAula(null);
      setMostrarInicio(false);
      window.history.replaceState({}, APP_NAME, window.location.pathname);
    },
    [excalidrawAPI],
  );

  const handleAbrirArquivo = useCallback(async () => {
    if (!excalidrawAPI) {
      return;
    }
    try {
      aplicarAulaDeArquivo(
        await loadFromJSON(
          excalidrawAPI.getAppState(),
          excalidrawAPI.getSceneElementsIncludingDeleted(),
        ),
      );
    } catch (error: any) {
      if (error?.name === "AbortError") {
        return;
      }
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Não foi possível abrir a aula.",
      );
    }
  }, [excalidrawAPI, aplicarAulaDeArquivo]);

  // "Abrir Aulas": janela Abrir do Windows já na pasta de aulas.
  const handleAbrirPasta = useCallback(async () => {
    if (!excalidrawAPI) {
      return;
    }
    try {
      const escolha = await escolherAulaNoSistema();
      if ("path" in escolha) {
        await handleSelectAula({ path: escolha.path, title: escolha.path });
      } else if ("conteudo" in escolha) {
        aplicarAulaDeArquivo(
          await loadFromBlob(
            new Blob([escolha.conteudo], { type: "application/json" }),
            excalidrawAPI.getAppState(),
            excalidrawAPI.getSceneElementsIncludingDeleted(),
          ),
        );
      }
    } catch (error: any) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Não foi possível abrir a pasta de aulas.",
      );
    }
  }, [excalidrawAPI, handleSelectAula, aplicarAulaDeArquivo]);

  const handleNovoQuadro = useCallback(() => {
    if (!excalidrawAPI) {
      return;
    }
    excalidrawAPI.updateScene({
      elements: [],
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    setCurrentAula(null);
    setMostrarInicio(false);
    window.history.replaceState({}, APP_NAME, window.location.pathname);
  }, [excalidrawAPI]);

  const handleSalvarComo = useCallback(async () => {
    if (!excalidrawAPI) {
      return;
    }
    const nome = window.prompt(
      "Nome do arquivo",
      currentAula || "aula.excalidraw",
    );
    if (!nome) {
      return;
    }
    try {
      const conteudo = serializeAsJSON(
        excalidrawAPI.getSceneElements(),
        excalidrawAPI.getAppState(),
        excalidrawAPI.getFiles(),
        "local",
      );
      const salvo = await salvarAulaNoDisco(nome, conteudo);
      setCurrentAula(salvo.path);
      window.history.replaceState(
        {},
        APP_NAME,
        `?aula=${encodeURIComponent(salvo.path)}`,
      );
    } catch (error: any) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Não foi possível salvar a aula.",
      );
    }
  }, [currentAula, excalidrawAPI]);

  const handleNovoPasso = useCallback(() => {
    if (!excalidrawAPI) {
      return;
    }
    const appState = excalidrawAPI.getAppState();
    const res = criarNovoPasso(
      excalidrawAPI.getSceneElementsIncludingDeleted(),
      appState.selectedElementIds,
    );
    excalidrawAPI.updateScene({
      elements: res.elements,
      appState: {
        selectedElementIds: { [res.newFrame.id]: true },
      },
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    excalidrawAPI.scrollToContent(res.newFrame, {
      fitToContent: true,
      animate: true,
    });
  }, [excalidrawAPI]);

  const handleNovaSecao = useCallback(
    (direcao: DirecaoBloco = "baixo") => {
      if (!excalidrawAPI) {
        return;
      }
      const elements = excalidrawAPI.getSceneElementsIncludingDeleted();
      const appState = excalidrawAPI.getAppState();
      const frames = ordenarMolduras(elements);
      const curIdx = indicePassoAtual(
        frames,
        elements,
        appState.selectedElementIds,
        centroDaTela(appState),
      );
      const origemFrameId = frames[curIdx]?.id;
      const res = criarNovaSecao(elements, { origemFrameId, direcao });
      excalidrawAPI.updateScene({
        elements: res.elements,
        appState: {
          selectedElementIds: { [res.newFrame.id]: true },
        },
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
      excalidrawAPI.scrollToContent(res.newFrame, {
        fitToContent: true,
        animate: true,
      });
    },
    [excalidrawAPI],
  );

  const handleNovoPassoComFoco = useCallback(() => {
    if (!excalidrawAPI) {
      return;
    }
    const appState = excalidrawAPI.getAppState();
    const res = criarNovoPassoComFoco(
      excalidrawAPI.getSceneElementsIncludingDeleted(),
      appState.selectedElementIds,
    );
    excalidrawAPI.updateScene({
      elements: res.elements,
      appState: {
        selectedElementIds: { [res.newFrame.id]: true },
      },
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    excalidrawAPI.scrollToContent(res.newFrame, {
      fitToContent: true,
      animate: true,
    });
  }, [excalidrawAPI]);

  const handleTelaInicial = useCallback(() => {
    if (!excalidrawAPI) {
      return;
    }
    const res = criarTelaInicial(
      excalidrawAPI.getSceneElementsIncludingDeleted(),
    );
    excalidrawAPI.updateScene({
      elements: res.elements,
      appState: {
        selectedElementIds: { [res.newFrame.id]: true },
      },
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    excalidrawAPI.scrollToContent(res.newFrame, {
      fitToContent: true,
      animate: true,
    });
  }, [excalidrawAPI]);

  const handleSlideFinal = useCallback(() => {
    if (!excalidrawAPI) {
      return;
    }
    const res = criarSlideFinal(
      excalidrawAPI.getSceneElementsIncludingDeleted(),
    );
    excalidrawAPI.updateScene({
      elements: res.elements,
      appState: {
        selectedElementIds: { [res.newFrame.id]: true },
      },
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    excalidrawAPI.scrollToContent(res.newFrame, {
      fitToContent: true,
      animate: true,
    });
  }, [excalidrawAPI]);

  const handleToggleFluxo = useCallback(() => {
    if (!excalidrawAPI) {
      return;
    }
    const appState = excalidrawAPI.getAppState();
    const res = alternarFluxoNasSetas(
      excalidrawAPI.getSceneElementsIncludingDeleted(),
      appState.selectedElementIds,
    );
    if (res.changed === 0) {
      excalidrawAPI.setToast({
        message: "Selecione uma ou mais setas para ligar/desligar o fluxo.",
      });
      return;
    }
    excalidrawAPI.updateScene({
      elements: res.elements,
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    excalidrawAPI.setToast({
      message: res.enabled
        ? "Fluxo ligado nas setas selecionadas."
        : "Fluxo desligado nas setas selecionadas.",
    });
  }, [excalidrawAPI]);

  // Apresentação na mesma guia (#presentation=N por cima do editor)
  // ---------------------------------------------------------------------------
  const [apresentacao, setApresentacao] = useState<{
    passo: number;
    chave: number;
  } | null>(null);
  const ultimoPassoRef = useRef(0);
  const apresentacaoAbertaRef = useRef(false);
  apresentacaoAbertaRef.current = apresentacao !== null;

  const centralizarNoPasso = useCallback(
    (passo: number, atraso = 0) => {
      if (!excalidrawAPI) {
        return;
      }
      setTimeout(() => {
        const frame = ordenarMolduras(excalidrawAPI.getSceneElements())[passo];
        if (frame) {
          excalidrawAPI.scrollToContent(frame, {
            fitToViewport: true,
            viewportZoomFactor: 0.9,
          });
        }
      }, atraso);
    },
    [excalidrawAPI],
  );

  useEffect(() => {
    if (!excalidrawAPI) {
      return;
    }
    const onHashChange = () => {
      const passo = passoDoHash(window.location.hash);
      if (passo !== null) {
        ultimoPassoRef.current = passo;
        setApresentacao((prev) => ({ passo, chave: (prev?.chave ?? 0) + 1 }));
        return;
      }
      if (!apresentacaoAbertaRef.current) {
        return;
      }
      setApresentacao(null);
      // ao sair da tela cheia a janela muda de tamanho; espera um pouco
      centralizarNoPasso(
        ultimoPassoRef.current,
        document.fullscreenElement ? 300 : 0,
      );
      setLousaConfig(
        resolverLousaConfig(excalidrawAPI.getSceneElementsIncludingDeleted()),
      );
    };
    window.addEventListener(EVENT.HASHCHANGE, onHashChange);
    return () => window.removeEventListener(EVENT.HASHCHANGE, onHashChange);
  }, [excalidrawAPI, centralizarNoPasso]);

  const sairDaApresentacao = useCallback(
    (passo: number) => {
      ultimoPassoRef.current = passo;
      if (passoDoHash(window.location.hash) === null) {
        return;
      }
      // Sem history.back(): ele não volta nada quando a apresentação foi aberta
      // por link direto (não há entrada anterior). Troca a URL e fecha aqui,
      // porque replaceState não dispara o evento hashchange.
      window.history.replaceState(
        {},
        APP_NAME,
        window.location.pathname + window.location.search,
      );
      setApresentacao(null);
      centralizarNoPasso(passo, document.fullscreenElement ? 300 : 0);
      if (excalidrawAPI) {
        setLousaConfig(
          resolverLousaConfig(excalidrawAPI.getSceneElementsIncludingDeleted()),
        );
      }
    },
    [excalidrawAPI, centralizarNoPasso],
  );

  const handleFrameChangeApresentacao = useCallback((passo: number) => {
    ultimoPassoRef.current = passo;
  }, []);

  const handleAulaNaApresentacao = useCallback(
    async (aula: AulaInfo) => {
      await handleSelectAula(aula);
      setApresentacao((prev) => prev && { passo: 0, chave: prev.chave + 1 });
    },
    [handleSelectAula],
  );

  const passoAtualNoEditor = useCallback(() => {
    if (!excalidrawAPI) {
      return 0;
    }
    const elements = excalidrawAPI.getSceneElements();
    const appState = excalidrawAPI.getAppState();
    return indicePassoAtual(
      ordenarMolduras(elements),
      elements,
      appState.selectedElementIds,
      centroDaTela(appState),
    );
  }, [excalidrawAPI]);

  const apresentarEmOutraGuia = useCallback(() => {
    const url = new URL(window.location.href);
    url.hash = `#presentation=${passoAtualNoEditor()}`;
    window.open(url.href, "_blank");
  }, [passoAtualNoEditor]);

  useEffect(() => {
    const handleLousaShortcuts = (e: KeyboardEvent) => {
      if (
        !e.altKey ||
        !e.shiftKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === "p") {
        e.preventDefault();
        handleNovoPasso();
      } else if (key === "s") {
        e.preventDefault();
        handleNovaSecao();
      } else if (key === "f") {
        e.preventDefault();
        handleToggleFluxo();
      } else if (key === "d") {
        e.preventDefault();
        handleNovoPassoComFoco();
      }
    };
    window.addEventListener("keydown", handleLousaShortcuts);
    return () => window.removeEventListener("keydown", handleLousaShortcuts);
  }, [
    handleNovaSecao,
    handleNovoPasso,
    handleNovoPassoComFoco,
    handleToggleFluxo,
  ]);

  const [, setShareDialogState] = useAtom(shareDialogStateAtom);
  const [collabAPI] = useAtom(collabAPIAtom);
  const [isCollaborating] = useAtomWithInitialValue(isCollaboratingAtom, () => {
    return isCollaborationLink(window.location.href);
  });
  const collabError = useAtomValue(collabErrorIndicatorAtom);

  useHandleLibrary({
    excalidrawAPI,
    adapter: LibraryIndexedDBAdapter,
    // TODO maybe remove this in several months (shipped: 24-03-11)
    migrationAdapter: LibraryLocalStorageMigrationAdapter,
  });

  const [, forceRefresh] = useState(false);

  useEffect(() => {
    if (isDevEnv()) {
      const debugState = loadSavedDebugState();

      if (debugState.enabled && !window.visualDebug) {
        window.visualDebug = {
          data: [],
        };
      } else {
        delete window.visualDebug;
      }
      forceRefresh((prev) => !prev);
    }
  }, [excalidrawAPI]);

  useEffect(() => {
    if (!excalidrawAPI || (!isCollabDisabled && !collabAPI)) {
      return;
    }

    const loadImages = (
      data: ResolutionType<typeof initializeScene>,
      isInitialLoad = false,
    ) => {
      if (!data.scene) {
        return;
      }
      if (collabAPI?.isCollaborating()) {
        if (data.scene.elements) {
          collabAPI
            .fetchImageFilesFromFirebase({
              elements: data.scene.elements,
              forceFetchFiles: true,
            })
            .then(({ loadedFiles, erroredFiles }) => {
              excalidrawAPI.addFiles(loadedFiles);
              updateStaleImageStatuses({
                excalidrawAPI,
                erroredFiles,
                elements: excalidrawAPI.getSceneElementsIncludingDeleted(),
              });
            });
        }
      } else {
        const fileIds =
          data.scene.elements?.reduce((acc, element) => {
            if (isInitializedImageElement(element)) {
              return acc.concat(element.fileId);
            }
            return acc;
          }, [] as FileId[]) || [];

        if (data.isExternalScene) {
          loadFilesFromFirebase(
            `${FIREBASE_STORAGE_PREFIXES.shareLinkFiles}/${data.id}`,
            data.key,
            fileIds,
          ).then(({ loadedFiles, erroredFiles }) => {
            excalidrawAPI.addFiles(loadedFiles);
            updateStaleImageStatuses({
              excalidrawAPI,
              erroredFiles,
              elements: excalidrawAPI.getSceneElementsIncludingDeleted(),
            });
          });
        } else if (isInitialLoad) {
          if (fileIds.length) {
            LocalData.fileStorage
              .getFiles(fileIds)
              .then(({ loadedFiles, erroredFiles }) => {
                if (loadedFiles.length) {
                  excalidrawAPI.addFiles(loadedFiles);
                }
                updateStaleImageStatuses({
                  excalidrawAPI,
                  erroredFiles,
                  elements: excalidrawAPI.getSceneElementsIncludingDeleted(),
                });
              });
          }
          // on fresh load, clear unused files from IDB (from previous
          // session)
          LocalData.fileStorage.clearObsoleteFiles({ currentFileIds: fileIds });
        }
      }
    };

    // as configurações ficam também num arquivo do projeto (outra porta do
    // run.bat = outro localStorage); busca junto com a cena
    const configSincronizada = sincronizarConfigDoServidor();
    initializeScene({ collabAPI, excalidrawAPI }).then(async (data) => {
      loadImages(data, /* isInitialLoad */ true);
      await configSincronizada;
      const nextCfg = resolverLousaConfig(data.scene?.elements as any);
      setLousaConfig(nextCfg);
      if (data.scene) {
        data.scene.appState = {
          ...data.scene.appState,
          frameRendering: {
            enabled: true,
            clip: true,
            ...(data.scene.appState as any)?.frameRendering,
            name: nextCfg.bordaEditor,
            outline: nextCfg.bordaEditor,
          },
        } as any;
      }
      initialStatePromiseRef.current.promise.resolve(data.scene);
      // ?aula=X&apresentar: abre direto na apresentação (link para o celular)
      const params = new URLSearchParams(window.location.search);
      if (params.get("aula") && params.has("apresentar")) {
        window.setTimeout(() => {
          window.location.hash = "#presentation=0";
        }, 300);
      }
    });

    const onHashChange = async (event: HashChangeEvent) => {
      // Entrar/sair da apresentação na mesma guia não recarrega a cena.
      if (
        isPresentationLink(event.newURL) ||
        isPresentationLink(event.oldURL)
      ) {
        return;
      }
      event.preventDefault();
      const libraryUrlTokens = parseLibraryTokensFromUrl();
      if (!libraryUrlTokens) {
        if (
          collabAPI?.isCollaborating() &&
          !isCollaborationLink(window.location.href)
        ) {
          collabAPI.stopCollaboration(false);
        }
        excalidrawAPI.updateScene({ appState: { isLoading: true } });

        initializeScene({ collabAPI, excalidrawAPI }).then((data) => {
          loadImages(data);
          if (data.scene) {
            excalidrawAPI.updateScene({
              ...data.scene,
              ...restore(data.scene, null, null, { repairBindings: true }),
              captureUpdate: CaptureUpdateAction.IMMEDIATELY,
            });
          }
        });
      }
    };

    const titleTimeout = setTimeout(
      () => (document.title = "Lousa"),
      TITLE_TIMEOUT,
    );

    const syncData = debounce(() => {
      if (isTestEnv()) {
        return;
      }
      if (
        !document.hidden &&
        ((collabAPI && !collabAPI.isCollaborating()) || isCollabDisabled)
      ) {
        // don't sync if local state is newer or identical to browser state
        if (isBrowserStorageStateNewer(STORAGE_KEYS.VERSION_DATA_STATE)) {
          const localDataState = importFromLocalStorage();
          const username = importUsernameFromLocalStorage();
          setLangCode(getPreferredLanguage());
          excalidrawAPI.updateScene({
            ...localDataState,
            captureUpdate: CaptureUpdateAction.NEVER,
          });
          LibraryIndexedDBAdapter.load().then((data) => {
            if (data) {
              excalidrawAPI.updateLibrary({
                libraryItems: data.libraryItems,
              });
            }
          });
          collabAPI?.setUsername(username || "");
        }

        if (isBrowserStorageStateNewer(STORAGE_KEYS.VERSION_FILES)) {
          const elements = excalidrawAPI.getSceneElementsIncludingDeleted();
          const currFiles = excalidrawAPI.getFiles();
          const fileIds =
            elements?.reduce((acc, element) => {
              if (
                isInitializedImageElement(element) &&
                // only load and update images that aren't already loaded
                !currFiles[element.fileId]
              ) {
                return acc.concat(element.fileId);
              }
              return acc;
            }, [] as FileId[]) || [];
          if (fileIds.length) {
            LocalData.fileStorage
              .getFiles(fileIds)
              .then(({ loadedFiles, erroredFiles }) => {
                if (loadedFiles.length) {
                  excalidrawAPI.addFiles(loadedFiles);
                }
                updateStaleImageStatuses({
                  excalidrawAPI,
                  erroredFiles,
                  elements: excalidrawAPI.getSceneElementsIncludingDeleted(),
                });
              });
          }
        }
      }
    }, SYNC_BROWSER_TABS_TIMEOUT);

    const onUnload = () => {
      LocalData.flushSave();
    };

    const visibilityChange = (event: FocusEvent | Event) => {
      if (event.type === EVENT.BLUR || document.hidden) {
        LocalData.flushSave();
      }
      if (
        event.type === EVENT.VISIBILITY_CHANGE ||
        event.type === EVENT.FOCUS
      ) {
        syncData();
      }
    };

    window.addEventListener(EVENT.HASHCHANGE, onHashChange, false);
    // pagehide substitui unload (o Chrome avisa que unload está obsoleto)
    window.addEventListener("pagehide", onUnload, false);
    window.addEventListener(EVENT.BLUR, visibilityChange, false);
    document.addEventListener(EVENT.VISIBILITY_CHANGE, visibilityChange, false);
    window.addEventListener(EVENT.FOCUS, visibilityChange, false);
    return () => {
      window.removeEventListener(EVENT.HASHCHANGE, onHashChange, false);
      window.removeEventListener("pagehide", onUnload, false);
      window.removeEventListener(EVENT.BLUR, visibilityChange, false);
      window.removeEventListener(EVENT.FOCUS, visibilityChange, false);
      document.removeEventListener(
        EVENT.VISIBILITY_CHANGE,
        visibilityChange,
        false,
      );
      clearTimeout(titleTimeout);
    };
  }, [isCollabDisabled, collabAPI, excalidrawAPI, setLangCode]);

  useEffect(() => {
    const unloadHandler = (event: BeforeUnloadEvent) => {
      LocalData.flushSave();

      if (
        excalidrawAPI &&
        LocalData.fileStorage.shouldPreventUnload(
          excalidrawAPI.getSceneElements(),
        )
      ) {
        if (import.meta.env.VITE_APP_DISABLE_PREVENT_UNLOAD !== "true") {
          preventUnload(event);
        } else {
          console.warn(
            "preventing unload disabled (VITE_APP_DISABLE_PREVENT_UNLOAD)",
          );
        }
      }
    };
    window.addEventListener(EVENT.BEFORE_UNLOAD, unloadHandler);
    return () => {
      window.removeEventListener(EVENT.BEFORE_UNLOAD, unloadHandler);
    };
  }, [excalidrawAPI]);

  useEffect(() => {
    if (!excalidrawAPI) {
      return;
    }
    const messageHandler = (event: MessageEvent<string>) => {
      if (event.data === NEED_DATA_MESSAGE) {
        channel.postMessage({
          elements: excalidrawAPI.getSceneElements(),
          appState: excalidrawAPI.getAppState(),
        });
      }
    };
    const channel = new BroadcastChannel(ELEMENTS_CHANNEL_NAME);
    channel.addEventListener("message", messageHandler);
    return () => {
      channel.removeEventListener("message", messageHandler);
    };
  }, [excalidrawAPI]);

  const onChange = (
    elements: readonly OrderedExcalidrawElement[],
    appState: AppState,
    files: BinaryFiles,
  ) => {
    if (collabAPI?.isCollaborating()) {
      collabAPI.syncElements(elements);
    }

    // this check is redundant, but since this is a hot path, it's best
    // not to evaludate the nested expression every time
    if (!LocalData.isSavePaused()) {
      LocalData.save(elements, appState, files, () => {
        if (excalidrawAPI) {
          let didChange = false;

          const elements = excalidrawAPI
            .getSceneElementsIncludingDeleted()
            .map((element) => {
              if (
                LocalData.fileStorage.shouldUpdateImageElementStatus(element)
              ) {
                const newElement = newElementWith(element, { status: "saved" });
                if (newElement !== element) {
                  didChange = true;
                }
                return newElement;
              }
              return element;
            });

          if (didChange) {
            excalidrawAPI.updateScene({
              elements,
              captureUpdate: CaptureUpdateAction.NEVER,
            });
          }
        }
      });
    }

    // Render the debug scene if the debug canvas is available
    if (debugCanvasRef.current && excalidrawAPI) {
      debugRenderer(
        debugCanvasRef.current,
        appState,
        window.devicePixelRatio,
        () => forceRefresh((prev) => !prev),
      );
    }
  };

  const [latestShareableLink, setLatestShareableLink] = useState<string | null>(
    null,
  );

  const onExportToBackend = async (
    exportedElements: readonly NonDeletedExcalidrawElement[],
    appState: Partial<AppState>,
    files: BinaryFiles,
  ) => {
    if (exportedElements.length === 0) {
      throw new Error(t("alerts.cannotExportEmptyCanvas"));
    }
    try {
      const { url, errorMessage } = await exportToBackend(
        exportedElements,
        {
          ...appState,
          viewBackgroundColor: appState.exportBackground
            ? appState.viewBackgroundColor
            : getDefaultAppState().viewBackgroundColor,
        },
        files,
      );

      if (errorMessage) {
        throw new Error(errorMessage);
      }

      if (url) {
        setLatestShareableLink(url);
      }
    } catch (error: any) {
      if (error.name !== "AbortError") {
        const { width, height } = appState;
        console.error(error, {
          width,
          height,
          devicePixelRatio: window.devicePixelRatio,
        });
        throw new Error(error.message);
      }
    }
  };

  const renderCustomStats = (
    elements: readonly NonDeletedExcalidrawElement[],
    appState: UIAppState,
  ) => {
    return (
      <CustomStats
        setToast={(message) => excalidrawAPI!.setToast({ message })}
        appState={appState}
        elements={elements}
      />
    );
  };

  const isOffline = useAtomValue(isOfflineAtom);

  const onCollabDialogOpen = useCallback(
    () => setShareDialogState({ isOpen: true, type: "collaborationOnly" }),
    [setShareDialogState],
  );

  // browsers generally prevent infinite self-embedding, there are
  // cases where it still happens, and while we disallow self-embedding
  // by not whitelisting our own origin, this serves as an additional guard
  // Botão Animação na barra de ferramentas vertical (antes de "mais ferramentas").
  const renderToolbarExtra = useCallback(
    () =>
      excalidrawAPI && !mostrarInicio && !apresentacao ? (
        <AnimacaoMenu
          excalidrawAPI={excalidrawAPI}
          onVisualizar={() => {
            // reusa a apresentação a partir do passo atual
            window.location.hash = `#presentation=${passoAtualNoEditor()}`;
          }}
        />
      ) : null,
    [excalidrawAPI, mostrarInicio, apresentacao, passoAtualNoEditor],
  );

  if (isSelfEmbedding) {
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          textAlign: "center",
          height: "100%",
        }}
      >
        <h1>I'm not a pretzel!</h1>
      </div>
    );
  }

  const ExcalidrawPlusCommand = {
    label: "Excalidraw+",
    category: DEFAULT_CATEGORIES.links,
    predicate: true,
    icon: <div style={{ width: 14 }}>{ExcalLogo}</div>,
    keywords: ["plus", "cloud", "server"],
    perform: () => {
      window.open(
        `${
          import.meta.env.VITE_APP_PLUS_LP
        }/plus?utm_source=excalidraw&utm_medium=app&utm_content=command_palette`,
        "_blank",
      );
    },
  };
  const ExcalidrawPlusAppCommand = {
    label: "Sign up",
    category: DEFAULT_CATEGORIES.links,
    predicate: true,
    icon: <div style={{ width: 14 }}>{ExcalLogo}</div>,
    keywords: [
      "excalidraw",
      "plus",
      "cloud",
      "server",
      "signin",
      "login",
      "signup",
    ],
    perform: () => {
      window.open(
        `${
          import.meta.env.VITE_APP_PLUS_APP
        }?utm_source=excalidraw&utm_medium=app&utm_content=command_palette`,
        "_blank",
      );
    },
  };

  return (
    <div
      style={{ height: "100%" }}
      className={clsx("excalidraw-app", {
        "is-collaborating": isCollaborating,
      })}
    >
      <AulasMenu
        currentAula={currentAula}
        onSelectAula={handleSelectAula}
        onApresentarOutraGuia={apresentarEmOutraGuia}
        onSalvarComo={MODO_PUBLICO ? undefined : handleSalvarComo}
        pastaAulas={pastaAulas}
        onChangePasta={
          MODO_PUBLICO
            ? undefined
            : (pasta) => {
                setPastaAulas(pasta);
                salvarPastaAulas(pasta);
              }
        }
        config={lousaConfig}
        onChangeConfig={handleChangeConfig}
        onVoltarInicio={() => {
          // limpa ?aula= e #presentation, senão o F5 reabre a aula
          window.history.replaceState({}, APP_NAME, window.location.pathname);
          setMostrarInicio(true);
        }}
      />
      <ConfirmacaoVinculo />
      {mostrarInicio && (
        <TelaInicial
          onAbrirAula={handleAbrirArquivo}
          onAbrirPasta={handleAbrirPasta}
          onNovoQuadro={handleNovoQuadro}
          onAbrirRecente={handleSelectAula}
          onDispensar={() => setMostrarInicio(false)}
          pronta={!!excalidrawAPI}
        />
      )}
      <Excalidraw
        excalidrawAPI={excalidrawRefCallback}
        onChange={onChange}
        initialData={initialStatePromiseRef.current.promise}
        isCollaborating={isCollaborating}
        onPointerUpdate={collabAPI?.onPointerUpdate}
        UIOptions={{
          canvasActions: {
            toggleTheme: true,
            export: {
              onExportToBackend,
              renderCustomUI:
                isPlusEnabled && excalidrawAPI
                  ? (elements, appState, files) => {
                      return (
                        <ExportToExcalidrawPlus
                          elements={elements}
                          appState={appState}
                          files={files}
                          name={excalidrawAPI.getName()}
                          onError={(error) => {
                            excalidrawAPI?.updateScene({
                              appState: {
                                errorMessage: error.message,
                              },
                            });
                          }}
                          onSuccess={() => {
                            excalidrawAPI.updateScene({
                              appState: { openDialog: null },
                            });
                          }}
                        />
                      );
                    }
                  : undefined,
            },
          },
        }}
        langCode={langCode}
        renderCustomStats={renderCustomStats}
        detectScroll={false}
        handleKeyboardGlobally={true}
        autoFocus={true}
        theme={editorTheme}
        renderToolbarExtra={renderToolbarExtra}
        renderTopRightUI={(isMobile) => {
          if (isMobile || !collabAPI || isCollabDisabled) {
            return null;
          }
          return (
            <div className="top-right-ui">
              {collabError.message && <CollabError collabError={collabError} />}
              <LiveCollaborationTrigger
                isCollaborating={isCollaborating}
                onSelect={() =>
                  setShareDialogState({ isOpen: true, type: "share" })
                }
              />
            </div>
          );
        }}
        onLinkOpen={(element, event) => {
          if (element.link && isElementLink(element.link)) {
            event.preventDefault();
            excalidrawAPI?.scrollToContent(element.link, { animate: true });
          }
        }}
      >
        <AppMainMenu
          onCollabDialogOpen={onCollabDialogOpen}
          isCollaborating={isCollaborating}
          isCollabEnabled={!isCollabDisabled}
          theme={appTheme}
          setTheme={(theme) => setAppTheme(theme)}
          refresh={() => forceRefresh((prev) => !prev)}
        />
        <AppWelcomeScreen
          onCollabDialogOpen={onCollabDialogOpen}
          isCollabEnabled={!isCollabDisabled}
        />
        <OverwriteConfirmDialog>
          <OverwriteConfirmDialog.Actions.ExportToImage />
          <OverwriteConfirmDialog.Actions.SaveToDisk />
          {excalidrawAPI && (
            <OverwriteConfirmDialog.Action
              title={t("overwriteConfirm.action.excalidrawPlus.title")}
              actionLabel={t("overwriteConfirm.action.excalidrawPlus.button")}
              onClick={() => {
                exportToExcalidrawPlus(
                  excalidrawAPI.getSceneElements(),
                  excalidrawAPI.getAppState(),
                  excalidrawAPI.getFiles(),
                  excalidrawAPI.getName(),
                );
              }}
            >
              {t("overwriteConfirm.action.excalidrawPlus.description")}
            </OverwriteConfirmDialog.Action>
          )}
        </OverwriteConfirmDialog>
        <AppFooter onChange={() => excalidrawAPI?.refresh()} />
        {excalidrawAPI && <AIComponents excalidrawAPI={excalidrawAPI} />}

        <TTDDialogTrigger />
        {isCollaborating && isOffline && (
          <div className="collab-offline-warning">
            {t("alerts.collabOfflineWarning")}
          </div>
        )}
        {latestShareableLink && (
          <ShareableLinkDialog
            link={latestShareableLink}
            onCloseRequest={() => setLatestShareableLink(null)}
            setErrorMessage={setErrorMessage}
          />
        )}
        {excalidrawAPI && !isCollabDisabled && (
          <Collab excalidrawAPI={excalidrawAPI} />
        )}
        {excalidrawAPI && <DuplicationHandler excalidrawAPI={excalidrawAPI} />}

        <ShareDialog
          collabAPI={collabAPI}
          onExportToBackend={async () => {
            if (excalidrawAPI) {
              try {
                await onExportToBackend(
                  excalidrawAPI.getSceneElements(),
                  excalidrawAPI.getAppState(),
                  excalidrawAPI.getFiles(),
                );
              } catch (error: any) {
                setErrorMessage(error.message);
              }
            }
          }}
        />

        {errorMessage && (
          <ErrorDialog onClose={() => setErrorMessage("")}>
            {errorMessage}
          </ErrorDialog>
        )}

        <CommandPalette
          customCommandPaletteItems={[
            {
              label: t("labels.liveCollaboration"),
              category: DEFAULT_CATEGORIES.app,
              keywords: [
                "team",
                "multiplayer",
                "share",
                "public",
                "session",
                "invite",
              ],
              icon: usersIcon,
              perform: () => {
                setShareDialogState({
                  isOpen: true,
                  type: "collaborationOnly",
                });
              },
            },
            {
              label: t("roomDialog.button_stopSession"),
              category: DEFAULT_CATEGORIES.app,
              predicate: () => !!collabAPI?.isCollaborating(),
              keywords: [
                "stop",
                "session",
                "end",
                "leave",
                "close",
                "exit",
                "collaboration",
              ],
              perform: () => {
                if (collabAPI) {
                  collabAPI.stopCollaboration();
                  if (!collabAPI.isCollaborating()) {
                    setShareDialogState({ isOpen: false });
                  }
                }
              },
            },
            {
              label: t("labels.share"),
              category: DEFAULT_CATEGORIES.app,
              predicate: true,
              icon: share,
              keywords: [
                "link",
                "shareable",
                "readonly",
                "export",
                "publish",
                "snapshot",
                "url",
                "collaborate",
                "invite",
              ],
              perform: async () => {
                setShareDialogState({ isOpen: true, type: "share" });
              },
            },
            {
              label: "GitHub",
              icon: GithubIcon,
              category: DEFAULT_CATEGORIES.links,
              predicate: true,
              keywords: [
                "issues",
                "bugs",
                "requests",
                "report",
                "features",
                "social",
                "community",
              ],
              perform: () => {
                window.open(
                  "https://github.com/excalidraw/excalidraw",
                  "_blank",
                  "noopener noreferrer",
                );
              },
            },
            {
              label: t("labels.followUs"),
              icon: XBrandIcon,
              category: DEFAULT_CATEGORIES.links,
              predicate: true,
              keywords: ["twitter", "contact", "social", "community"],
              perform: () => {
                window.open(
                  "https://x.com/excalidraw",
                  "_blank",
                  "noopener noreferrer",
                );
              },
            },
            {
              label: t("labels.discordChat"),
              category: DEFAULT_CATEGORIES.links,
              predicate: true,
              icon: DiscordIcon,
              keywords: [
                "chat",
                "talk",
                "contact",
                "bugs",
                "requests",
                "report",
                "feedback",
                "suggestions",
                "social",
                "community",
              ],
              perform: () => {
                window.open(
                  "https://discord.gg/UexuTaE",
                  "_blank",
                  "noopener noreferrer",
                );
              },
            },
            {
              label: "YouTube",
              icon: youtubeIcon,
              category: DEFAULT_CATEGORIES.links,
              predicate: true,
              keywords: ["features", "tutorials", "howto", "help", "community"],
              perform: () => {
                window.open(
                  "https://youtube.com/@excalidraw",
                  "_blank",
                  "noopener noreferrer",
                );
              },
            },
            ...(isPlusEnabled
              ? [
                  ...(isExcalidrawPlusSignedUser
                    ? [
                        {
                          ...ExcalidrawPlusAppCommand,
                          label: "Sign in / Go to Excalidraw+",
                        },
                      ]
                    : [ExcalidrawPlusCommand, ExcalidrawPlusAppCommand]),
                  {
                    label: t("overwriteConfirm.action.excalidrawPlus.button"),
                    category: DEFAULT_CATEGORIES.export,
                    icon: exportToPlus,
                    predicate: true,
                    keywords: ["plus", "export", "save", "backup"],
                    perform: () => {
                      if (excalidrawAPI) {
                        exportToExcalidrawPlus(
                          excalidrawAPI.getSceneElements(),
                          excalidrawAPI.getAppState(),
                          excalidrawAPI.getFiles(),
                          excalidrawAPI.getName(),
                        );
                      }
                    },
                  },
                ]
              : []),
            {
              ...CommandPalette.defaultItems.toggleTheme,
              perform: () => {
                setAppTheme(
                  editorTheme === THEME.DARK ? THEME.LIGHT : THEME.DARK,
                );
              },
            },
            {
              label: t("labels.installPWA"),
              category: DEFAULT_CATEGORIES.app,
              predicate: () => !!pwaEvent,
              perform: () => {
                if (pwaEvent) {
                  pwaEvent.prompt();
                  pwaEvent.userChoice.then(() => {
                    // event cannot be reused, but we'll hopefully
                    // grab new one as the event should be fired again
                    pwaEvent = null;
                  });
                }
              },
            },
          ]}
        />
        {isVisualDebuggerEnabled() && excalidrawAPI && (
          <DebugCanvas
            appState={excalidrawAPI.getAppState()}
            scale={window.devicePixelRatio}
            ref={debugCanvasRef}
          />
        )}
      </Excalidraw>
      {excalidrawAPI && (
        <CaminhoOverlay
          excalidrawAPI={excalidrawAPI}
          enabled={lousaConfig.mostrarCaminho && !apresentacao}
        />
      )}
      {excalidrawAPI && (
        <NavegadorEditor
          excalidrawAPI={excalidrawAPI}
          onNovoPasso={handleNovoPasso}
          onNovoPassoComFoco={handleNovoPassoComFoco}
          onNovaSecao={() => handleNovaSecao("baixo")}
          onNovaSecaoDirecao={handleNovaSecao}
          onTelaInicial={handleTelaInicial}
          onSlideFinal={handleSlideFinal}
          onToggleFluxo={handleToggleFluxo}
        />
      )}
      {apresentacao && excalidrawAPI && (
        <ApresentacaoSobreposta
          key={apresentacao.chave}
          excalidrawAPI={excalidrawAPI}
          passoInicial={apresentacao.passo}
          telaCheia={lousaConfig.telaCheia}
          onSair={sairDaApresentacao}
          onFrameChange={handleFrameChangeApresentacao}
          onSelectAula={handleAulaNaApresentacao}
          currentAula={currentAula}
        />
      )}
    </div>
  );
};

const ExcalidrawApp = () => {
  const isCloudExportWindow =
    window.location.pathname === "/excalidraw-plus-export";
  // Link #presentation=N aberto direto (ou "Apresentar em outra guia"):
  // só a apresentação, que pede a cena à guia do editor.
  const [presentation, setPresentation] = useState(() =>
    isPresentationLink(window.location.href),
  );
  const sairDaGuiaDeApresentacao = useCallback(() => {
    // Volta ao editor nesta guia, lendo a cena salva no navegador
    // (sem ?aula=, para não trocar a cena da outra guia pelo arquivo).
    window.history.replaceState({}, APP_NAME, window.location.pathname);
    setPresentation(false);
  }, []);
  if (isCloudExportWindow) {
    return <ExcalidrawPlusIframeExport />;
  }
  // Celular como controle remoto da apresentação (?controle=<sala>)
  const salaControle = new URLSearchParams(window.location.search).get(
    "controle",
  );
  if (salaControle) {
    return <TelaControle sala={salaControle} />;
  }

  return (
    <TopErrorBoundary>
      <Provider store={appJotaiStore}>
        {presentation ? (
          <Presentation onExit={sairDaGuiaDeApresentacao} />
        ) : (
          <ExcalidrawWrapper />
        )}
      </Provider>
    </TopErrorBoundary>
  );
};

export default ExcalidrawApp;
