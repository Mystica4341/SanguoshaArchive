"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";

declare global {
  interface Window {
    SwaggerUIBundle?: {
      (config: Record<string, unknown>): unknown;
      presets?: {
        apis?: unknown;
      };
      plugins?: {
        DownloadUrl?: unknown;
      };
    };
    SwaggerUIStandalonePreset?: unknown;
  }
}

const SWAGGER_VERSION = "5.20.6";
const CSS_URLS = [
  `https://unpkg.com/swagger-ui-dist@${SWAGGER_VERSION}/swagger-ui.css`,
  `https://cdn.jsdelivr.net/npm/swagger-ui-dist@${SWAGGER_VERSION}/swagger-ui.css`,
];
const BUNDLE_JS_URLS = [
  `https://unpkg.com/swagger-ui-dist@${SWAGGER_VERSION}/swagger-ui-bundle.js`,
  `https://cdn.jsdelivr.net/npm/swagger-ui-dist@${SWAGGER_VERSION}/swagger-ui-bundle.js`,
];
const PRESET_JS_URLS = [
  `https://unpkg.com/swagger-ui-dist@${SWAGGER_VERSION}/swagger-ui-standalone-preset.js`,
  `https://cdn.jsdelivr.net/npm/swagger-ui-dist@${SWAGGER_VERSION}/swagger-ui-standalone-preset.js`,
];

let swaggerCssPromise: Promise<void> | null = null;
let swaggerBundlePromise: Promise<void> | null = null;
let swaggerPresetPromise: Promise<void> | null = null;

function loadStylesheetWithFallback(urls: string[]): Promise<void> {
  if (swaggerCssPromise) return swaggerCssPromise;

  const existing = document.querySelector<HTMLLinkElement>(
    'link[data-sgs-swagger-css="true"]'
  );
  if (existing) {
    swaggerCssPromise = Promise.resolve();
    return swaggerCssPromise;
  }

  swaggerCssPromise = new Promise<void>((resolve, reject) => {
    let idx = 0;
    const tryNext = () => {
      if (idx >= urls.length) {
        swaggerCssPromise = null;
        reject(new Error("Không thể tải stylesheet Swagger UI từ CDN."));
        return;
      }
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = urls[idx++];
      link.dataset.sgsSwaggerCss = "true";
      link.onload = () => resolve();
      link.onerror = () => {
        link.remove();
        tryNext();
      };
      document.head.appendChild(link);
    };
    tryNext();
  });

  return swaggerCssPromise;
}

function loadScriptWithFallback(
  urls: string[],
  attr: string,
  isReady: () => boolean,
  getCached: () => Promise<void> | null,
  setCached: (p: Promise<void> | null) => void
): Promise<void> {
  if (typeof window !== "undefined" && isReady()) {
    return Promise.resolve();
  }
  const existing = getCached();
  if (existing) return existing;

  const promise = new Promise<void>((resolve, reject) => {
    let idx = 0;
    const tryNext = () => {
      if (idx >= urls.length) {
        setCached(null);
        reject(new Error("Không thể tải Swagger UI bundle từ CDN."));
        return;
      }
      const script = document.createElement("script");
      script.src = urls[idx++];
      script.async = true;
      script.dataset[attr] = "true";
      script.onload = () => resolve();
      script.onerror = () => {
        script.remove();
        tryNext();
      };
      document.body.appendChild(script);
    };
    tryNext();
  });

  setCached(promise);
  return promise;
}

export function SwaggerDocsClient() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const prevBodyBg = document.body.style.background;
    const prevBodyColor = document.body.style.color;
    document.body.style.background = "#fafafa";
    document.body.style.color = "#3b4151";

    let cancelled = false;

    async function mountSwagger() {
      try {
        await Promise.all([
          loadStylesheetWithFallback(CSS_URLS),
          loadScriptWithFallback(
            BUNDLE_JS_URLS,
            "sgsSwaggerJs",
            () => Boolean(window.SwaggerUIBundle),
            () => swaggerBundlePromise,
            (p) => {
              swaggerBundlePromise = p;
            }
          ),
          loadScriptWithFallback(
            PRESET_JS_URLS,
            "sgsSwaggerPresetJs",
            () => Boolean(window.SwaggerUIStandalonePreset),
            () => swaggerPresetPromise,
            (p) => {
              swaggerPresetPromise = p;
            }
          ),
        ]);
        if (cancelled) return;

        const SwaggerUIBundle = window.SwaggerUIBundle;
        if (!SwaggerUIBundle || !containerRef.current) {
          throw new Error("SwaggerUIBundle không khả dụng sau khi tải.");
        }

        containerRef.current.innerHTML = "";
        SwaggerUIBundle({
          url: "/api/openapi",
          domNode: containerRef.current,
          deepLinking: true,
          displayRequestDuration: true,
          filter: true,
          docExpansion: "list",
          defaultModelsExpandDepth: 1,
          tryItOutEnabled: true,
          layout: "StandaloneLayout",
          requestInterceptor: (req: Record<string, unknown>) => {
            req.credentials = "same-origin";
            return req;
          },
          presets: [
            SwaggerUIBundle.presets?.apis,
            window.SwaggerUIStandalonePreset,
          ].filter(Boolean),
          plugins: SwaggerUIBundle.plugins?.DownloadUrl
            ? [SwaggerUIBundle.plugins.DownloadUrl]
            : undefined,
        });

        setStatus("ready");
      } catch (err) {
        if (cancelled) return;
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "Không thể khởi tạo giao diện Swagger UI."
        );
        setStatus("error");
      }
    }

    mountSwagger();
    return () => {
      cancelled = true;
      document.body.style.background = prevBodyBg;
      document.body.style.color = prevBodyColor;
    };
  }, []);

  return (
    <div className="min-h-screen w-full bg-[#fafafa] text-[#3b4151]">
      {status === "loading" && (
        <div className="flex min-h-screen flex-col items-center justify-center gap-3 text-slate-600">
          <Loader2 className="h-7 w-7 animate-spin text-emerald-600" />
          <p className="text-sm font-medium">Đang tải Swagger UI...</p>
        </div>
      )}

      {status === "error" && (
        <div className="flex min-h-screen flex-col items-center justify-center p-8 text-center space-y-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-red-100 text-red-600">
            <AlertCircle className="h-5 w-5" />
          </div>
          <h2 className="text-base font-semibold text-slate-900">
            Không thể tải Swagger UI
          </h2>
          <p className="text-xs text-slate-600 max-w-md">
            {errorMsg || "Vui lòng kiểm tra kết nối mạng tới CDN."} Bạn vẫn có
            thể xem trực tiếp đặc tả OpenAPI tại{" "}
            <a
              href="/api/openapi"
              className="font-semibold text-emerald-700 underline"
            >
              /api/openapi
            </a>
            .
          </p>
        </div>
      )}

      <div ref={containerRef} className={status === "ready" ? "w-full" : "hidden"} />
    </div>
  );
}
