import { CadViewer } from '@flyfish-dev/cad-viewer';
import '@flyfish-dev/cad-viewer/style.css';
import './style.css';

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const home = byId<HTMLElement>('home-screen');
const viewerScreen = byId<HTMLElement>('viewer-screen');
const input = byId<HTMLInputElement>('file-input');
const openButton = byId<HTMLButtonElement>('open-file');
const cadCanvas = byId<HTMLElement>('cad-canvas');
const loading = byId<HTMLElement>('loading-state');
const errorBox = byId<HTMLElement>('viewer-error');
const infoPanel = byId<HTMLElement>('info-panel');
const toast = byId<HTMLElement>('toast');

let viewer: CadViewer | null = null;
let currentFile: File | null = null;
let toastTimer = 0;
let deferredInstall: BeforeInstallPromptEvent | null = null;

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}

function makeViewer() {
  if (viewer) return viewer;
  viewer = new CadViewer({
    container: cadCanvas,
    renderer: 'auto',
    wasmPath: new URL('/wasm/', window.location.origin).href,
    workerUrl: new URL('/wasm/dwg-worker.js', window.location.origin),
    canvasOptions: {
      background: '#151a17',
      foreground: '#e7e9df',
      fitMode: 'auto',
      contrastMode: 'adaptive',
      minColorContrast: 2.45,
    },
  });
  return viewer;
}

function showToast(message: string) {
  toast.textContent = message;
  toast.classList.add('visible');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove('visible'), 2600);
}

function showHome() {
  viewerScreen.hidden = true;
  home.hidden = false;
  infoPanel.hidden = true;
}

function showViewer(file: File) {
  currentFile = file;
  home.hidden = true;
  viewerScreen.hidden = false;
  byId('drawing-name').textContent = file.name;
  byId('drawing-status').textContent = `${file.name.split('.').pop()?.toUpperCase()} FILE · PRIVATE`;
  byId('info-file-name').textContent = file.name;
  byId('info-file-size').textContent = `${formatBytes(file.size)} · ${file.type || 'CAD drawing'}`;
  errorBox.hidden = true;
  loading.hidden = false;
  requestAnimationFrame(async () => {
    try {
      await makeViewer().loadFile(file);
      byId('zoom-label').textContent = 'FIT';
      showToast('Drawing ready');
    } catch (error) {
      errorBox.textContent = error instanceof Error
        ? `This drawing could not be opened. ${error.message}`
        : 'This drawing could not be opened. Try a different DWG or DXF file.';
      errorBox.hidden = false;
    } finally {
      loading.hidden = true;
    }
  });
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

declare global {
  interface Window {
    openSharedDrawing?: (url: string, name: string) => void;
  }
}

window.openSharedDrawing = async (url, name) => {
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error('Could not read the shared file.');
    const blob = await response.blob();
    showViewer(new File([blob], name, { type: name.toLowerCase().endsWith('.dxf') ? 'application/dxf' : 'application/acad' }));
  } catch {
    showToast('Could not open this drawing');
  }
};

openButton.addEventListener('click', () => input.click());
input.addEventListener('change', () => {
  const file = input.files?.[0];
  if (file) showViewer(file);
  input.value = '';
});

byId('back-button').addEventListener('click', showHome);
byId('fit-button').addEventListener('click', () => { viewer?.fit('auto'); byId('zoom-label').textContent = 'FIT'; });
byId('locate-button').addEventListener('click', () => { viewer?.fit('auto'); byId('zoom-label').textContent = 'FIT'; });
byId('zoom-in').addEventListener('click', () => zoomAtCenter(1.35));
byId('zoom-out').addEventListener('click', () => zoomAtCenter(0.74));

function zoomAtCenter(factor: number) {
  const canvas = cadCanvas.querySelector('canvas');
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: factor > 1 ? -120 : 120, clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2, bubbles: true, cancelable: true }));
  byId('zoom-label').textContent = 'ZOOM';
}

const activePointers = new Map<number, { x: number; y: number }>();
let previousPinchDistance = 0;
cadCanvas.addEventListener('pointerdown', (event) => {
  activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (activePointers.size === 2) previousPinchDistance = pinchDistance();
});
cadCanvas.addEventListener('pointermove', (event) => {
  if (!activePointers.has(event.pointerId)) return;
  activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (activePointers.size !== 2) return;
  const nextDistance = pinchDistance();
  if (previousPinchDistance > 0 && nextDistance > 0) {
    const ratio = nextDistance / previousPinchDistance;
    if (Math.abs(ratio - 1) > 0.012) {
      const canvas = cadCanvas.querySelector('canvas');
      if (canvas) {
        const points = [...activePointers.values()];
        const centerX = (points[0].x + points[1].x) / 2;
        const centerY = (points[0].y + points[1].y) / 2;
        canvas.dispatchEvent(new WheelEvent('wheel', {
          deltaY: -Math.log(ratio) * 180,
          clientX: centerX,
          clientY: centerY,
          bubbles: true,
          cancelable: true,
        }));
        byId('zoom-label').textContent = 'ZOOM';
      }
      previousPinchDistance = nextDistance;
    }
  }
});
const releasePointer = (event: PointerEvent) => {
  activePointers.delete(event.pointerId);
  previousPinchDistance = activePointers.size === 2 ? pinchDistance() : 0;
};
cadCanvas.addEventListener('pointerup', releasePointer);
cadCanvas.addEventListener('pointercancel', releasePointer);
function pinchDistance() {
  const points = [...activePointers.values()];
  if (points.length !== 2) return 0;
  return Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
}

let rotation = 0;
byId('rotate-button').addEventListener('click', () => {
  rotation = (rotation + 90) % 360;
  cadCanvas.style.transform = `rotate(${rotation}deg)`;
  viewer?.fit('auto');
  showToast(`Rotated ${rotation}°`);
});

byId('layers-button').addEventListener('click', () => { infoPanel.hidden = !infoPanel.hidden; });
byId('menu-button').addEventListener('click', () => showToast('DWG and DXF files stay on your device.'));

window.addEventListener('dragover', (event) => event.preventDefault());
window.addEventListener('drop', (event) => {
  event.preventDefault();
  const file = event.dataTransfer?.files[0];
  if (file && /\.(dwg|dxf)$/i.test(file.name)) showViewer(file);
  else if (file) showToast('Choose a DWG or DXF file');
});

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  deferredInstall = event as BeforeInstallPromptEvent;
  byId<HTMLButtonElement>('install-button').hidden = false;
});
byId('install-button').addEventListener('click', async () => {
  if (!deferredInstall) return;
  await deferredInstall.prompt();
  deferredInstall = null;
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => undefined));
}

// Keep the last file name handy during this session; drawings themselves are never stored.
window.addEventListener('pagehide', () => { if (currentFile) sessionStorage.setItem('lastDrawing', currentFile.name); });
