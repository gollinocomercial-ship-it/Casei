// Cartão de lembrança 1080×1350 (formato de post) desenhado em canvas, sem valor do presente.

type Dados = { convidado: string; noivo: string; noiva: string; presente: string };

const quebrar = (ctx: CanvasRenderingContext2D, texto: string, largura: number) => {
    const linhas: string[] = [];
    let atual = "";
    for (const palavra of texto.split(" ")) {
        const teste = atual ? `${atual} ${palavra}` : palavra;
        if (ctx.measureText(teste).width > largura && atual) {
            linhas.push(atual);
            atual = palavra;
        } else atual = teste;
    }
    if (atual) linhas.push(atual);
    return linhas;
};

const raminho = (ctx: CanvasRenderingContext2D, x: number, y: number, espelho: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(espelho, 1);
    ctx.strokeStyle = "#6f8063";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(90, -12, 170, 10);
    ctx.stroke();
    for (let i = 0; i < 7; i++) {
        const t = i / 7;
        const px = 20 + t * 140;
        const py = -6 + t * 10;
        for (const lado of [-1, 1]) {
            ctx.save();
            ctx.translate(px, py);
            ctx.rotate(lado * 0.8 - 0.3);
            ctx.fillStyle = i % 2 ? "#8a9a7b" : "#a3b192";
            ctx.beginPath();
            ctx.ellipse(13, 0, 15, 6, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }
    }
    ctx.restore();
};

export const gerarLembranca = async ({ convidado, noivo, noiva, presente }: Dados): Promise<Blob> => {
    await Promise.all([
        document.fonts.load('300 80px "Fraunces"'),
        document.fonts.load('italic 300 80px "Fraunces"'),
        document.fonts.load('600 30px "Manrope"'),
        document.fonts.load('500 60px "Caveat"'),
    ]).catch(() => undefined);

    const L = 1080;
    const A = 1350;
    const c = document.createElement("canvas");
    c.width = L;
    c.height = A;
    const ctx = c.getContext("2d")!;

    // Papel creme com leve vinheta.
    ctx.fillStyle = "#f8f3ea";
    ctx.fillRect(0, 0, L, A);
    const vinheta = ctx.createRadialGradient(L / 2, A / 2, A * 0.25, L / 2, A / 2, A * 0.75);
    vinheta.addColorStop(0, "rgba(255,253,248,0.9)");
    vinheta.addColorStop(1, "rgba(225,210,185,0.55)");
    ctx.fillStyle = vinheta;
    ctx.fillRect(0, 0, L, A);

    // Moldura dourada dupla.
    ctx.strokeStyle = "#b08d57";
    ctx.lineWidth = 3;
    ctx.strokeRect(54, 54, L - 108, A - 108);
    ctx.lineWidth = 1.2;
    ctx.strokeRect(70, 70, L - 140, A - 140);

    raminho(ctx, L / 2 - 14, 230, -1);
    raminho(ctx, L / 2 + 14, 230, 1);

    ctx.textAlign = "center";
    ctx.fillStyle = "#6e625a";
    ctx.font = '600 26px "Manrope", sans-serif';
    ctx.letterSpacing = "8px";
    ctx.fillText("COM CARINHO", L / 2, 340);
    ctx.letterSpacing = "0px";

    ctx.fillStyle = "#2b2420";
    ctx.font = '500 92px "Caveat", cursive';
    ctx.fillText(convidado, L / 2, 470);

    ctx.fillStyle = "#6e625a";
    ctx.font = 'italic 300 44px "Fraunces", serif';
    ctx.fillText("presenteou", L / 2, 560);

    ctx.fillStyle = "#2b2420";
    ctx.font = '300 104px "Fraunces", serif';
    ctx.fillText(noivo.split(" ")[0], L / 2, 700);
    ctx.fillStyle = "#b08d57";
    ctx.font = 'italic 300 84px "Fraunces", serif';
    ctx.fillText("&", L / 2, 790);
    ctx.fillStyle = "#2b2420";
    ctx.font = '300 104px "Fraunces", serif';
    ctx.fillText(noiva.split(" ")[0], L / 2, 900);

    ctx.fillStyle = "#56664c";
    ctx.font = 'italic 300 46px "Fraunces", serif';
    quebrar(ctx, `com ${presente.charAt(0).toLowerCase()}${presente.slice(1)}`, L - 280)
        .slice(0, 3)
        .forEach((linha, i) => ctx.fillText(linha, L / 2, 1010 + i * 60));

    raminho(ctx, L / 2 - 14, 1200, -1);
    raminho(ctx, L / 2 + 14, 1200, 1);
    ctx.fillStyle = "#b08d57";
    ctx.beginPath();
    ctx.arc(L / 2, 1202, 7, 0, Math.PI * 2);
    ctx.fill();

    return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error("canvas"))), "image/png"));
};

// Compartilha no celular (se der) ou baixa o arquivo.
export const entregarLembranca = async (blob: Blob, nomeArquivo: string) => {
    const arquivo = new File([blob], nomeArquivo, { type: "image/png" });
    if (navigator.canShare?.({ files: [arquivo] })) {
        try {
            await navigator.share({ files: [arquivo] });
            return;
        } catch (e) {
            if ((e as DOMException).name === "AbortError") return;
        }
    }
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement("a"), { href: url, download: nomeArquivo });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
};
