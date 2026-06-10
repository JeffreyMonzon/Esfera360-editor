import path from "node:path";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { defineConfig, loadEnv } from "vite";
import type { CloudProjectPayload, PublishedTourPayload } from "./src/lib/published-tour";
import { saveCloudProject, savePublishedTour, loadCloudProject, loadPublishedTour } from "./server/cloud-tour-storage";
import { getOriginFromHeaders, readJsonBody } from "./server/http-utils";

interface PublishTourRequest {
  payload: PublishedTourPayload;
}

interface SaveProjectRequest {
  payload: CloudProjectPayload;
}

function editor360ApiPlugin() {
  return {
    name: "editor360-api-dev",
    configureServer(server: import("vite").ViteDevServer) {
      server.middlewares.use(async (req, res, next) => {
        const url = req.url || "";

        if (req.method === "POST" && url === "/api/blob/upload") {
          try {
            const body = await readJsonBody<HandleUploadBody>(req);
            const jsonResponse = await handleUpload({
              body,
              request: req,
              token: process.env.BLOB_READ_WRITE_TOKEN,
              onBeforeGenerateToken: async () => ({
                allowedContentTypes: ["image/jpeg", "image/png", "image/webp", "image/avif"],
                maximumSizeInBytes: 1024 * 1024 * 1024,
                addRandomSuffix: false,
                allowOverwrite: true,
              }),
              onUploadCompleted: async () => {},
            });

            res.statusCode = 200;
            res.setHeader("content-type", "application/json");
            res.end(JSON.stringify(jsonResponse));
            return;
          } catch (error) {
            res.statusCode = 400;
            res.setHeader("content-type", "text/plain; charset=utf-8");
            res.end(error instanceof Error ? error.message : "No se pudo autorizar la subida al storage.");
            return;
          }
        }

        if (req.method === "POST" && url === "/api/tours/publish") {
          try {
            const body = await readJsonBody<PublishTourRequest>(req);
            const result = await savePublishedTour(body.payload, getOriginFromHeaders(req.headers));
            res.statusCode = 200;
            res.setHeader("content-type", "application/json");
            res.end(JSON.stringify(result));
            return;
          } catch (error) {
            res.statusCode = 500;
            res.setHeader("content-type", "text/plain; charset=utf-8");
            res.end(error instanceof Error ? error.message : "No se pudo publicar el recorrido.");
            return;
          }
        }

        if (req.method === "POST" && url === "/api/projects/save") {
          try {
            const body = await readJsonBody<SaveProjectRequest>(req);
            const result = await saveCloudProject(body.payload, getOriginFromHeaders(req.headers));
            res.statusCode = 200;
            res.setHeader("content-type", "application/json");
            res.end(JSON.stringify(result));
            return;
          } catch (error) {
            res.statusCode = 500;
            res.setHeader("content-type", "text/plain; charset=utf-8");
            res.end(error instanceof Error ? error.message : "No se pudo guardar el proyecto.");
            return;
          }
        }

        if (req.method === "GET" && url.startsWith("/api/tours/")) {
          try {
            const projectId = decodeURIComponent(url.replace(/^\/api\/tours\//, "").split("?")[0] || "");
            const payload = await loadPublishedTour(projectId);
            if (!payload) {
              res.statusCode = 404;
              res.end("No se encontró el tour publicado.");
              return;
            }
            res.statusCode = 200;
            res.setHeader("cache-control", "no-store");
            res.setHeader("content-type", "application/json");
            res.end(JSON.stringify(payload));
            return;
          } catch (error) {
            res.statusCode = 500;
            res.setHeader("content-type", "text/plain; charset=utf-8");
            res.end(error instanceof Error ? error.message : "No se pudo abrir el recorrido.");
            return;
          }
        }

        if (req.method === "GET" && url.startsWith("/api/projects/")) {
          try {
            const projectId = decodeURIComponent(url.replace(/^\/api\/projects\//, "").split("?")[0] || "");
            const payload = await loadCloudProject(projectId);
            if (!payload) {
              res.statusCode = 404;
              res.end("No se encontró el proyecto guardado.");
              return;
            }
            res.statusCode = 200;
            res.setHeader("cache-control", "no-store");
            res.setHeader("content-type", "application/json");
            res.end(JSON.stringify(payload));
            return;
          } catch (error) {
            res.statusCode = 500;
            res.setHeader("content-type", "text/plain; charset=utf-8");
            res.end(error instanceof Error ? error.message : "No se pudo abrir el proyecto.");
            return;
          }
        }

        next();
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  Object.assign(process.env, env);

  return {
    plugins: [react(), tailwindcss(), editor360ApiPlugin()],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
  };
});