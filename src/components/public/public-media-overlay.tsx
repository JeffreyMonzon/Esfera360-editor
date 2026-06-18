import { useEffect, useState } from "react";
import { AlertTriangle, X } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface PublicMediaOverlayState {
  kind: "image";
  title?: string;
  src: string;
  caption?: string;
}

interface PublicMediaOverlayProps {
  media: PublicMediaOverlayState | null;
  onClose: () => void;
}

export function PublicMediaOverlay({ media, onClose }: PublicMediaOverlayProps) {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [media?.src]);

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
        className="absolute inset-0 cursor-pointer bg-slate-950/78 backdrop-blur-md"
        aria-label="Cerrar visor multimedia"
        onClick={onClose}
      />

      <div className="relative z-10 flex max-h-[calc(100dvh-1.5rem)] w-full max-w-5xl flex-col overflow-hidden rounded-[28px] border border-white/12 bg-[linear-gradient(180deg,rgba(15,23,42,0.98),rgba(15,23,42,0.94))] shadow-[0_30px_120px_rgba(2,6,23,0.55)] sm:max-h-[calc(100dvh-2.5rem)]">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-sky-300/85">Visor multimedia</p>
            <p className="truncate text-sm font-semibold text-white sm:text-base">{media.title || "Imagen"}</p>
          </div>
          <Button type="button" variant="secondary" size="icon" className="shrink-0" onClick={onClose} aria-label="Cerrar">
            <X className="h-4 w-4" />
          </Button>
        </div>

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
      </div>
    </div>
  );
}
