// Reduz a foto da câmera antes de subir: no wifi da festa, 12 MP viram ~300 KB, e a miniatura da grade ~40 KB.

const abrir = async (arquivo: Blob): Promise<ImageBitmap | HTMLImageElement> => {
    // imageOrientation respeita o EXIF: foto em pé no celular continua em pé.
    if ("createImageBitmap" in window) {
        try {
            return await createImageBitmap(arquivo, { imageOrientation: "from-image" });
        } catch {
            // Safari antigo não aceita as opções; cai para o <img>, que também já gira pelo EXIF.
        }
    }
    const url = URL.createObjectURL(arquivo);
    try {
        const img = new Image();
        img.src = url;
        await img.decode();
        return img;
    } finally {
        URL.revokeObjectURL(url);
    }
};

const desenhar = (fonte: ImageBitmap | HTMLImageElement, lado: number, qualidade: number) => {
    const largura = "naturalWidth" in fonte ? fonte.naturalWidth : fonte.width;
    const altura = "naturalHeight" in fonte ? fonte.naturalHeight : fonte.height;
    const escala = Math.min(1, lado / Math.max(largura, altura));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(largura * escala);
    canvas.height = Math.round(altura * escala);
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(fonte, 0, 0, canvas.width, canvas.height);
    return new Promise<Blob>((ok, erro) =>
        canvas.toBlob((b) => (b ? ok(b) : erro(new Error("Não foi possível preparar a foto."))), "image/jpeg", qualidade),
    );
};

export const prepararFoto = async (arquivo: File) => {
    let fonte: ImageBitmap | HTMLImageElement;
    try {
        fonte = await abrir(arquivo);
    } catch {
        throw new Error("Este formato de foto não abriu aqui. Tente tirar de novo pela câmera.");
    }
    try {
        const [foto, miniatura] = await Promise.all([desenhar(fonte, 1600, 0.82), desenhar(fonte, 480, 0.74)]);
        return { foto, miniatura };
    } finally {
        if ("close" in fonte) fonte.close();
    }
};
