import { useEffect, useRef } from "react";
import { gsap, lenis, semMovimento } from "../lib/rolagem";

// Faixa que corre devagar entre a capa e a história. A segunda metade repete a primeira para o laço não ter emenda.
// Ela sente a rolagem: acelera e entorta quando se rola rápido, e corre ao contrário quando se sobe.
//
// Uma escrita de transform por quadro, numa camada só (a correia): posição e inclinação juntas.
// Antes era uma animação CSS com o playbackRate trocado a cada quadro (cada troca reiniciava a animação no
// compositor e forçava um commit) e mais uma inclinação em cada trilha.
const VOLTA_S = 60; // segundos para a correia andar uma trilha inteira, parada

export const Letreiro = ({ frases }: { frases: string[] }) => {
    const faixa = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const el = faixa.current;
        const correia = el?.querySelector<HTMLElement>(".letreiro-correia");
        if (!el || !correia || semMovimento()) return;
        const trilha = correia.querySelector<HTMLElement>(".letreiro-trilha");

        let largura = trilha?.offsetWidth ?? 0;
        const medida = new ResizeObserver(() => (largura = trilha?.offsetWidth ?? 0));
        if (trilha) medida.observe(trilha);

        let alvo = 0;
        let atual = 0;
        let pos = 0;
        let visivel = false;
        let pausado = false;
        let escrito = "";

        const aoRolar = ({ velocity }: { velocity: number }) => (alvo = velocity);
        const passo = (_t: number, dt: number) => {
            if (!visivel || !largura) return;
            alvo *= 0.9; // sem rolagem, a velocidade volta a zero sozinha
            atual += (alvo - atual) * 0.12;
            if (Math.abs(alvo) < 0.01 && Math.abs(atual) < 0.01) alvo = atual = 0;
            const taxa = pausado ? 0 : gsap.utils.clamp(-6, 8, 1 + atual * 0.35);
            // dt limitado: voltar de outra aba não pode dar um salto na faixa.
            pos = (pos + (largura / VOLTA_S) * taxa * (Math.min(dt, 50) / 1000)) % largura;
            if (pos < 0) pos += largura;
            const inclina = Math.round(gsap.utils.clamp(-9, 9, -atual * 0.5) * 10) / 10;
            const valor = `translate3d(${(-pos).toFixed(1)}px,0,0)${inclina ? ` skewX(${inclina}deg)` : ""}`;
            if (valor !== escrito) {
                correia.style.transform = valor;
                escrito = valor;
            }
        };

        const olho = new IntersectionObserver(([e]) => (visivel = e.isIntersecting));
        olho.observe(el);
        const entrar = () => (pausado = true);
        const sair = () => (pausado = false);
        el.addEventListener("pointerenter", entrar);
        el.addEventListener("pointerleave", sair);
        const desliga = lenis.on("scroll", aoRolar);
        gsap.ticker.add(passo);
        return () => {
            desliga();
            gsap.ticker.remove(passo);
            olho.disconnect();
            medida.disconnect();
            el.removeEventListener("pointerenter", entrar);
            el.removeEventListener("pointerleave", sair);
        };
    }, []);

    const trilha = (oculta: boolean) => (
        <div className="letreiro-trilha" aria-hidden={oculta || undefined}>
            {[...frases, ...frases].map((f, i) => (
                <span key={i} className="letreiro-item">
                    {f}
                    <i aria-hidden>✦</i>
                </span>
            ))}
        </div>
    );

    return (
        <div className="letreiro" ref={faixa}>
            <div className="letreiro-correia">
                {trilha(false)}
                {trilha(true)}
            </div>
        </div>
    );
};
