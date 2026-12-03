import { cp, mkdir, readdir, stat } from 'node:fs/promises';
import { resolve } from 'node:path';

const source = resolve('node_modules/@flyfish-dev/cad-viewer/dist/wasm');
const destination = resolve('public/wasm');
try {
  await stat(source);
} catch {
  console.error('CAD viewer runtime files are missing. Run npm install first.');
  process.exit(1);
}
await mkdir(destination, { recursive: true });
await cp(source, destination, { recursive: true });
const files = await readdir(destination);
console.log(`Copied CAD runtime assets: ${files.join(', ')}`);
