import { useEffect, useRef, useState } from "react";
import { useGSAP } from "@gsap/react";
import { gsap, semMovimento } from "../lib/rolagem";
import type { CenaAliancas } from "./aliancasCena";

// Par de alianças em traço: aparece sem WebGL ou com movimento reduzido.
const AliancasPlano = () => (
    <svg className="aliancas-plano" viewBox="0 0 220 140" fill="none" stroke="currentColor" strokeWidth="5" aria-hidden>
        <circle cx="82" cy="72" r="52" />
        <circle cx="138" cy="72" r="52" />
        <path d="M138 14 l7 -9 l7 9 l-7 6 z" strokeWidth="3" />
    </svg>
);

// Passagem da capa para a história: duas alianças 3D se aproximam com a rolagem e se entrelaçam.
// O three.js só é baixado quando a seção está a uma tela de distância.
export const Aliancas = () => {
    const secao = useRef<HTMLElement>(null);
    const tela = useRef<HTMLCanvasElement>(null);
    const cena = useRef<CenaAliancas | null>(null);
    const progresso = useRef(0);
    const [plano, setPlano] = useState(() => semMovimento());

    useEffect(() => {
        if (plano) return;
        const el = secao.current;
        if (!el) return;
        let vivo = true;
        const olho = new IntersectionObserver(
            ([e]) => {
                if (!e.isIntersecting) return;
                olho.disconnect();
                import("./aliancasCena")
                    .then(({ criarCenaAliancas }) => {
                        if (!vivo || !tela.current) return;
                        cena.current = criarCenaAliancas(tela.current);
                        cena.current.definir(progresso.current);
                    })
                    .catch(() => vivo && setPlano(true));
            },
            { rootMargin: "100% 0px" },
        );
        olho.observe(el);
        const aoMudar = () => cena.current?.redimensionar();
        window.addEventListener("resize", aoMudar);
        return () => {
            vivo = false;
            olho.disconnect();
            window.removeEventListener("resize", aoMudar);
            cena.current?.destruir();
            cena.current = null;
        };
    }, [plano]);

    useGSAP(
        () => {
            if (plano) return;
            const q = gsap.utils.selector(secao);
            const estado = { p: 0 };
            gsap.timeline({
                defaults: { ease: "none" },
                scrollTrigger: { trigger: secao.current, start: "top top", end: "+=220%", pin: true, scrub: 0.8 },
            })
                .to(estado, { p: 1, duration: 1, onUpdate: () => {
                    progresso.current = estado.p;
                    cena.current?.definir(estado.p);
                } }, 0)
                .fromTo(q(".aliancas-frase-1"), { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.12 }, 0.04)
                .to(q(".aliancas-frase-1"), { opacity: 0, y: -24, duration: 0.1 }, 0.36)
                .fromTo(q(".aliancas-brilho"), { opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1.1, duration: 0.06 }, 0.5)
                .to(q(".aliancas-brilho"), { opacity: 0, scale: 1.5, duration: 0.12 }, 0.56)
                .fromTo(q(".aliancas-frase-2"), { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.14 }, 0.64);
        },
        { scope: secao, dependencies: [plano] },
    );

    if (plano) {
        return (
            <section className="aliancas aliancas-estatica" aria-label="Dois caminhos, um só">
                <span className="sobrancelha aliancas-sobrancelha">Com vocês</span>
                <AliancasPlano />
                <div className="aliancas-frases">
                    <p className="aliancas-frase" style={{ opacity: 1 }}>
                        Dois caminhos, <em>um só</em>
                    </p>
                </div>
            </section>
        );
    }

    return (
        <section ref={secao} className="aliancas" aria-label="Dois caminhos, um só">
            <span className="sobrancelha aliancas-sobrancelha">Com vocês</span>
            <canvas ref={tela} className="aliancas-tela" aria-hidden />
            <div className="aliancas-brilho" aria-hidden />
            <div className="aliancas-frases">
                <p className="aliancas-frase aliancas-frase-1">Dois caminhos…</p>
                <p className="aliancas-frase aliancas-frase-2">
                    …que viraram <em>um só</em>
                </p>
            </div>
        </section>
    );
};
