interface PannellumHotSpot {
  id?: string;
  pitch: number;
  yaw: number;
  type?: string;
  cssClass?: string;
  text?: string;
  createTooltipFunc?: (hotSpotDiv: HTMLElement, args: Record<string, unknown>) => void;
  createTooltipArgs?: Record<string, unknown>;
  clickHandlerFunc?: (event: MouseEvent) => void;
}

interface PannellumViewer {
  destroy(): void;
  on(eventName: string, handler: (...args: unknown[]) => void): void;
  getContainer(): HTMLElement;
  getPitch(): number;
  getYaw(): number;
  getHfov(): number;
  mouseEventToCoords(event: MouseEvent): [number, number] | null;
  loadScene(sceneId: string, pitch?: number, yaw?: number, hfov?: number): PannellumViewer;
  addScene(sceneId: string, config: PannellumConfig): PannellumViewer;
}

interface PannellumConfig {
  type: "equirectangular";
  panorama: string;
  preview?: string;
  autoLoad?: boolean;
  showControls?: boolean;
  compass?: boolean;
  draggable?: boolean;
  mouseZoom?: boolean;
  keyboardZoom?: boolean;
  autoRotate?: number;
  autoRotateInactivityDelay?: number;
  autoRotateStopDelay?: number;
  pitch?: number;
  yaw?: number;
  hfov?: number;
  minHfov?: number;
  maxHfov?: number;
  hotSpots?: PannellumHotSpot[];
  sceneFadeDuration?: number;
  default?: {
    firstScene?: string;
    autoLoad?: boolean;
    sceneFadeDuration?: number;
    showControls?: boolean;
    compass?: boolean;
    draggable?: boolean;
    mouseZoom?: boolean;
    keyboardZoom?: boolean;
    minHfov?: number;
    maxHfov?: number;
  };
  scenes?: Record<string, PannellumConfig>;
}

interface Window {
  pannellum?: {
    viewer(container: HTMLElement | string, config: PannellumConfig): PannellumViewer;
  };
}
