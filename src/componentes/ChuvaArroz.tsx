import { useEffect, useRef } from "react";

type Grao = { x: number; y: number; vx: number; vy: number; giro: number; vgiro: number; tam: number; tipo: "arroz" | "petala"; cor: string };

const coresPetala = ["#f0d4c8", "#e8c2b2", "#f6e7d4", "#e9dcc3"];

// Chuva de arroz e pétalas quando o Pix aparece. Roda ~4s e para sozinha.
export const ChuvaArroz = ({ disparo }: { disparo: number }) => {
    const tela = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const canvas = tela.current;
        if (!disparo || !canvas || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        const ctx = canvas.getContext("2d")!;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const L = window.innerWidth;
        const A = window.innerHeight;
        canvas.width = L * dpr;
        canvas.height = A * dpr;
        ctx.scale(dpr, dpr);

        // Dois "punhados" jogados dos cantos de cima, mais uma garoa do topo.
        const graos: Grao[] = Array.from({ length: L < 600 ? 110 : 170 }, (_, i) => {
            const punhado = i % 3;
            const petala = Math.random() < 0.3;
            const lado = punhado === 0 ? -1 : 1;
            return {
                x: punhado === 2 ? Math.random() * L : punhado === 0 ? -10 : L + 10,
                y: punhado === 2 ? -20 - Math.random() * A * 0.4 : A * (0.15 + Math.random() * 0.25),
                vx: punhado === 2 ? (Math.random() - 0.5) * 1.2 : -lado * (4 + Math.random() * 7),
                vy: punhado === 2 ? 1 + Math.random() * 2 : -(6 + Math.random() * 7),
                giro: Math.random() * Math.PI * 2,
                vgiro: (Math.random() - 0.5) * 0.3,
                tam: petala ? 7 + Math.random() * 6 : 2.2 + Math.random() * 1.3,
                tipo: petala ? "petala" : "arroz",
                cor: petala ? coresPetala[Math.floor(Math.random() * coresPetala.length)] : "#fffdf6",
            };
        });

        const inicio = performance.now();
        let quadro = 0;
        const desenhar = (agora: number) => {
            const t = agora - inicio;
            ctx.clearRect(0, 0, L, A);
            ctx.globalAlpha = t > 3200 ? Math.max(0, 1 - (t - 3200) / 800) : 1;
            for (const g of graos) {
                // Pétala plana: cai devagar e balança; arroz é pesado.
                const ar = g.tipo === "petala" ? 0.94 : 0.985;
                g.vx *= ar;
                g.vy = g.vy * ar + (g.tipo === "petala" ? 0.09 : 0.32);
                g.x += g.vx + (g.tipo === "petala" ? Math.sin(t / 300 + g.giro) * 0.8 : 0);
                g.y += g.vy;
                g.giro += g.vgiro;
                ctx.save();
                ctx.translate(g.x, g.y);
                ctx.rotate(g.giro);
                ctx.fillStyle = g.cor;
                ctx.beginPath();
                if (g.tipo === "arroz") {
                    ctx.shadowColor = "rgba(90,70,40,0.35)";
                    ctx.shadowBlur = 2;
                    ctx.ellipse(0, 0, g.tam * 1.9, g.tam * 0.75, 0, 0, Math.PI * 2);
                } else {
                    // Escala vertical oscilando simula a pétala girando no ar.
                    ctx.scale(1, Math.abs(Math.sin(t / 260 + g.giro)) * 0.7 + 0.3);
                    ctx.moveTo(0, -g.tam);
                    ctx.bezierCurveTo(g.tam, -g.tam * 0.4, g.tam * 0.6, g.tam * 0.8, 0, g.tam);
                    ctx.bezierCurveTo(-g.tam * 0.6, g.tam * 0.8, -g.tam, -g.tam * 0.4, 0, -g.tam);
                }
                ctx.fill();
                ctx.restore();
            }
            if (t < 4000) quadro = requestAnimationFrame(desenhar);
            else ctx.clearRect(0, 0, L, A);
        };
        quadro = requestAnimationFrame(desenhar);
        return () => {
            cancelAnimationFrame(quadro);
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.clearRect(0, 0, canvas.width, canvas.height);
        };
    }, [disparo]);

    return <canvas ref={tela} className="chuva-arroz" aria-hidden />;
};
