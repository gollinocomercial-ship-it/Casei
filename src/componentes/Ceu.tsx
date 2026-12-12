import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import type { Evento } from "../lib/api";
import { gsap, semMovimento } from "../lib/rolagem";

// "16h", "16h30", "16:30", "às 18 h" viram horas decimais. Sem número, fica de fora do céu.
const lerHora = (texto: string) => {
    const m = texto.match(/(\d{1,2})\s*(?:h|:)?\s*(\d{2})?/i);
    if (!m) return null;
    const h = Number(m[1]) + (m[2] ? Number(m[2]) / 60 : 0);
    return h >= 0 && h < 24 ? h : null;
};

// Tarde, hora dourada, crepúsculo e noite: o céu passa por eles conforme se rola.
const ceus = [
    ["#f7d9a8", "#fbeedd"],
    ["#f2a477", "#f9cf9e"],
    ["#5e4b70", "#d88d77"],
    ["#1a2036", "#3b3f5e"],
];

const estrelas = Array.from({ length: 26 }, (_, i) => ({
    left: `${(i * 37.3) % 100}%`,
    top: `${(i * 23.7) % 92}%`,
    animationDelay: `${(i % 7) * 0.45}s`,
    scale: 0.6 + ((i * 13) % 10) / 12,
}));

// Faixa de céu acima da programação: o sol desce, as estrelas acendem e cada momento do dia
// acende no horário dele, junto com o cartão correspondente.
export const Ceu = ({ eventos }: { eventos: Evento[] }) => {
    const ceu = useRef<HTMLDivElement>(null);
    const horas = eventos.map((e) => lerHora(e.horario));
    const validas = horas.filter((h): h is number => h !== null);
    const inicio = validas.length ? Math.min(...validas) - 1.5 : 15;
    const fim = validas.length ? Math.max(...validas) + 3 : 23;
    const fracao = (h: number) => (h - inicio) / (fim - inicio);

    useGSAP(
        () => {
            const el = ceu.current;
            if (!el) return;
            const q = gsap.utils.selector(el);
            const sol = q(".ceu-sol")[0] as HTMLElement;
            const lua = q(".ceu-lua")[0] as HTMLElement;
            const brilhoEstrelas = q(".ceu-estrelas")[0] as HTMLElement;
            const marcos = q(".ceu-marco") as HTMLElement[];
            const cartoes = gsap.utils.toArray<HTMLElement>(".dia-evento", el.closest("section"));
            const alto = gsap.utils.interpolate(ceus.map((c) => c[0]));
            const baixo = gsap.utils.interpolate(ceus.map((c) => c[1]));

            const aplicar = (s: number) => {
                const { clientWidth: l, clientHeight: h } = el;
                el.style.setProperty("--ceu-alto", alto(s));
                el.style.setProperty("--ceu-baixo", baixo(s));
                // O sol desce da esquerda e mergulha atrás dos morros; a lua sobe à direita.
                sol.style.transform = `translate(${l * (0.08 + 0.8 * s)}px, ${h * (0.18 + 0.78 * Math.pow(s, 1.4))}px)`;
                const subida = gsap.utils.clamp(0, 1, (s - 0.62) / 0.38);
                lua.style.transform = `translate(${l * 0.86}px, ${h * (0.72 - 0.5 * subida)}px)`;
                lua.style.opacity = String(subida);
                brilhoEstrelas.style.opacity = String(gsap.utils.clamp(0, 1, (s - 0.55) / 0.3));
                horas.forEach((hora, i) => {
                    const aceso = hora !== null && s >= fracao(hora) - 0.005;
                    marcos[i]?.classList.toggle("aceso", aceso);
                    cartoes[i]?.classList.toggle("aceso", aceso);
                });
            };

            if (semMovimento()) {
                aplicar(0.4);
                return;
            }
            aplicar(0);
            const estado = { s: 0 };
            gsap.to(estado, {
                s: 1,
                ease: "none",
                onUpdate: () => aplicar(estado.s),
                scrollTrigger: { trigger: el, start: "top 80%", end: "bottom 15%", scrub: 0.6 },
            });
        },
        { scope: ceu },
    );

    return (
        <div ref={ceu} className="ceu" aria-hidden>
            <div className="ceu-estrelas">
                {estrelas.map((e, i) => (
                    <span key={i} style={{ left: e.left, top: e.top, animationDelay: e.animationDelay, scale: String(e.scale) }} />
                ))}
            </div>
            <div className="ceu-astro ceu-sol" />
            <div className="ceu-astro ceu-lua" />
            <div className="ceu-horizonte">
                <svg viewBox="0 0 1000 100" preserveAspectRatio="none">
                    <path d="M0 52 C 120 20, 230 30, 330 48 S 560 18, 700 40 S 900 30, 1000 44 V100 H0 Z" fill="currentColor" opacity="0.55" />
                    <path d="M0 70 C 160 46, 300 58, 460 66 S 760 44, 1000 62 V100 H0 Z" fill="currentColor" />
                </svg>
            </div>
            <ul className="ceu-marcos">
                {eventos.map((e, i) => {
                    const hora = horas[i];
                    return (
                        <li key={i} className="ceu-marco" hidden={hora === null} style={{ left: `${8 + 84 * fracao(hora ?? inicio)}%` }}>
                            <b>{e.horario}</b>
                            {e.titulo}
                        </li>
                    );
                })}
            </ul>
        </div>
    );
};
