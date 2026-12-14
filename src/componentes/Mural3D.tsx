import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { Recado } from "../lib/api";
import { Fechar } from "./Icones";
import { Guirlanda } from "./Guirlanda";

const POR_VEZ = 9;
const molduras = ["ouro", "fina", "madeira"] as const;

// Número estável a partir do id: cada quadro mantém inclinação e profundidade entre visitas.
const hash = (texto: string) => {
    let h = 2166136261;
    for (let i = 0; i < texto.length; i++) h = Math.imul(h ^ texto.charCodeAt(i), 16777619);
    return (h >>> 0) / 4294967295;
};

const tamanho = (texto: string) => (texto.length < 70 ? "p" : texto.length < 150 ? "m" : "g");
const semMovimento = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Pétalas: posição, tempo e deriva fixos, para a cena não "pular" a cada render.
const petalas = Array.from({ length: 14 }, (_, i) => {
    const r = hash(`petala${i}`);
    const r2 = hash(`deriva${i}`);
    return {
        "--x": `${(i / 14) * 100 + r * 6}%`,
        "--dur": `${11 + r * 9}s`,
        "--atraso": `${-r2 * 20}s`,
        "--deriva": `${(r2 - 0.5) * 160}px`,
        "--escala": 0.6 + r * 0.7,
    } as CSSProperties;
});

const velas = [
    { altura: 64, x: "6%" },
    { altura: 42, x: "10.5%" },
    { altura: 88, x: "86%" },
    { altura: 56, x: "90.5%" },
    { altura: 36, x: "94%" },
];

type Aberto = { recado: Recado; origem: DOMRect; botao: HTMLButtonElement };

export const Mural3D = ({ recados, novos }: { recados: Recado[]; novos: Set<string> }) => {
    const cena = useRef<HTMLDivElement>(null);
    const parede = useRef<HTMLDivElement>(null);
    const [visiveis, setVisiveis] = useState(POR_VEZ);
    const [aberto, setAberto] = useState<Aberto | null>(null);

    // Inclinação da parede: segue o mouse (ou o giroscópio no celular) com inércia.
    useEffect(() => {
        const el = cena.current;
        const alvo = { x: 0, y: 0 };
        const atual = { x: 0, y: 0 };
        let quadro = 0;
        let ativo = false;
        if (!el || semMovimento()) return;

        // Escreve direto na parede e em cada sombra. Antes eram variáveis CSS na parede: herdadas, refaziam o
        // estilo de todos os quadros, papéis e textos a cada quadro de animação.
        let sombras: HTMLElement[] = [];
        const passo = () => {
            atual.x += (alvo.x - atual.x) * 0.08;
            atual.y += (alvo.y - atual.y) * 0.08;
            const p = parede.current;
            if (p) {
                p.style.transform = `rotateX(${(2 + atual.y * -4).toFixed(3)}deg) rotateY(${(atual.x * 6).toFixed(3)}deg)`;
                // A sombra dos quadros anda para o lado oposto da "luz".
                const sx = (atual.x * -0.35).toFixed(3);
                const sy = (0.4 + atual.y * -0.2).toFixed(3);
                for (const s of sombras) {
                    s.style.setProperty("--sx", sx);
                    s.style.setProperty("--sy", sy);
                }
            }
            const parado = Math.abs(alvo.x - atual.x) < 0.001 && Math.abs(alvo.y - atual.y) < 0.001;
            quadro = parado ? 0 : requestAnimationFrame(passo);
        };
        const animar = () => {
            if (quadro || !ativo) return;
            // Pega as sombras de novo a cada arrancada: "ver mais recados" acrescenta quadros.
            sombras = [...(parede.current?.querySelectorAll<HTMLElement>(".quadro-sombra") ?? [])];
            quadro = requestAnimationFrame(passo);
        };

        const mover = (e: PointerEvent) => {
            if (e.pointerType !== "mouse") return;
            const r = el.getBoundingClientRect();
            alvo.x = ((e.clientX - r.left) / r.width) * 2 - 1;
            alvo.y = ((e.clientY - r.top) / r.height) * 2 - 1;
            animar();
        };
        const sair = () => {
            alvo.x = 0;
            alvo.y = 0;
            animar();
        };
        // Android entrega a orientação sem pedir permissão; no iPhone a parede fica parada.
        let base: number | null = null;
        const girar = (e: DeviceOrientationEvent) => {
            if (e.gamma == null || e.beta == null) return;
            base ??= e.beta;
            alvo.x = Math.max(-1, Math.min(1, e.gamma / 25));
            alvo.y = Math.max(-1, Math.min(1, (e.beta - base) / 25));
            animar();
        };

        // Só escuta enquanto o mural está na tela.
        const observador = new IntersectionObserver(([e]) => {
            ativo = e.isIntersecting;
            el.classList.toggle("em-cena", ativo);
            if (!ativo) sair();
        });
        observador.observe(el);
        el.addEventListener("pointermove", mover);
        el.addEventListener("pointerleave", sair);
        const toque = window.matchMedia("(pointer: coarse)").matches;
        if (toque) window.addEventListener("deviceorientation", girar);
        return () => {
            observador.disconnect();
            el.removeEventListener("pointermove", mover);
            el.removeEventListener("pointerleave", sair);
            window.removeEventListener("deviceorientation", girar);
            cancelAnimationFrame(quadro);
        };
    }, []);

    const lista = recados.slice(0, visiveis);

    return (
        <>
            <div className="galeria" ref={cena}>
                <div className="galeria-parede" ref={parede}>
                    <div className="galeria-luz" aria-hidden />
                    <div className="galeria-guirlanda">
                        <Guirlanda className="galeria-guirlanda-desenho" />
                    </div>

                    <ul className="galeria-quadros">
                        {lista.map((r) => {
                            const h = hash(r.id);
                            const estilo = {
                                "--rot": `${((h - 0.5) * 4).toFixed(2)}deg`,
                                "--z": `${Math.round(24 + h * 46)}px`,
                                "--desce": `${Math.round(hash(r.id + "y") * 2.5 * 10) / 10}rem`,
                            } as CSSProperties;
                            return (
                                <li
                                    key={r.id}
                                    className={`quadro quadro-${tamanho(r.recado)} moldura-${molduras[Math.floor(h * 3)]} ${novos.has(r.id) ? "quadro-chegou" : ""}`}
                                    style={estilo}
                                >
                                    <button
                                        className="quadro-botao"
                                        onClick={(e) =>
                                            setAberto({ recado: r, origem: e.currentTarget.getBoundingClientRect(), botao: e.currentTarget })
                                        }
                                        aria-label={`Ler o recado de ${r.autor ?? "alguém anônimo"}`}
                                    >
                                        <span className="quadro-arame" aria-hidden />
                                        <span className="quadro-sombra" aria-hidden />
                                        <span className="quadro-moldura">
                                            <Papel recado={r} />
                                        </span>
                                    </button>
                                </li>
                            );
                        })}
                    </ul>

                    <div className="galeria-prateleira" aria-hidden>
                        {velas.map((v, i) => (
                            <span key={i} className="vela" style={{ "--altura": `${v.altura}px`, left: v.x, "--i": i } as CSSProperties}>
                                <span className="vela-brilho" />
                                <span className="vela-chama" />
                            </span>
                        ))}
                    </div>
                </div>

                <div className="galeria-petalas" aria-hidden>
                    {petalas.map((estilo, i) => (
                        <span key={i} className="petala" style={estilo} />
                    ))}
                </div>
            </div>

            {recados.length > visiveis && (
                <button className="botao-secundario galeria-mais" onClick={() => setVisiveis((v) => v + POR_VEZ)}>
                    Ver mais recados ({recados.length - visiveis})
                </button>
            )}

            {aberto && <QuadroAberto aberto={aberto} fechar={() => setAberto(null)} />}
        </>
    );
};

export const Papel = ({ recado, inteiro = false }: { recado: Pick<Recado, "recado" | "autor" | "papel" | "letra">; inteiro?: boolean }) => (
    <span className={`papel papel-${recado.papel} letra-${recado.letra} ${inteiro ? "papel-inteiro" : ""}`}>
        <span className="papel-texto">{recado.recado}</span>
        <span className="papel-autor">{recado.autor ?? "Anônimo"}</span>
    </span>
);

// O quadro sai da parede e vem para a frente (FLIP: anima da posição dele até o centro).
const QuadroAberto = ({ aberto, fechar }: { aberto: Aberto; fechar: () => void }) => {
    const caixa = useRef<HTMLDivElement>(null);
    const fundo = useRef<HTMLDivElement>(null);
    const fecharBotao = useRef<HTMLButtonElement>(null);
    const saindo = useRef(false);

    const deslocamento = () => {
        const fim = caixa.current!.getBoundingClientRect();
        const { origem } = aberto;
        return `translate(${origem.left + origem.width / 2 - (fim.left + fim.width / 2)}px, ${
            origem.top + origem.height / 2 - (fim.top + fim.height / 2)
        }px) scale(${origem.width / fim.width}) rotateY(-24deg)`;
    };

    useLayoutEffect(() => {
        fecharBotao.current?.focus();
        if (semMovimento()) return;
        caixa.current!.animate([{ transform: deslocamento(), opacity: 0.6 }, { transform: "none", opacity: 1 }], {
            duration: 720,
            easing: "cubic-bezier(0.32, 0.72, 0, 1)",
        });
        fundo.current!.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, easing: "ease-out" });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const encerrar = () => {
        if (saindo.current) return;
        saindo.current = true;
        const terminar = () => {
            fechar();
            aberto.botao.focus({ preventScroll: true });
        };
        if (semMovimento()) return terminar();
        fundo.current!.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 380, easing: "ease-in", fill: "forwards" });
        caixa.current!
            .animate([{ transform: "none" }, { transform: deslocamento(), opacity: 0.4 }], {
                duration: 460,
                easing: "cubic-bezier(0.55, 0, 0.75, 0.2)",
                fill: "forwards",
            })
            .finished.then(terminar);
    };

    useEffect(() => {
        const esc = (e: KeyboardEvent) => e.key === "Escape" && encerrar();
        window.addEventListener("keydown", esc);
        return () => window.removeEventListener("keydown", esc);
    });

    const { recado } = aberto;
    return (
        <div className="quadro-aberto-fundo" ref={fundo} onClick={encerrar}>
            <div
                ref={caixa}
                className={`quadro-aberto moldura-${molduras[Math.floor(hash(recado.id) * 3)]}`}
                role="dialog"
                aria-modal="true"
                aria-label={`Recado de ${recado.autor ?? "alguém anônimo"}`}
                onClick={(e) => e.stopPropagation()}
            >
                <span className="quadro-moldura">
                    <Papel recado={recado} inteiro />
                </span>
                <button ref={fecharBotao} className="botao-icone quadro-aberto-fechar" onClick={encerrar} aria-label="Fechar recado">
                    <Fechar />
                </button>
            </div>
        </div>
    );
};
