"use client";

/**
 * Leitura de texto em foto no próprio aparelho (tesseract.js, sem enviar a imagem para fora).
 * Os arquivos do OCR (~5 MB baixados uma vez e guardados pelo navegador) são servidos pelo
 * próprio site em /ocr (veja scripts/copiar-ocr.mjs) e só carregam quando alguém toca em "Ler".
 */

/** Prepara a imagem: tons de cinza, contraste e tamanho bom para o OCR. */
async function prepararImagem(arquivo: Blob, larguraAlvo = 1600): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(arquivo);
  const escala = Math.min(3, larguraAlvo / bitmap.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * escala);
  canvas.height = Math.round(bitmap.height * escala);
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.filter = "grayscale(1) contrast(1.6)";
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas;
}

/**
 * Lê o texto da foto. `caracteres` limita o que o OCR pode reconhecer (ex.: só dígitos).
 * Tenta alguns modos de leitura (texto solto, bloco, linha única — este acerta placas com
 * moldura) e para no primeiro em que `encontrou` aprovar o texto.
 */
export async function lerTextoDaFoto(
  arquivo: Blob,
  { caracteres, aoProgredir, encontrou = (t) => t.trim().length > 0 }: {
    caracteres?: string;
    aoProgredir?: (p: number) => void;
    encontrou?: (texto: string) => boolean;
  } = {},
): Promise<string> {
  const { createWorker, PSM } = await import("tesseract.js");
  const base = `${window.location.origin}/ocr`;
  const modos = [PSM.SPARSE_TEXT, PSM.SINGLE_BLOCK, PSM.SINGLE_LINE];
  let etapa = 0;
  const worker = await createWorker("eng", 1, {
    workerPath: `${base}/worker.min.js`,
    corePath: base,
    langPath: base,
    gzip: true,
    logger: (m) => { if (m.status === "recognizing text") aoProgredir?.((etapa + m.progress) / modos.length); },
  });
  try {
    const imagem = await prepararImagem(arquivo);
    const textos: string[] = [];
    for (const modo of modos) {
      await worker.setParameters({
        tessedit_pageseg_mode: modo,
        ...(caracteres ? { tessedit_char_whitelist: caracteres } : {}),
      });
      const { data } = await worker.recognize(imagem);
      textos.push(data.text);
      if (encontrou(data.text)) break;
      etapa++;
    }
    return textos.join("\n");
  } finally {
    await worker.terminate();
  }
}
