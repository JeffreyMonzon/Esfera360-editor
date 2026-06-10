import { useEffect } from "react";
import { useEditorStore } from "@/store/editor-store";

export function useEditorHotkeys() {
  const selection = useEditorStore((state) => state.selection);
  const deleteSelected = useEditorStore((state) => state.deleteSelected);
  const duplicateSelected = useEditorStore((state) => state.duplicateSelected);
  const copySelected = useEditorStore((state) => state.copySelected);
  const pasteClipboard = useEditorStore((state) => state.pasteClipboard);
  const undo = useEditorStore((state) => state.undo);
  const redo = useEditorStore((state) => state.redo);
  const saveProjectSnapshot = useEditorStore((state) => state.saveProjectSnapshot);
  const closePolygonDraft = useEditorStore((state) => state.closePolygonDraft);
  const cancelPolygonDraft = useEditorStore((state) => state.cancelPolygonDraft);
  const cancelHotspotPlacement = useEditorStore((state) => state.cancelHotspotPlacement);
  const cancelTextPlacement = useEditorStore((state) => state.cancelTextPlacement);
  const toolMode = useEditorStore((state) => state.toolMode);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.repeat) return;

      const isMeta = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();
      const target = event.target as HTMLElement | null;
      const isTyping =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT" ||
        target?.getAttribute("contenteditable") === "true";

      if (event.key === "Delete" || event.key === "Backspace") {
        if (isTyping) return;
        event.preventDefault();
        deleteSelected();
        return;
      }

      if (isMeta && key === "d") {
        if (selection.id) {
          event.preventDefault();
          duplicateSelected();
        }
        return;
      }

      if (isMeta && key === "c") {
        if (isTyping || !selection.id) return;
        event.preventDefault();
        copySelected();
        return;
      }

      if (isMeta && key === "v") {
        if (isTyping) return;
        event.preventDefault();
        pasteClipboard();
        return;
      }

      if (isMeta && key === "z" && !event.shiftKey) {
        if (isTyping) return;
        event.preventDefault();
        undo();
        return;
      }

      if (isMeta && ((key === "z" && event.shiftKey) || key === "y")) {
        if (isTyping) return;
        event.preventDefault();
        redo();
        return;
      }

      if (isMeta && key === "s") {
        event.preventDefault();
        saveProjectSnapshot();
        return;
      }

      if (event.key === "Escape") {
        event.preventDefault();
        cancelPolygonDraft();
        cancelHotspotPlacement();
        cancelTextPlacement();
        return;
      }

      if (event.key === "Enter" && (toolMode === "polygon" || toolMode === "polyline")) {
        event.preventDefault();
        closePolygonDraft();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    cancelPolygonDraft,
    cancelHotspotPlacement,
    cancelTextPlacement,
    closePolygonDraft,
    copySelected,
    deleteSelected,
    duplicateSelected,
    pasteClipboard,
    redo,
    saveProjectSnapshot,
    selection.id,
    toolMode,
    undo,
  ]);
}
