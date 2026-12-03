import { cp, mkdir, rm, stat } from 'node:fs/promises';
import { resolve } from 'node:path';

const source = resolve('dist');
const destination = resolve('app/src/main/assets');
await stat(source);
await mkdir(destination, { recursive: true });
for (const entry of await (await import('node:fs/promises')).readdir(destination)) {
  await rm(resolve(destination, entry), { recursive: true, force: true });
}
await cp(source, destination, { recursive: true });
console.log(`Copied web app to ${destination}`);
