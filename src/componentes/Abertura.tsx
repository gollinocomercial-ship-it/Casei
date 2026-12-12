import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import { gsap, lenis, semMovimento, ScrollTrigger } from "../lib/rolagem";

// Convite fechado com selo de cera, preso na tela. A rolagem rompe o selo, abre a aba,
// sobe o cartão e o cartão cresce até virar a capa. Tocar no selo faz a rolagem sozinho.
// Com movimento reduzido a página começa direto na capa.
export const Abertura = ({ noivo, noiva }: { noivo: string; noiva: string }) => {
    const cena = useRef<HTMLElement>(null);
    const gatilho = useRef<ScrollTrigger | null>(null);
    const reduzido = semMovimento();

    useGSAP(
        () => {
            if (reduzido) return;
            const q = gsap.utils.selector(cena);
            const tl = gsap.timeline({
                defaults: { ease: "none" },
                scrollTrigger: {
                    trigger: cena.current,
                    start: "top top",
                    end: "+=170%",
                    pin: true,
                    scrub: 0.6,
                },
            });
            gatilho.current = tl.scrollTrigger ?? null;

            tl.to(q(".convite-dica, .abertura-pular"), { opacity: 0, y: 12, duration: 0.08 }, 0)
                .set(q(".convite-selo"), { pointerEvents: "none" }, 0.05)
                // O selo racha: as duas metades se afastam girando.
                .to(q(".convite-selo-a"), { xPercent: -38, yPercent: 40, rotate: -28, opacity: 0, duration: 0.16 }, 0.04)
                .to(q(".convite-selo-b"), { xPercent: 38, yPercent: 46, rotate: 24, opacity: 0, duration: 0.16 }, 0.04)
                // A aba gira por cima e passa para trás do cartão quando fica de lado.
                .to(q(".envelope-aba"), { rotateX: 180, duration: 0.22 }, 0.12)
                .set(q(".envelope-aba"), { zIndex: 0 }, 0.23)
                .to(q(".envelope-cartao"), { yPercent: -56, duration: 0.24 }, 0.3)
                // O envelope desce e some; o cartão vem para a frente e cresce até tomar a tela.
                .to(q(".envelope-costas, .envelope-bolso, .envelope-aba"), { yPercent: 70, opacity: 0, duration: 0.3 }, 0.56)
                .set(q(".envelope-cartao"), { zIndex: 5 }, 0.56)
                .to(q(".envelope-cartao"), { yPercent: -10, scale: 3.2, duration: 0.4 }, 0.56)
                .to(q(".envelope-cartao-texto"), { opacity: 0, duration: 0.12 }, 0.62)
                .to(q(".envelope-cartao"), { opacity: 0, duration: 0.16 }, 0.84);
        },
        { scope: cena },
    );

    if (reduzido) return null;

    const inicial = (n: string) => n.trim()[0] ?? "";
    const marca = (
        <span className="convite-selo-marca">
            {inicial(noivo)}
            <i>&amp;</i>
            {inicial(noiva)}
        </span>
    );
    const abrir = () => {
        const st = gatilho.current;
        if (st) lenis.scrollTo(st.end, { duration: 2.6 });
    };
    const pular = () => {
        const st = gatilho.current;
        if (st) lenis.scrollTo(st.end + 2, { immediate: true });
    };

    return (
        <section ref={cena} className="convite" aria-label="Convite">
            <div className="convite-envelope envelope">
                <div className="envelope-costas" />
                <div className="envelope-cartao">
                    <div className="envelope-cartao-texto">
                        <span className="envelope-cartao-sobre">Lista de presentes de</span>
                        <span className="envelope-cartao-nomes">
                            {noivo.split(" ")[0]} <i>&amp;</i> {noiva.split(" ")[0]}
                        </span>
                    </div>
                </div>
                <div className="envelope-bolso" />
                <div className="envelope-aba" />
                <button className="envelope-selo convite-selo" onClick={abrir} aria-label="Abrir o convite">
                    <span className="convite-selo-a" aria-hidden>
                        {marca}
                    </span>
                    <span className="convite-selo-b" aria-hidden>
                        {marca}
                    </span>
                </button>
            </div>
            <p className="abertura-dica convite-dica">
                Role ou toque no selo
                <span className="convite-seta" aria-hidden />
            </p>
            <button className="abertura-pular" onClick={pular}>
                Pular
            </button>
        </section>
    );
};
