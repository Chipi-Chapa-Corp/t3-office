declare global {
  interface Window {
    EXCALIDRAW_ASSET_PATH: string;
  }
}

window.EXCALIDRAW_ASSET_PATH = new URL("assets/excalidraw/", document.baseURI).href;

export {};
