import { spawn } from "child_process";
import fs from "fs";
import path from "path";
import type { Plugin } from "vite";
import {
  PASTA_PADRAO,
  atualizarRecentes,
  caminhoDentro,
  caminhoRelativoSeguro,
  lerPastaAulas,
  nomeAulaSeguro,
  pastaPermitida,
} from "./lousa/pastaAulas";
import { extrairMetaAula } from "./lousa/metaAula";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import svgrPlugin from "vite-plugin-svgr";
import { ViteEjsPlugin } from "vite-plugin-ejs";
import { VitePWA } from "vite-plugin-pwa";
import checker from "vite-plugin-checker";
import { createHtmlPlugin } from "vite-plugin-html";
import Sitemap from "vite-plugin-sitemap";
import { woff2BrowserPlugin } from "../scripts/woff2/woff2-vite-plugins";
const collectAulaFiles = (dir: string, baseDir: string): string[] => {
  if (!fs.existsSync(dir)) {
    return [];
  }
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectAulaFiles(fullPath, baseDir));
    } else if (
      entry.isFile() &&
      (entry.name.endsWith(".excalidraw") ||
        entry.name.endsWith(".excalidraw.md"))
    ) {
      results.push(path.relative(baseDir, fullPath).replace(/\\/g, "/"));
    }
  }
  return results.sort((a, b) => a.localeCompare(b));
};

const lousaAulasPlugin = (): Plugin => {
  const projetoDir = path.resolve(__dirname, "..");
  const configFile = path.resolve(projetoDir, "lousa-config.json");

  const lerConfigArquivo = (): Record<string, unknown> => {
    try {
      const data = JSON.parse(fs.readFileSync(configFile, "utf8"));
      if (data && typeof data === "object" && !Array.isArray(data)) {
        return data;
      }
    } catch {
      // arquivo ainda não existe
    }
    return {};
  };

  const gravarConfigArquivo = (data: Record<string, unknown>) => {
    fs.writeFileSync(configFile, JSON.stringify(data, null, 2));
  };

  const diretorioAulas = (): string => {
    const pasta = lerPastaAulas(lerConfigArquivo());
    const dir = path.isAbsolute(pasta)
      ? path.resolve(pasta)
      : path.resolve(projetoDir, pasta);
    if (!pastaPermitida(dir)) {
      return path.resolve(projetoDir, PASTA_PADRAO);
    }
    fs.mkdirSync(dir, { recursive: true });
    return dir;
  };

  const lerBody = (
    req: any,
    limite: number,
    aoTerminar: (body: string) => void,
  ) => {
    let body = "";
    req.on("data", (chunk: Buffer) => {
      body += chunk;
      if (body.length > limite) {
        req.destroy();
      }
    });
    req.on("end", () => aoTerminar(body));
  };

  return {
    name: "lousa-aulas-server",
    configureServer(server) {
      // Serviço local do run.bat. Só o Vite em localhost chega aqui, e só
      // lê ou grava dentro da pasta de aulas configurada.
      server.middlewares.use("/lousa-config", (req, res) => {
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        if (req.method === "GET") {
          try {
            res.end(fs.readFileSync(configFile, "utf8"));
          } catch {
            res.end("{}");
          }
          return;
        }
        if (req.method === "PUT") {
          lerBody(req, 10_000, (body) => {
            try {
              const data = JSON.parse(body);
              if (!data || typeof data !== "object" || Array.isArray(data)) {
                throw new Error("formato inválido");
              }
              const patch = { ...(data as Record<string, unknown>) };
              delete patch.recentes;
              gravarConfigArquivo({ ...lerConfigArquivo(), ...patch });
              res.end("{}");
            } catch {
              res.statusCode = 400;
              res.end("{}");
            }
          });
          return;
        }
        res.statusCode = 405;
        res.end("{}");
      });

      server.middlewares.use("/lousa/recente", (req, res) => {
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.end("{}");
          return;
        }
        lerBody(req, 10_000, (body) => {
          try {
            const data = JSON.parse(body);
            const pathRelativo = caminhoRelativoSeguro(
              String(data?.path ?? ""),
            );
            if (!pathRelativo) {
              throw new Error("caminho inválido");
            }
            const atual = lerConfigArquivo();
            gravarConfigArquivo({
              ...atual,
              recentes: atualizarRecentes(
                Array.isArray(atual.recentes) ? atual.recentes : [],
                pathRelativo,
                new Date().toISOString(),
              ),
            });
            res.setHeader("Content-Type", "application/json; charset=utf-8");
            res.end("{}");
          } catch {
            res.statusCode = 400;
            res.end("{}");
          }
        });
      });

      server.middlewares.use("/lousa/abrir-pasta", (req, res) => {
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.end("{}");
          return;
        }
        const dir = diretorioAulas();
        const comando =
          process.platform === "win32"
            ? { cmd: "explorer.exe", args: [dir] }
            : process.platform === "darwin"
            ? { cmd: "open", args: [dir] }
            : { cmd: "xdg-open", args: [dir] };
        spawn(comando.cmd, comando.args, {
          detached: true,
          stdio: "ignore",
        }).unref();
        res.end("{}");
      });

      // "Abrir Aulas": a janela Abrir do Windows, já na pasta de aulas.
      // O navegador não consegue abrir o seletor numa pasta qualquer; o
      // servidor local consegue. Devolve o caminho relativo da aula escolhida
      // ou, se ela estiver fora da pasta, o conteúdo do arquivo.
      server.middlewares.use("/lousa/escolher-aula", (req, res) => {
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.end("{}");
          return;
        }
        if (process.platform !== "win32") {
          res.statusCode = 501;
          res.end(JSON.stringify({ erro: "Só disponível no Windows." }));
          return;
        }
        const dir = diretorioAulas();
        // A janela Abrir ficava invisível (o clique parecia não fazer nada e o
        // PowerShell ficava esperando): com windowsHide o Windows esconde a
        // primeira janela que o processo mostra. Agora sem windowsHide (o
        // PowerShell usa o console do run.bat, sem janela preta nova) e com um
        // formulário fora da tela, no topo, que é mostrado primeiro e serve de
        // dono, para a janela Abrir aparecer na frente do navegador.
        const script = [
          "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8",
          "Add-Type -AssemblyName System.Windows.Forms",
          "$dono = New-Object System.Windows.Forms.Form",
          "$dono.ShowInTaskbar = $false",
          "$dono.FormBorderStyle = 'None'",
          "$dono.StartPosition = 'Manual'",
          "$dono.Location = New-Object System.Drawing.Point(-32000, -32000)",
          "$dono.Size = New-Object System.Drawing.Size(1, 1)",
          "$dono.Show()",
          "$dono.Hide()",
          "$dono.TopMost = $true",
          "$dono.Show()",
          "$dono.Activate()",
          "$d = New-Object System.Windows.Forms.OpenFileDialog",
          "$d.Title = 'Abrir aula'",
          "$d.InitialDirectory = $env:LOUSA_PASTA_AULAS",
          "$d.Filter = 'Aulas (*.excalidraw)|*.excalidraw;*.excalidraw.md|Todos os arquivos|*.*'",
          "if ($d.ShowDialog($dono) -eq 'OK') { [Console]::Out.Write($d.FileName) }",
          "$dono.Dispose()",
        ].join("; ");
        const filho = spawn(
          "powershell.exe",
          ["-NoProfile", "-STA", "-NonInteractive", "-Command", script],
          { env: { ...process.env, LOUSA_PASTA_AULAS: dir } },
        );
        let saida = "";
        filho.stdout.on("data", (chunk: Buffer) => {
          saida += chunk.toString("utf8");
        });
        let erros = "";
        filho.stderr.on("data", (chunk: Buffer) => {
          erros += chunk.toString("utf8");
        });
        filho.on("error", () => {
          res.statusCode = 500;
          res.end(JSON.stringify({ erro: "Não foi possível abrir a janela." }));
        });
        filho.on("close", (codigo) => {
          if (erros.trim()) {
            console.error(
              `[lousa] Abrir Aulas: erro ao abrir a janela (código ${codigo}):
${erros.trim()}`,
            );
          }
          const escolhido = saida.trim();
          if (!escolhido) {
            res.end(JSON.stringify({ cancelado: true }));
            return;
          }
          const resolvido = path.resolve(escolhido);
          if (caminhoDentro(dir, resolvido)) {
            res.end(
              JSON.stringify({
                path: path.relative(dir, resolvido).split(path.sep).join("/"),
              }),
            );
            return;
          }
          try {
            res.end(
              JSON.stringify({
                nome: path.basename(resolvido),
                conteudo: fs.readFileSync(resolvido, "utf8"),
              }),
            );
          } catch {
            res.statusCode = 500;
            res.end(
              JSON.stringify({ erro: "Não foi possível ler o arquivo." }),
            );
          }
        });
      });

      server.middlewares.use("/lousa/salvar", (req, res) => {
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.end("{}");
          return;
        }
        lerBody(req, 30_000_000, (body) => {
          try {
            const data = JSON.parse(body);
            const relativo = nomeAulaSeguro(String(data?.nome ?? ""));
            if (!relativo || typeof data?.conteudo !== "string") {
              throw new Error("aula inválida");
            }
            const dir = diretorioAulas();
            const destino = path.resolve(dir, relativo);
            if (!caminhoDentro(dir, destino)) {
              throw new Error("fora da pasta");
            }
            fs.mkdirSync(path.dirname(destino), { recursive: true });
            fs.writeFileSync(destino, data.conteudo);
            const atual = lerConfigArquivo();
            gravarConfigArquivo({
              ...atual,
              recentes: atualizarRecentes(
                Array.isArray(atual.recentes) ? atual.recentes : [],
                relativo,
                new Date().toISOString(),
              ),
            });
            res.setHeader("Content-Type", "application/json; charset=utf-8");
            res.end(JSON.stringify({ path: relativo.replace(/\\/g, "/") }));
          } catch {
            res.statusCode = 400;
            res.end("{}");
          }
        });
      });

      server.middlewares.use("/aulas", (req, res, next) => {
        const aulasDir = diretorioAulas();
        if (!req.url || req.method !== "GET") {
          return next();
        }

        const rawPath = decodeURIComponent(req.url.split("?")[0]).replace(
          /^\/+/,
          "",
        );
        if (!rawPath) {
          res.statusCode = 404;
          res.end("Aula não especificada");
          return;
        }

        if (rawPath === "index.json") {
          const files = collectAulaFiles(aulasDir, aulasDir);
          const list = files.map((relPath) => {
            const fullPath = path.join(aulasDir, relPath);
            const fallback = path
              .basename(relPath)
              .replace(/\.excalidraw(\.md)?$/, "");
            const content = fs.readFileSync(fullPath, "utf8");
            return {
              path: relPath,
              ...extrairMetaAula(content, fallback),
              modificadoEm: fs.statSync(fullPath).mtime.toISOString(),
            };
          });
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.end(JSON.stringify(list));
          return;
        }

        const resolved = path.resolve(aulasDir, rawPath);
        if (!caminhoDentro(aulasDir, resolved) || resolved === aulasDir) {
          res.statusCode = 403;
          res.end("Acesso negado");
          return;
        }

        if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
          res.statusCode = 404;
          res.end("Aula não encontrada");
          return;
        }

        const contentType = resolved.endsWith(".md")
          ? "text/markdown; charset=utf-8"
          : "application/json; charset=utf-8";
        res.setHeader("Content-Type", contentType);
        fs.createReadStream(resolved).pipe(res);
      });
    },
  };
};

// Build publicado (GitHub Pages): copia as aulas e gera `aulas/index.json`
// no mesmo formato do servidor de desenvolvimento.
const lousaAulasEstaticasPlugin = (): Plugin => ({
  name: "lousa-aulas-estaticas",
  apply: "build",
  generateBundle() {
    const aulasDir = path.resolve(__dirname, "..", PASTA_PADRAO);
    const lista = collectAulaFiles(aulasDir, aulasDir).map((relPath) => {
      const content = fs.readFileSync(path.join(aulasDir, relPath), "utf8");
      this.emitFile({
        type: "asset",
        fileName: `aulas/${relPath}`,
        source: content,
      });
      const fallback = path
        .basename(relPath)
        .replace(/\.excalidraw(\.md)?$/, "");
      return { path: relPath, ...extrairMetaAula(content, fallback) };
    });
    this.emitFile({
      type: "asset",
      fileName: "aulas/index.json",
      source: JSON.stringify(lista),
    });
  },
});

export default defineConfig(({ mode }) => {
  // To load .env variables
  const envVars = loadEnv(mode, `../`);
  // https://vitejs.dev/config/
  return {
    base: envVars.VITE_LOUSA_BASE || "/",
    server: {
      port: Number(envVars.VITE_APP_PORT || 3000),
      // open the browser
      open: true,
    },
    // We need to specify the envDir since now there are no
    //more located in parallel with the vite.config.ts file but in parent dir
    envDir: "../",
    resolve: {
      alias: [
        {
          find: /^@excalidraw\/common$/,
          replacement: path.resolve(
            __dirname,
            "../packages/common/src/index.ts",
          ),
        },
        {
          find: /^@excalidraw\/common\/(.*?)/,
          replacement: path.resolve(__dirname, "../packages/common/src/$1"),
        },
        {
          find: /^@excalidraw\/element$/,
          replacement: path.resolve(
            __dirname,
            "../packages/element/src/index.ts",
          ),
        },
        {
          find: /^@excalidraw\/element\/(.*?)/,
          replacement: path.resolve(__dirname, "../packages/element/src/$1"),
        },
        {
          find: /^@excalidraw\/excalidraw$/,
          replacement: path.resolve(
            __dirname,
            "../packages/excalidraw/index.tsx",
          ),
        },
        {
          find: /^@excalidraw\/excalidraw\/(.*?)/,
          replacement: path.resolve(__dirname, "../packages/excalidraw/$1"),
        },
        {
          find: /^@excalidraw\/math$/,
          replacement: path.resolve(__dirname, "../packages/math/src/index.ts"),
        },
        {
          find: /^@excalidraw\/math\/(.*?)/,
          replacement: path.resolve(__dirname, "../packages/math/src/$1"),
        },
        {
          find: /^@excalidraw\/utils$/,
          replacement: path.resolve(
            __dirname,
            "../packages/utils/src/index.ts",
          ),
        },
        {
          find: /^@excalidraw\/utils\/(.*?)/,
          replacement: path.resolve(__dirname, "../packages/utils/src/$1"),
        },
      ],
    },
    build: {
      outDir: "build",
      rollupOptions: {
        output: {
          assetFileNames(chunkInfo) {
            if (chunkInfo?.name?.endsWith(".woff2")) {
              const family = chunkInfo.name.split("-")[0];
              return `fonts/${family}/[name][extname]`;
            }

            return "assets/[name]-[hash][extname]";
          },
          // Creating separate chunk for locales except for en and percentages.json so they
          // can be cached at runtime and not merged with
          // app precache. en.json and percentages.json are needed for first load
          // or fallback hence not clubbing with locales so first load followed by offline mode works fine. This is how CRA used to work too.
          manualChunks(id) {
            if (
              id.includes("packages/excalidraw/locales") &&
              id.match(/en.json|percentages.json/) === null
            ) {
              const index = id.indexOf("locales/");
              // Taking the substring after "locales/"
              return `locales/${id.substring(index + 8)}`;
            }
          },
        },
      },
      sourcemap: true,
      // don't auto-inline small assets (i.e. fonts hosted on CDN)
      assetsInlineLimit: 0,
    },
    plugins: [
      Sitemap({
        hostname: "https://excalidraw.com",
        outDir: "build",
        changefreq: "monthly",
        // its static in public folder
        generateRobotsTxt: false,
      }),
      woff2BrowserPlugin(),
      lousaAulasEstaticasPlugin(),
      react(),
      checker({
        typescript: true,
        eslint:
          envVars.VITE_APP_ENABLE_ESLINT === "false"
            ? undefined
            : { lintCommand: 'eslint "./**/*.{js,ts,tsx}"' },
        overlay: {
          initialIsOpen: envVars.VITE_APP_COLLAPSE_OVERLAY === "false",
          badgeStyle: "margin-bottom: 4rem; margin-left: 1rem",
        },
      }),
      svgrPlugin(),
      ViteEjsPlugin(),
      VitePWA({
        registerType: "autoUpdate",
        devOptions: {
          /* set this flag to true to enable in Development mode */
          enabled: envVars.VITE_APP_ENABLE_PWA === "true",
        },

        workbox: {
          // don't precache fonts, locales and separate chunks
          globIgnores: [
            "fonts.css",
            "**/locales/**",
            "service-worker.js",
            "**/*.chunk-*.js",
          ],
          runtimeCaching: [
            {
              urlPattern: new RegExp(".+.woff2"),
              handler: "CacheFirst",
              options: {
                cacheName: "fonts",
                expiration: {
                  maxEntries: 1000,
                  maxAgeSeconds: 60 * 60 * 24 * 90, // 90 days
                },
                cacheableResponse: {
                  // 0 to cache "opaque" responses from cross-origin requests (i.e. CDN)
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: new RegExp("fonts.css"),
              handler: "StaleWhileRevalidate",
              options: {
                cacheName: "fonts",
                expiration: {
                  maxEntries: 50,
                },
              },
            },
            {
              urlPattern: new RegExp("locales/[^/]+.js"),
              handler: "CacheFirst",
              options: {
                cacheName: "locales",
                expiration: {
                  maxEntries: 50,
                  maxAgeSeconds: 60 * 60 * 24 * 30, // <== 30 days
                },
              },
            },
            {
              urlPattern: new RegExp(".chunk-.+.js"),
              handler: "CacheFirst",
              options: {
                cacheName: "chunk",
                expiration: {
                  maxEntries: 50,
                  maxAgeSeconds: 60 * 60 * 24 * 90, // <== 90 days
                },
              },
            },
          ],
        },
        manifest: {
          short_name: "Lousa",
          name: "Lousa",
          description:
            "Excalidraw is a whiteboard tool that lets you easily sketch diagrams that have a hand-drawn feel to them.",
          icons: [
            {
              src: "android-chrome-192x192.png",
              sizes: "192x192",
              type: "image/png",
            },
            {
              src: "apple-touch-icon.png",
              type: "image/png",
              sizes: "180x180",
            },
            {
              src: "favicon-32x32.png",
              sizes: "32x32",
              type: "image/png",
            },
            {
              src: "favicon-16x16.png",
              sizes: "16x16",
              type: "image/png",
            },
          ],
          start_url: "/",
          id: "excalidraw",
          display: "standalone",
          theme_color: "#121212",
          background_color: "#ffffff",
          file_handlers: [
            {
              action: "/",
              accept: {
                "application/vnd.excalidraw+json": [".excalidraw"],
              },
            },
          ],
          share_target: {
            action: "/web-share-target",
            method: "POST",
            enctype: "multipart/form-data",
            params: {
              files: [
                {
                  name: "file",
                  accept: [
                    "application/vnd.excalidraw+json",
                    "application/json",
                    ".excalidraw",
                  ],
                },
              ],
            },
          },
          screenshots: [
            {
              src: "/screenshots/virtual-whiteboard.png",
              type: "image/png",
              sizes: "462x945",
            },
            {
              src: "/screenshots/wireframe.png",
              type: "image/png",
              sizes: "462x945",
            },
            {
              src: "/screenshots/illustration.png",
              type: "image/png",
              sizes: "462x945",
            },
            {
              src: "/screenshots/shapes.png",
              type: "image/png",
              sizes: "462x945",
            },
            {
              src: "/screenshots/collaboration.png",
              type: "image/png",
              sizes: "462x945",
            },
            {
              src: "/screenshots/export.png",
              type: "image/png",
              sizes: "462x945",
            },
          ],
        },
      }),
      createHtmlPlugin({
        minify: true,
      }),
      lousaAulasPlugin(),
    ],
    publicDir: "../public",
  };
});
