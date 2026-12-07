/**
 * Reduz a foto no navegador antes do upload (lado maior ≤ 1600 px, JPEG ~75%).
 * Com `marcaDagua`, grava o texto (data/hora e placa) numa faixa no rodapé da imagem.
 */
export async function comprimirImagem(
  arquivo: File,
  { ladoMax = 1600, qualidade = 0.75, marcaDagua }: { ladoMax?: number; qualidade?: number; marcaDagua?: string } = {},
): Promise<Blob> {
  const bitmap = await createImageBitmap(arquivo, { imageOrientation: "from-image" });
  const escala = Math.min(1, ladoMax / Math.max(bitmap.width, bitmap.height));
  const largura = Math.round(bitmap.width * escala);
  const altura = Math.round(bitmap.height * escala);
  const canvas = document.createElement("canvas");
  canvas.width = largura;
  canvas.height = altura;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bitmap, 0, 0, largura, altura);
  bitmap.close();

  if (marcaDagua) {
    const fonte = Math.max(14, Math.round(Math.min(largura, altura) * 0.035));
    const faixa = Math.round(fonte * 1.8);
    ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
    ctx.fillRect(0, altura - faixa, largura, faixa);
    ctx.font = `600 ${fonte}px system-ui, sans-serif`;
    ctx.fillStyle = "#ffffff";
    ctx.textBaseline = "middle";
    ctx.textAlign = "right";
    ctx.fillText(marcaDagua, largura - fonte * 0.6, altura - faixa / 2, largura - fonte * 1.2);
  }

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Falha ao comprimir imagem"))), "image/jpeg", qualidade),
  );
}
