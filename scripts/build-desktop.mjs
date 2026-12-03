import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { packager } from '@electron/packager';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

async function main() {
  const appPaths = await packager({
    dir: rootDir,
    name: 'AMIGOS',
    platform: 'win32',
    arch: 'x64',
    out: path.join(rootDir, 'release'),
    overwrite: true,
    asar: true,
    prune: false,
    ignore: [
      /^\/(src|src-tauri|tests|server|public|release|scripts|node_modules|\.git|\.vercel)($|\/)/,
      /^\/(tsconfig\.json|vite\.config\.ts|vercel\.json|package-lock\.json|index\.html)$/,
    ],
  });

  for (const appDir of appPaths) {
    console.log(`Packaged desktop app: ${path.join(appDir, 'AMIGOS.exe')}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
