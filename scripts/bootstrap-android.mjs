import { createWriteStream } from 'node:fs';
import { mkdir, readdir, rename, rm, stat } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { basename, dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';

const root = process.cwd();
const tools = resolve(root, '.android-build');
const downloads = join(tools, 'downloads');
const toolchain = join(tmpdir(), 'planroom-android-build');
const sdk = join(toolchain, 'sdk');
const javaRoot = join(toolchain, 'jdk');
const nodeRoot = join(toolchain, 'node');
const gradleRoot = join(toolchain, 'gradle');
const archives = [
  ['https://api.adoptium.net/v3/binary/latest/17/ga/windows/x64/jdk/hotspot/normal/eclipse', join(downloads, 'temurin-17.zip')],
  ['https://nodejs.org/dist/v24.22.3/node-v24.22.3-win-x64.zip', join(downloads, 'node.zip')],
  ['https://dl.google.com/android/repository/commandlinetools-win-15859902_latest.zip', join(downloads, 'android-tools.zip')],
  ['https://services.gradle.org/distributions/gradle-8.11.1-bin.zip', join(downloads, 'gradle.zip')],
];

await mkdir(downloads, { recursive: true });
await mkdir(tools, { recursive: true });
await mkdir(toolchain, { recursive: true });

async function download(url, target) {
  try { await stat(target); console.log(`Already downloaded: ${target}`); return; } catch {}
  console.log(`Downloading ${url}`);
  const response = await fetch(url, { redirect: 'follow' });
  if (!response.ok || !response.body) throw new Error(`Download failed (${response.status}): ${url}`);
  await pipeline(Readable.fromWeb(response.body), createWriteStream(target));
}

function extract(archive, destination) {
  spawnSync('tar.exe', ['-xf', archive, '-C', destination], { stdio: 'inherit', shell: false });
  const result = spawnSync('tar.exe', ['-tf', archive], { encoding: 'utf8', windowsHide: true });
  if (result.status !== 0) throw new Error(`Could not extract ${archive}: ${result.stderr || ''}`);
}

function run(command, args, env = process.env, input) {
  console.log(`> ${command} ${args.join(' ')}`);
  const isBatch = command.toLowerCase().endsWith('.bat') || command.toLowerCase().endsWith('.cmd');
  const executable = isBatch ? (process.env.ComSpec || 'C:\\Windows\\System32\\cmd.exe') : command;
  const commandArgs = isBatch
    ? ['/d', '/c', `${basename(command)} ${args.join(' ')}`]
    : args;
  const runEnv = isBatch ? { ...env, PATH: [dirname(command), env.PATH].join(';') } : env;
  const result = spawnSync(executable, commandArgs, {
    cwd: root,
    env: runEnv,
    stdio: input === undefined ? 'inherit' : ['pipe', 'inherit', 'inherit'],
    input,
    windowsHide: true,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Command failed with exit code ${result.status}: ${command}`);
}

for (const [url, target] of archives) await download(url, target);

const javaExtract = join(toolchain, 'java-extract');
await rm(javaExtract, { recursive: true, force: true });
await mkdir(javaExtract, { recursive: true });
extract(join(downloads, 'temurin-17.zip'), javaExtract);
const javaFolder = (await readdir(javaExtract)).find(name => name.toLowerCase().startsWith('jdk-17'));
if (!javaFolder) throw new Error('Temurin JDK archive did not contain a JDK 17 folder.');
await rm(javaRoot, { recursive: true, force: true });
await rename(join(javaExtract, javaFolder), javaRoot);
await rm(javaExtract, { recursive: true, force: true });

const nodeExtract = join(toolchain, 'node-extract');
await rm(nodeExtract, { recursive: true, force: true });
await mkdir(nodeExtract, { recursive: true });
extract(join(downloads, 'node.zip'), nodeExtract);
const nodeFolder = (await readdir(nodeExtract)).find(name => name.startsWith('node-v24.22.3'));
if (!nodeFolder) throw new Error('Node.js archive did not contain the expected folder.');
await rm(nodeRoot, { recursive: true, force: true });
await rename(join(nodeExtract, nodeFolder), nodeRoot);
await rm(nodeExtract, { recursive: true, force: true });

const sdkExtract = join(toolchain, 'sdk-extract');
await rm(sdkExtract, { recursive: true, force: true });
await mkdir(sdkExtract, { recursive: true });
extract(join(downloads, 'android-tools.zip'), sdkExtract);
await mkdir(join(sdk, 'cmdline-tools'), { recursive: true });
await rm(join(sdk, 'cmdline-tools', 'latest'), { recursive: true, force: true });
await rename(join(sdkExtract, 'cmdline-tools'), join(sdk, 'cmdline-tools', 'latest'));
await rm(sdkExtract, { recursive: true, force: true });

const gradleExtract = join(toolchain, 'gradle-extract');
await rm(gradleExtract, { recursive: true, force: true });
await mkdir(gradleExtract, { recursive: true });
extract(join(downloads, 'gradle.zip'), gradleExtract);
await rm(gradleRoot, { recursive: true, force: true });
await rename(join(gradleExtract, 'gradle-8.11.1'), gradleRoot);
await rm(gradleExtract, { recursive: true, force: true });

const env = {
  ...process.env,
  JAVA_HOME: javaRoot,
  ANDROID_HOME: sdk,
  ANDROID_SDK_ROOT: sdk,
  GRADLE_USER_HOME: join(toolchain, 'gradle-home'),
  npm_config_cache: join(toolchain, 'npm-cache'),
  PATH: [join(javaRoot, 'bin'), join(nodeRoot), join(sdk, 'platform-tools'), process.env.PATH].join(';'),
};
const sdkmanager = join(sdk, 'cmdline-tools', 'latest', 'bin', 'sdkmanager.bat');
run(sdkmanager, ['--install', 'platform-tools', 'platforms;android-35', 'build-tools;35.0.0'], env);

const localProperties = `sdk.dir=${sdk.replaceAll('\\', '\\\\')}\n`;
await (await import('node:fs/promises')).writeFile(join(root, 'local.properties'), localProperties, 'utf8');

run(join(nodeRoot, 'npm.cmd'), ['install'], env);
run(join(nodeRoot, 'npm.cmd'), ['run', 'build:android-assets'], env);
run(join(gradleRoot, 'bin', 'gradle.bat'), ['--no-daemon', 'assembleDebug'], env);
run(join(gradleRoot, 'bin', 'gradle.bat'), ['--no-daemon', 'wrapper', '--gradle-version', '8.11.1'], env);

const apk = join(root, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
await stat(apk);
console.log(`APK created: ${apk}`);
