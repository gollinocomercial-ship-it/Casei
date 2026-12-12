import { useEffect, useRef, useState } from "react";
import type { Item, ProgressoViagem } from "../lib/api";
import { useCarrinho } from "../lib/carrinho";
import { reais } from "../lib/formato";
import { Mais } from "./Icones";
import { Revelar } from "./Revelar";
import { gsap } from "../lib/rolagem";

const ROTA = "M70 236 C 230 60, 420 300, 600 170 S 880 40, 1030 96";

// Avião que voa pela rota até onde as cotas confirmadas já levaram o casal.
export const RotaViagem = ({ item, destino, progresso }: { item: Item; destino: string; progresso: ProgressoViagem }) => {
    const { adicionar, abrir, linhas, quantidadeTotal } = useCarrinho();
    const caminho = useRef<SVGPathElement>(null);
    const feito = useRef<SVGPathElement>(null);
    const aviao = useRef<SVGGElement>(null);
    const caixa = useRef<HTMLDivElement>(null);
    const [comprimento, setComprimento] = useState(0);

    const total = progresso.vendidas + progresso.restantes;
    const fracao = total ? progresso.vendidas / total : 0;
    const noCarrinho = linhas.find((l) => l.item.id === item.id)?.quantidade ?? 0;

    useEffect(() => {
        const p = caminho.current;
        if (!p) return;
        const L = p.getTotalLength();
        setComprimento(L);

        const posicionar = (f: number) => {
            const d = Math.max(1, f * L);
            const a = p.getPointAtLength(d - 1);
            const b = p.getPointAtLength(d + 1);
            const angulo = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
            aviao.current?.setAttribute("transform", `translate(${b.x} ${b.y}) rotate(${angulo})`);
            feito.current?.setAttribute("stroke-dashoffset", String(L * (1 - f)));
        };
        posicionar(0);

        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            posicionar(fracao);
            return;
        }
        // Voa junto com a rolagem: o avião sai do pino e para onde as cotas confirmadas já levaram.
        // As nuvens passam em camadas: as de trás devagar, as da frente mais rápido.
        const ctx = gsap.context(() => {
            const estado = { t: 0 };
            gsap.to(estado, {
                t: 1,
                ease: "none",
                onUpdate: () => posicionar(fracao * estado.t),
                scrollTrigger: { trigger: caixa.current, start: "top 85%", end: "center 40%", scrub: 0.8 },
            });
            const passagem = { trigger: caixa.current, start: "top bottom", end: "bottom top", scrub: true };
            gsap.fromTo(".mapa-nuvens", { x: 60 }, { x: -60, ease: "none", scrollTrigger: passagem });
            gsap.utils.toArray<HTMLElement>(".mapa-nuvem-frente").forEach((nuvem, i) => {
                gsap.fromTo(nuvem, { xPercent: 120 + i * 40 }, { xPercent: -160 - i * 60, ease: "none", scrollTrigger: passagem });
            });
        }, caixa);
        return () => ctx.revert();
    }, [fracao]);

    return (
        <section id="viagem" className="secao secao-viagem">
            <Revelar className="secao-cabeca">
                <span className="sobrancelha">Rumo à lua de mel</span>
                <h2 className="secao-titulo">
                    Destino: <em>{destino || "lua de mel"}</em>
                </h2>
                <p className="secao-texto">
                    Cada cota de {reais(item.valor_centavos)} empurra o avião um pouco mais perto. Ele anda quando os noivos confirmam o pagamento.
                </p>
            </Revelar>

            <Revelar>
                <div className="moldura">
                    <div className="moldura-nucleo mapa" ref={caixa}>
                        <span className="mapa-nuvem-frente" style={{ top: "12%", left: "18%", width: "9rem" }} aria-hidden />
                        <span className="mapa-nuvem-frente" style={{ top: "54%", left: "56%", width: "12rem", opacity: 0.7 }} aria-hidden />
                        <svg viewBox="0 0 1100 300" className="mapa-svg" role="img" aria-label={`${progresso.vendidas} de ${total} cotas presenteadas`}>
                            <g className="mapa-nuvens" aria-hidden>
                                <ellipse cx="220" cy="70" rx="58" ry="15" />
                                <ellipse cx="250" cy="58" rx="34" ry="15" />
                                <ellipse cx="760" cy="230" rx="70" ry="16" />
                                <ellipse cx="790" cy="217" rx="38" ry="15" />
                                <ellipse cx="930" cy="200" rx="44" ry="11" />
                            </g>
                            <path ref={caminho} d={ROTA} className="mapa-rota" />
                            <path
                                ref={feito}
                                d={ROTA}
                                className="mapa-rota-feita"
                                strokeDasharray={comprimento || undefined}
                                strokeDashoffset={comprimento || undefined}
                            />
                            <g transform="translate(70 236)" className="mapa-pino">
                                <circle r="9" />
                                <circle r="3.5" className="mapa-pino-miolo" />
                                <text y="34" textAnchor="middle">
                                    O casamento
                                </text>
                            </g>
                            <g transform="translate(1030 96)" className="mapa-pino mapa-pino-destino">
                                <circle r="9" />
                                <circle r="3.5" className="mapa-pino-miolo" />
                                <text y="38" textAnchor="middle">
                                    {destino || "Lua de mel"}
                                </text>
                            </g>
                            <g ref={aviao} className="mapa-aviao" aria-hidden>
                                <g transform="rotate(90) translate(-16 -16)">
                                    <path d="M16 2c1.4 0 2.3 1.6 2.3 3.6v6.6l10.4 6.2v3.1l-10.4-3.2v6.1l3.4 2.6v2.4L16 28.1l-5.7 1.3v-2.4l3.4-2.6v-6.1L3.3 21.5v-3.1l10.4-6.2V5.6C13.7 3.6 14.6 2 16 2Z" />
                                </g>
                            </g>
                        </svg>

                        <div className="mapa-rodape">
                            <div className="mapa-numeros">
                                <strong>{progresso.vendidas}</strong>
                                <span>
                                    de {total} cotas · {Math.round(fracao * 100)}% do caminho
                                </span>
                            </div>
                            <button
                                className="botao-principal pequeno"
                                disabled={item.estoque === 0 || noCarrinho >= item.estoque}
                                onClick={() => {
                                    adicionar(item);
                                    if (quantidadeTotal === 0) abrir();
                                }}
                            >
                                <span>{item.estoque === 0 ? "Viagem garantida!" : "Dar uma cota"}</span>
                                <span className="botao-principal-icone">
                                    <Mais tamanho={14} />
                                </span>
                            </button>
                        </div>
                    </div>
                </div>
            </Revelar>
        </section>
    );
};
