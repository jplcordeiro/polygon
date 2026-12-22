export async function pdfParaPng(pdf: Blob, escala = 2): Promise<Blob> {
  const [pdfjs, { default: worker }] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  const carregamento = pdfjs.getDocument({ data: new Uint8Array(await pdf.arrayBuffer()) });
  try {
    const documento = await carregamento.promise;
    const pagina = await documento.getPage(1);
    const viewport = pagina.getViewport({ scale: escala });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    await pagina.render({ canvas, viewport }).promise;
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (png) => (png ? resolve(png) : reject(new Error("canvas vazio"))),
        "image/png",
      ),
    );
  } finally {
    await carregamento.destroy();
  }
}

function baixar(arquivo: File) {
  const url = URL.createObjectURL(arquivo);
  const link = document.createElement("a");
  link.href = url;
  link.download = arquivo.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export async function entregar(arquivo: File): Promise<void> {
  const ehCelular = window.matchMedia?.("(pointer: coarse)").matches ?? false;
  if (!ehCelular || !navigator.canShare?.({ files: [arquivo] })) {
    baixar(arquivo);
    return;
  }
  try {
    await navigator.share({ files: [arquivo] });
  } catch (erro) {
    if (erro instanceof DOMException && erro.name === "AbortError") return;
    throw erro;
  }
}
