import fs from 'node:fs';
import path from 'node:path';
import https from 'node:https';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const wasmSrcDir = path.join(rootDir, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const outDir = path.join(rootDir, 'public', 'mediapipe');
const wasmOutDir = path.join(outDir, 'wasm');
const modelOutPath = path.join(outDir, 'face_landmarker.task');

const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

function copyWasmFiles() {
  if (!fs.existsSync(wasmSrcDir)) {
    throw new Error(`MediaPipe WASM directory not found at ${wasmSrcDir}. Run npm install first.`);
  }
  fs.mkdirSync(wasmOutDir, { recursive: true });
  const files = fs.readdirSync(wasmSrcDir);
  for (const file of files) {
    const src = path.join(wasmSrcDir, file);
    const dst = path.join(wasmOutDir, file);
    if (fs.statSync(src).isFile()) {
      fs.copyFileSync(src, dst);
      console.log(`Copied WASM asset: ${file}`);
    }
  }
}

function downloadFile(url, destination, redirectsLeft = 5) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, (res) => {
      if (
        res.statusCode &&
        res.statusCode >= 300 &&
        res.statusCode < 400 &&
        res.headers.location
      ) {
        res.resume();
        if (redirectsLeft <= 0) {
          reject(new Error('Too many redirects while downloading MediaPipe model.'));
          return;
        }
        resolve(downloadFile(res.headers.location, destination, redirectsLeft - 1));
        return;
      }
      if (res.statusCode !== 200) {
        res.resume();
        reject(new Error(`Failed to download model: HTTP ${res.statusCode}`));
        return;
      }
      fs.mkdirSync(path.dirname(destination), { recursive: true });
      const tmpPath = `${destination}.tmp`;
      const out = fs.createWriteStream(tmpPath);
      let bytes = 0;
      res.on('data', (chunk) => {
        bytes += chunk.length;
      });
      res.pipe(out);
      out.on('finish', () => {
        out.close(() => {
          fs.renameSync(tmpPath, destination);
          console.log(`Downloaded face_landmarker.task (${(bytes / 1024 / 1024).toFixed(2)} MB)`);
          resolve();
        });
      });
      out.on('error', (err) => {
        fs.rmSync(tmpPath, { force: true });
        reject(err);
      });
    });
    req.on('error', reject);
  });
}

async function main() {
  copyWasmFiles();

  if (fs.existsSync(modelOutPath) && fs.statSync(modelOutPath).size > 1_000_000) {
    console.log(
      `face_landmarker.task already present (${(fs.statSync(modelOutPath).size / 1024 / 1024).toFixed(2)} MB).`
    );
    return;
  }

  console.log('Downloading MediaPipe face_landmarker.task for offline desktop bundling...');
  await downloadFile(MODEL_URL, modelOutPath);
}

main().catch((err) => {
  console.error('Asset fetch failed:', err.message);
  process.exit(1);
});
