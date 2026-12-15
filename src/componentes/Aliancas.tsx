import { useEffect, useRef, useState } from "react";
import { useGSAP } from "@gsap/react";
import { gsap, quandoParado, semMovimento, semSaltar } from "../lib/rolagem";
import type { CenaAliancas } from "./aliancasCena";
import { AvisoRolar } from "./AvisoRolar";
import { esconderAviso } from "../lib/avisoRolar";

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
    // Uma vez por visita: depois de entrelaçadas, as alianças ficam paradas e juntas (um F5 recomeça).
    const concluido = useRef(false);
    const [plano, setPlano] = useState(() => semMovimento());

    useEffect(() => {
        if (plano) return;
        const el = secao.current;
        if (!el) return;
        let vivo = true;
        let iniciou = false;
        // Montar a cena (baixar o three.js, gerar o ambiente, compilar os shaders) trava a página por um instante.
        // Fazer isso no meio da rolagem era um tranco visível; agora roda no primeiro momento ocioso depois de abrir,
        // enquanto o convidado ainda olha o convite. Se ele rolar rápido, a proximidade da seção adianta.
        const iniciar = () => {
            if (iniciou) return;
            iniciou = true;
            olho.disconnect();
            import("./aliancasCena")
                .then(({ criarCenaAliancas }) => {
                    if (!vivo || !tela.current) return;
                    cena.current = criarCenaAliancas(tela.current);
                    cena.current.definir(progresso.current);
                    if (concluido.current) cena.current.congelar();
                })
                .catch(() => vivo && setPlano(true));
        };
        const olho = new IntersectionObserver(([e]) => e.isIntersecting && iniciar(), { rootMargin: "150% 0px" });
        olho.observe(el);
        const ocioso = window.requestIdleCallback
            ? window.requestIdleCallback(iniciar, { timeout: 4000 })
            : window.setTimeout(iniciar, 1500);
        const aoMudar = () => cena.current?.redimensionar();
        window.addEventListener("resize", aoMudar);
        return () => {
            vivo = false;
            olho.disconnect();
            if (window.cancelIdleCallback) window.cancelIdleCallback(ocioso);
            else clearTimeout(ocioso);
            window.removeEventListener("resize", aoMudar);
            cena.current?.destruir();
            cena.current = null;
        };
    }, [plano]);

    useGSAP(
        () => {
            if (plano) return;
            const q = gsap.utils.selector(secao);
            const aviso = q(".aviso-rolar")[0];
            const estado = { p: 0 };
            let cancelarFim: (() => void) | null = null;

            // Terminou de entrelaçar: a cena sai do pin (sem as 2,2 telas de rolagem presa) e congela no par junto.
            // Voltar para cima mostra as alianças paradas, sem refazer a animação nem gastar GPU.
            const encerrar = () => {
                cancelarFim = null;
                const el = secao.current;
                // Voltou para dentro da cena antes de parar: ela continua presa; o fim é agendado de novo ao terminar.
                if (concluido.current || !el || (tl.scrollTrigger?.progress ?? 1) < 1) return;
                concluido.current = true;
                tl.progress(1); // o scrub pode ter ficado um pouco atrás
                progresso.current = 1;
                semSaltar(el, () => tl.scrollTrigger?.kill()); // desfaz o pin e mantém o estado final
                cena.current?.congelar();
            };
            // Só com a rolagem parada (fora do quadro do GSAP, sem dedo na tela e sem inércia): desfazer o pin muda a
            // rolagem, e no meio de um gesto no celular isso dava tranco.
            const agendarFim = () => {
                if (!concluido.current && !cancelarFim) cancelarFim = quandoParado(encerrar);
            };

            const tl = gsap.timeline({
                defaults: { ease: "none" },
                onComplete: agendarFim,
                scrollTrigger: {
                    trigger: secao.current,
                    start: "top top",
                    end: "+=220%",
                    pin: true,
                    anticipatePin: 1,
                    scrub: 0.8,
                    // Recarregou a página já abaixo das alianças: começa com elas juntas.
                    onRefresh: (self) => self.progress >= 1 && agendarFim(),
                },
            });
            tl
                .to(estado, { p: 1, duration: 1, onUpdate: () => {
                    progresso.current = estado.p;
                    cena.current?.definir(estado.p);
                    // Com a segunda frase na tela, a cena já terminou: a dica sai antes do pin soltar.
                    esconderAviso(aviso, estado.p > 0.82);
                } }, 0)
                .fromTo(q(".aliancas-frase-1"), { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.12 }, 0.04)
                .to(q(".aliancas-frase-1"), { opacity: 0, y: -24, duration: 0.1 }, 0.36)
                .fromTo(q(".aliancas-brilho"), { opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1.1, duration: 0.06 }, 0.5)
                .to(q(".aliancas-brilho"), { opacity: 0, scale: 1.5, duration: 0.12 }, 0.56)
                .fromTo(q(".aliancas-frase-2"), { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.14 }, 0.64);
            return () => cancelarFim?.();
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
            <AvisoRolar className="aviso-rolar-solto" />
        </section>
    );
};
