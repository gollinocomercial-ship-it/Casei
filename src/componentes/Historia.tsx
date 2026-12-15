import { useRef, type CSSProperties } from "react";
import { useGSAP } from "@gsap/react";
import type { Momento } from "../lib/api";
import { gsap, semMovimento } from "../lib/rolagem";
import { Ramo } from "./Icones";
import { Revelar } from "./Revelar";
import { AvisoRolar } from "./AvisoRolar";
import { esconderAviso } from "../lib/avisoRolar";

const Cabeca = () => (
    <Revelar className="secao-cabeca">
        <span className="sobrancelha">Nossa história</span>
        <h2 className="secao-titulo">
            Até aqui, <em>juntos</em>
        </h2>
    </Revelar>
);

// Linha do tempo em polaroids, alternando os lados. Fica para quem pede menos movimento.
const Linha = ({ momentos }: { momentos: Momento[] }) => (
    <section id="historia" className="secao secao-historia">
        <Cabeca />
        <ol className="historia">
            {momentos.map((m, i) => (
                <li key={i} className="historia-momento">
                    <Revelar className="historia-revelar" atraso={80}>
                        <figure className="polaroid" style={{ "--giro": `${i % 2 ? 2.4 : -2.8}deg` } as CSSProperties}>
                            <span className="polaroid-fita" aria-hidden />
                            {m.imagem_url ? (
                                <img src={m.imagem_url} alt={m.titulo} loading="lazy" />
                            ) : (
                                <span className="polaroid-vazia" aria-hidden>
                                    {m.data}
                                </span>
                            )}
                            <figcaption>{m.titulo}</figcaption>
                        </figure>
                    </Revelar>
                    <Revelar className="historia-texto" atraso={200}>
                        <span className="historia-data">{m.data}</span>
                        <h3>{m.titulo}</h3>
                        <p>{m.texto}</p>
                    </Revelar>
                </li>
            ))}
        </ol>
    </section>
);

const PaginaMomento = ({ m, i }: { m: Momento; i: number }) => (
    <div className="album-momento">
        <figure className="album-foto" style={{ "--giro": `${i % 2 ? 1.6 : -1.8}deg` } as CSSProperties}>
            {m.imagem_url ? (
                <img src={m.imagem_url} alt={m.titulo} />
            ) : (
                <span className="polaroid-vazia" aria-hidden>
                    {m.data}
                </span>
            )}
            <figcaption>{m.data}</figcaption>
        </figure>
        <div className="album-texto">
            <h3>{m.titulo}</h3>
            <p>{m.texto}</p>
        </div>
    </div>
);

const PaginaData = ({ grande, rotulo }: { grande: string; rotulo: string }) => (
    <div className="album-data-grande">
        <span>{rotulo}</span>
        <strong>{grande}</strong>
        <Ramo className="ramo" />
    </div>
);

// Álbum aberto preso na tela: cada trecho de rolagem vira uma página.
// À esquerda fica a data escrita à mão; à direita, a foto e o que aconteceu.
// No celular, uma página só: as folhas viram para fora.
export const Historia = ({ momentos, ano }: { momentos: Momento[]; ano?: string }) => {
    const secao = useRef<HTMLElement>(null);
    const contador = useRef<HTMLSpanElement>(null);
    const reduzido = semMovimento();
    const n = momentos.length;

    useGSAP(
        () => {
            if (reduzido) return;
            const folhas = gsap.utils.toArray<HTMLElement>(".album-folha", secao.current);
            const luzes = folhas.map((f) => Array.from(f.querySelectorAll<HTMLElement>(".album-luz")));
            const aviso = secao.current?.querySelector(".aviso-rolar");
            const facilita = gsap.parseEase("power2.inOut");
            const estado = { p: 0 };
            // Só escreve o que mudou: folhas paradas (já viradas ou ainda por virar) não tocam no estilo,
            // e trocar o z-index à toa reordenava as camadas.
            const escritas = folhas.map(() => ({ giro: "", z: "", brilho: "" }));
            // No celular o álbum é um calendário: a folha vira para cima pela espiral (eixo X), não para o lado.
            // De lado, numa página só, ela saía da tela e sumia no vazio.
            const celular = window.matchMedia("(max-width: 48rem)");

            const aplicar = () => {
                const p = estado.p;
                folhas.forEach((folha, k) => {
                    const t = gsap.utils.clamp(0, 1, p - k);
                    const e = facilita(t);
                    const feito = escritas[k];
                    // No celular a folha tomba para trás, por cima da espiral: encolhe em vez de crescer, então não
                    // vaza da capa nem borra o texto. Para de pé (90°), onde some, e usa a rolagem inteira até lá.
                    const giro = celular.matches ? `rotateX(${(-90 * e).toFixed(2)}deg)` : `rotateY(${(-180 * e).toFixed(2)}deg)`;
                    if (giro !== feito.giro) folha.style.transform = feito.giro = giro;
                    // Virando, fica por cima de tudo; depois, as viradas se empilham na ordem.
                    const z = String(t > 0 && t < 1 ? 3 * n : t >= 1 ? k + 1 : 2 * n - k);
                    if (z !== feito.z) folha.style.zIndex = feito.z = z;
                    const brilho = (Math.sin(Math.PI * e) * 0.7).toFixed(3);
                    if (brilho !== feito.brilho) {
                        feito.brilho = brilho;
                        luzes[k].forEach((luz) => (luz.style.opacity = brilho));
                    }
                });
                if (contador.current) contador.current.textContent = `${Math.min(n, Math.floor(p + 0.5) + 1)} / ${n}`;
                // A última folha está virando: dali em diante a página solta sozinha.
                esconderAviso(aviso, p > n - 0.5);
            };
            aplicar();

            gsap.to(estado, {
                p: n,
                ease: "none",
                onUpdate: aplicar,
                scrollTrigger: { trigger: secao.current, start: "top top", end: `+=${n * 85}%`, pin: true, anticipatePin: 1, scrub: 0.7 },
            });
        },
        { scope: secao },
    );

    if (reduzido) return <Linha momentos={momentos} />;

    return (
        <section id="historia" ref={secao} className="secao-historia album-cena">
            <Cabeca />
            <div className="album">
                <div className="album-pagina album-esquerda" aria-hidden>
                    <PaginaData grande={momentos[0].data} rotulo="Capítulo 1" />
                </div>
                <div className="album-pagina album-direita">
                    <div className="album-data-grande album-fim">
                        <span>Próximo capítulo</span>
                        <strong>com vocês</strong>
                        <p>A gente escreve a próxima página no dia do casamento.</p>
                        <Ramo className="ramo" />
                    </div>
                </div>
                {momentos.map((m, k) => (
                    <div key={k} className="album-folha" style={{ zIndex: 2 * n - k }}>
                        <div className="album-folha-face album-frente">
                            <PaginaMomento m={m} i={k} />
                            <div className="album-luz" aria-hidden />
                        </div>
                        <div className="album-folha-face album-verso" aria-hidden>
                            {k + 1 < n ? (
                                <PaginaData grande={momentos[k + 1].data} rotulo={`Capítulo ${k + 2}`} />
                            ) : (
                                <PaginaData grande={ano ?? "Agora"} rotulo="O grande dia" />
                            )}
                            <div className="album-luz" aria-hidden />
                        </div>
                    </div>
                ))}
            </div>
            <div className="album-rodape">
                <span ref={contador} className="album-contador" aria-hidden>
                    1 / {n}
                </span>
                <AvisoRolar texto="Role para folhear" />
            </div>
        </section>
    );
};
