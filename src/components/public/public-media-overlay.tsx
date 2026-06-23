import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ModalBlock, ModalContent } from "@/types/domain";

export interface PublicMediaOverlayStateImage {
  kind: "image";
  title?: string;
  src: string;
  caption?: string;
}

export interface PublicMediaOverlayStateModal {
  kind: "modal";
  modal: ModalContent;
}

export type PublicMediaOverlayState = PublicMediaOverlayStateImage | PublicMediaOverlayStateModal;

interface PublicMediaOverlayProps {
  media: PublicMediaOverlayState | null;
  onClose: () => void;
  onOpenUrl?: (url: string, target?: "_blank" | "_self") => void;
}

function hasProtocol(value: string) {
  return /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(value);
}

function normalizeActionUrl(value: string | undefined) {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  return hasProtocol(trimmed) ? trimmed : `https://${trimmed}`;
}

function getVideoEmbed(videoUrl: string | undefined) {
  const trimmed = videoUrl?.trim();
  if (!trimmed) return null;

  try {
    const url = new URL(trimmed);
    const hostname = url.hostname.replace(/^www\./, "");

    if (hostname === "youtube.com" || hostname === "m.youtube.com" || hostname === "youtu.be") {
      const pathnameParts = url.pathname.split("/").filter(Boolean);
      const videoId =
        hostname === "youtu.be"
          ? url.pathname.slice(1)
          : url.searchParams.get("v") || pathnameParts[pathnameParts.length - 1];
      if (!videoId) return null;
      return {
        kind: "iframe" as const,
        src: `https://www.youtube.com/embed/${videoId}`,
      };
    }

    if (hostname === "vimeo.com" || hostname === "player.vimeo.com") {
      const pathnameParts = url.pathname.split("/").filter(Boolean);
      const videoId = pathnameParts[pathnameParts.length - 1];
      if (!videoId) return null;
      return {
        kind: "iframe" as const,
        src: `https://player.vimeo.com/video/${videoId}`,
      };
    }

    const extension = url.pathname.split(".").pop()?.toLowerCase();
    if (extension && ["mp4", "webm", "ogg"].includes(extension)) {
      return {
        kind: "video" as const,
        src: url.toString(),
      };
    }

    return {
      kind: "iframe" as const,
      src: url.toString(),
    };
  } catch {
    return null;
  }
}

function blockSpacing(block: ModalBlock) {
  return {
    paddingTop: block.paddingTop ?? 0,
    paddingBottom: block.paddingBottom ?? 0,
  };
}

function ModalBlockView({ block, onOpenUrl }: { block: ModalBlock; onOpenUrl?: (url: string, target?: "_blank" | "_self") => void }) {
  const spacing = blockSpacing(block);

  if (block.type === "heading") {
    return (
      <div style={spacing}>
        <h2
          className="text-balance"
          style={{
            fontSize: block.fontSize ?? 22,
            fontWeight: block.fontWeight ?? 700,
            color: block.color || "#f8fafc",
            textAlign: block.align ?? "center",
          }}
        >
          {block.content || ""}
        </h2>
      </div>
    );
  }

  if (block.type === "text") {
    return (
      <div style={spacing}>
        <p
          className="whitespace-pre-wrap leading-relaxed"
          style={{
            fontSize: block.fontSize ?? 14,
            fontWeight: block.fontWeight ?? 400,
            color: block.color || "rgba(226,232,240,0.92)",
            textAlign: block.align ?? "left",
          }}
        >
          {block.content || ""}
        </p>
      </div>
    );
  }

  if (block.type === "image") {
    if (!block.imageUrl) return null;
    return (
      <div className="space-y-2" style={spacing}>
        <img
          src={block.imageUrl}
          alt={block.imageAlt || "Imagen del modal"}
          className="max-h-[52dvh] w-full rounded-2xl object-contain bg-slate-950/50"
        />
        {block.imageAlt ? <p className="text-xs text-slate-400">{block.imageAlt}</p> : null}
      </div>
    );
  }

  if (block.type === "video") {
    const video = getVideoEmbed(block.videoUrl);
    if (!video) return null;

    return (
      <div style={spacing}>
        <div
          className="overflow-hidden rounded-2xl border border-white/10 bg-black"
          style={{ aspectRatio: block.videoAspect || "16 / 9" }}
        >
          {video.kind === "iframe" ? (
            <iframe
              src={video.src}
              title="Video del modal"
              className="h-full w-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
            />
          ) : (
            <video src={video.src} controls className="h-full w-full" playsInline preload="metadata" />
          )}
        </div>
      </div>
    );
  }

  if (block.type === "button") {
    const url = normalizeActionUrl(block.buttonUrl);
    return (
      <div style={spacing}>
        <Button
          type="button"
          variant={block.buttonStyle === "ghost" ? "ghost" : block.buttonStyle === "secondary" ? "secondary" : "default"}
          className="w-full sm:w-auto"
          onClick={() => {
            if (url) {
              onOpenUrl?.(url, "_blank");
            }
          }}
          disabled={!url}
        >
          {block.buttonLabel || "Abrir enlace"}
        </Button>
      </div>
    );
  }

  if (block.type === "divider") {
    return (
      <div style={spacing}>
        <div className="h-px w-full bg-white/12" />
      </div>
    );
  }

  return null;
}

export function PublicMediaOverlay({ media, onClose, onOpenUrl }: PublicMediaOverlayProps) {
  const [hasError, setHasError] = useState(false);

  const overlayOpacity = media?.kind === "modal" ? media.modal.overlayOpacity ?? 0.68 : 0.78;
  const closeOnOverlay = media?.kind === "modal" ? media.modal.closeOnOverlay !== false : true;
  const showCloseButton = media?.kind === "modal" ? media.modal.showCloseButton !== false : true;
  const modalWidth = media?.kind === "modal" ? media.modal.width ?? 560 : 960;
  const modalRadius = media?.kind === "modal" ? media.modal.borderRadius ?? 28 : 28;
  const modalPadding = media?.kind === "modal" ? media.modal.padding ?? 20 : 20;

  const modalTitle = useMemo(() => {
    if (!media) return "";
    return media.kind === "modal" ? media.modal.title || media.modal.name : media.title || "Imagen";
  }, [media]);

  useEffect(() => {
    setHasError(false);
  }, [media]);

  useEffect(() => {
    if (!media) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [media, onClose]);

  if (!media) return null;

  return (
    <div className="absolute inset-0 z-[70] flex items-center justify-center p-3 sm:p-5" role="dialog" aria-modal="true">
      <button
        type="button"
        className="absolute inset-0 cursor-pointer backdrop-blur-md"
        style={{ backgroundColor: `rgba(2, 6, 23, ${overlayOpacity})` }}
        aria-label="Cerrar visor multimedia"
        onClick={() => {
          if (closeOnOverlay) {
            onClose();
          }
        }}
      />

      <div
        className="relative z-10 flex max-h-[calc(100dvh-1.5rem)] w-full flex-col overflow-hidden border border-white/12 bg-[linear-gradient(180deg,rgba(15,23,42,0.98),rgba(15,23,42,0.94))] shadow-[0_30px_120px_rgba(2,6,23,0.55)] sm:max-h-[calc(100dvh-2.5rem)]"
        style={{
          maxWidth: `min(calc(100vw - 1.5rem), ${modalWidth}px)`,
          borderRadius: modalRadius,
        }}
      >
        <div className="flex items-start justify-between gap-4 border-b border-white/10 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-sky-300/85">
              {media.kind === "modal" ? "Modal interactivo" : "Visor multimedia"}
            </p>
            <p className="truncate text-sm font-semibold text-white sm:text-base">{modalTitle}</p>
          </div>
          {showCloseButton ? (
            <Button type="button" variant="secondary" size="icon" className="shrink-0" onClick={onClose} aria-label="Cerrar">
              <X className="h-4 w-4" />
            </Button>
          ) : null}
        </div>

        {media.kind === "image" ? (
          <>
            <div className="flex min-h-0 flex-1 items-center justify-center bg-[radial-gradient(circle_at_top,rgba(56,189,248,0.12),transparent_28%),linear-gradient(180deg,rgba(15,23,42,0.86),rgba(2,6,23,0.96))] px-3 py-3 sm:px-5 sm:py-5">
              {hasError ? (
                <div className="flex max-w-md flex-col items-center rounded-3xl border border-amber-400/25 bg-amber-500/10 px-6 py-7 text-center">
                  <AlertTriangle className="mb-3 h-8 w-8 text-amber-300" />
                  <p className="text-base font-semibold text-white">No se pudo cargar la imagen</p>
                  <p className="mt-2 text-sm text-slate-300">
                    Verifica que la URL siga disponible o vuelve a publicar el recorrido si el recurso cambiÃ³.
                  </p>
                </div>
              ) : (
                <img
                  src={media.src}
                  alt={media.caption || media.title || "Imagen del recorrido"}
                  className="max-h-[calc(100dvh-12rem)] w-auto max-w-full rounded-2xl object-contain shadow-[0_24px_80px_rgba(2,6,23,0.5)] sm:max-h-[calc(100dvh-10rem)]"
                  onError={() => setHasError(true)}
                />
              )}
            </div>

            {(media.caption || hasError) && (
              <div className="border-t border-white/10 px-4 py-3 sm:px-5">
                {media.caption ? <p className="text-sm leading-relaxed text-slate-200">{media.caption}</p> : null}
              </div>
            )}
          </>
        ) : (
          <div
            className="min-h-0 flex-1 overflow-y-auto"
            style={{
              backgroundColor: media.modal.backgroundColor || "rgba(15,23,42,0.94)",
              padding: modalPadding,
            }}
          >
            <div className="space-y-4">
              {media.modal.blocks.map((block) => (
                <ModalBlockView key={block.id} block={block} onOpenUrl={onOpenUrl} />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
