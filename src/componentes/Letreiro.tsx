import { useEffect, useRef } from "react";
import { gsap, lenis, semMovimento } from "../lib/rolagem";

// Faixa que corre devagar entre a capa e a história. A segunda metade repete a primeira para o laço não ter emenda.
// Ela sente a rolagem: acelera e entorta quando se rola rápido, e corre ao contrário quando se sobe.
export const Letreiro = ({ frases }: { frases: string[] }) => {
    const faixa = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const el = faixa.current;
        if (!el || semMovimento()) return;
        const correia = el.querySelector<HTMLElement>(".letreiro-correia");
        let alvo = 0;
        let atual = 0;
        let visivel = false;

        const aoRolar = ({ velocity }: { velocity: number }) => (alvo = velocity);
        const passo = () => {
            if (!visivel) return;
            alvo *= 0.9; // sem rolagem, a velocidade volta a zero sozinha
            atual += (alvo - atual) * 0.12;
            const animacao = correia?.getAnimations()[0];
            if (animacao) animacao.playbackRate = gsap.utils.clamp(-6, 8, 1 + atual * 0.35);
            el.style.setProperty("--letreiro-inclina", `${gsap.utils.clamp(-9, 9, -atual * 0.5)}deg`);
        };

        const olho = new IntersectionObserver(([e]) => (visivel = e.isIntersecting));
        olho.observe(el);
        const desliga = lenis.on("scroll", aoRolar);
        gsap.ticker.add(passo);
        return () => {
            desliga();
            gsap.ticker.remove(passo);
            olho.disconnect();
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
