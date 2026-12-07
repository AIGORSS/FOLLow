// Copia os arquivos da leitura de texto no aparelho (tesseract.js) para public/ocr,
// para que sejam servidos pelo próprio site (sem CDN de terceiros).
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const destino = join(process.cwd(), "public", "ocr");
mkdirSync(destino, { recursive: true });

const tesseract = dirname(require.resolve("tesseract.js/package.json"));
const core = dirname(require.resolve("tesseract.js-core/package.json"));
const eng = dirname(require.resolve("@tesseract.js-data/eng/package.json"));

const arquivos = [
  [join(tesseract, "dist", "worker.min.js"), "worker.min.js"],
  ...["lstm", "simd-lstm", "relaxedsimd-lstm"].map((v) => [join(core, `tesseract-core-${v}.wasm.js`), `tesseract-core-${v}.wasm.js`]),
  [join(eng, "4.0.0_best_int", "eng.traineddata.gz"), "eng.traineddata.gz"],
];
for (const [de, para] of arquivos) {
  if (!existsSync(de)) throw new Error(`Arquivo do OCR não encontrado: ${de}`);
  copyFileSync(de, join(destino, para));
}
console.log(`OCR: ${arquivos.length} arquivos copiados para public/ocr`);
