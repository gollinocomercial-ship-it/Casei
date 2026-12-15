import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
    buscarConfig,
    buscarEstadoPresenca,
    buscarItens,
    buscarMural,
    buscarProgressoContribuicoes,
    buscarProgressoViagem,
    buscarQuiz,
    modoDemo,
    type Config,
    type EstadoPresenca,
    type Item,
    type PerguntaQuiz,
    type ProgressoContribuicao,
    type ProgressoViagem,
    type Recado,
} from "../lib/api";
import { useCarrinho } from "../lib/carrinho";
import { dataLonga } from "../lib/formato";
import { CartaoPresente } from "../componentes/CartaoPresente";
import { Carrinho } from "../componentes/Carrinho";
import { Contagem } from "../componentes/Contagem";
import { Lua, Ramo, Sacola, Seta, Sol } from "../componentes/Icones";
import { alternarTema } from "../lib/tema";
import { Revelar } from "../componentes/Revelar";
import { Abertura } from "../componentes/Abertura";
import { BoloCapa } from "../componentes/BoloCapa";
import { Ensaio } from "../componentes/Ensaio";
import { Historia } from "../componentes/Historia";
import { Mural3D } from "../componentes/Mural3D";
import { Musica } from "../componentes/Musica";
import { RotaViagem } from "../componentes/RotaViagem";
import { Onda } from "../componentes/Onda";
import { Letreiro } from "../componentes/Letreiro";
import { Agradecimento } from "../componentes/Agradecimento";
import { CartaoContribuicao } from "../componentes/CartaoContribuicao";
import { Duvidas } from "../componentes/Duvidas";
import { GrandeDia } from "../componentes/GrandeDia";
import { Quiz } from "../componentes/Quiz";
import { Aliancas } from "../componentes/Aliancas";
import { FotosFesta, useMuralFesta } from "../componentes/FotosFesta";
import { Presenca } from "../componentes/Presenca";
import { useProfundidade } from "../lib/profundidade";
import { pausarForaDaTela } from "../lib/pausa";

// O pagamento (Pix, cartão, PagBank) só baixa quando a pessoa abre o carrinho: fica fora do pacote inicial.
const Checkout = lazy(() => import("../componentes/Checkout").then((m) => ({ default: m.Checkout })));

// Recados confirmados aparecem sem recarregar: o mural consulta de tempos em tempos.
const INTERVALO_MURAL = modoDemo ? 12000 : 30000;
// No dia da festa as fotos chegam rápido: consulta mais vezes.
const INTERVALO_FOTOS = 15000;

// Brilhos dourados espalhados pela capa: posição, tamanho e atraso fixos para não mudar a cada render.
const brilhos = [
    { x: "8%", y: "22%", t: 10, d: 0 },
    { x: "46%", y: "14%", t: 7, d: 1.6 },
    { x: "62%", y: "70%", t: 12, d: 0.8 },
    { x: "92%", y: "18%", t: 8, d: 2.4 },
    { x: "30%", y: "84%", t: 9, d: 3.1 },
    { x: "78%", y: "88%", t: 6, d: 1.1 },
];

// Faces que aparecem no convite e na capa logo de cara.
const FACES_CONVITE = ["400 1em Fraunces", "italic 400 1em Fraunces", "500 1em Manrope"];

const faixas = [
    { rotulo: "Todos", min: 0, max: Infinity },
    { rotulo: "Até R$ 200", min: 0, max: 20000 },
    { rotulo: "R$ 200 a 500", min: 20000, max: 50000 },
    { rotulo: "Acima de R$ 500", min: 50000, max: Infinity },
];

export const Inicio = () => {
    const [config, setConfig] = useState<Config | null>(null);
    const [itens, setItens] = useState<Item[]>([]);
    const [mural, setMural] = useState<Recado[]>([]);
    const [novos, setNovos] = useState<Set<string>>(new Set());
    const [aviso, setAviso] = useState("");
    const [viagem, setViagem] = useState<ProgressoViagem | null>(null);
    const [contribuicoes, setContribuicoes] = useState<ProgressoContribuicao[]>([]);
    const [quiz, setQuiz] = useState<PerguntaQuiz[]>([]);
    const [presenca, setPresenca] = useState<EstadoPresenca | null>(null);
    const conhecidos = useRef<Set<string> | null>(null);
    const [erro, setErro] = useState("");
    const [faixa, setFaixa] = useState(0);
    const [checkout, setCheckout] = useState(false);
    // Monta o checkout (e baixa o código dele) na primeira vez que o carrinho abre, antes de "Presentear".
    const [montarCheckout, setMontarCheckout] = useState(false);
    // O convite só aparece com as fontes prontas: antes, o cartão nascia na fonte reserva e trocava para a Fraunces
    // logo depois (mais um "pisca"). Rede lenta não segura a página: no máximo 1,5 s de espera.
    const [fontes, setFontes] = useState(() => !document.fonts || FACES_CONVITE.every((f) => document.fonts.check(f)));
    const carrinho = useCarrinho();
    if ((carrinho.aberto || checkout) && !montarCheckout) setMontarCheckout(true);
    const festa = useMuralFesta(INTERVALO_FOTOS);
    const { sincronizar } = carrinho;
    useProfundidade(fontes ? config : null);

    useEffect(() => {
        if (fontes || !document.fonts) return;
        let vivo = true;
        const pronto = () => vivo && setFontes(true);
        const limite = window.setTimeout(pronto, 1500);
        // fonts.ready não basta: as faces do Google só são pedidas quando algo as usa, e ele resolvia antes disso.
        Promise.all(FACES_CONVITE.map((f) => document.fonts.load(f))).then(pronto, pronto);
        return () => {
            vivo = false;
            clearTimeout(limite);
        };
    }, [fontes]);

    useEffect(() => {
        // A seção de presença entra junto com o resto: chegar depois empurraria a página.
        Promise.all([buscarConfig(), buscarItens(), buscarMural(), buscarEstadoPresenca().catch(() => null)])
            .then(([c, i, m, p]) => {
                setPresenca(p);
                setConfig(c);
                setItens(i);
                setMural(m);
                conhecidos.current = new Set(m.map((r) => r.id));
                sincronizar(i);
                if (c.item_viagem_id) buscarProgressoViagem().then(setViagem, () => undefined);
                if (i.some((x) => x.modo === "contribuicao")) buscarProgressoContribuicoes().then(setContribuicoes, () => undefined);
                buscarQuiz().then(setQuiz, () => undefined);
            })
            .catch(() => setErro("Não conseguimos carregar a lista agora. Tente recarregar a página."));
    }, [sincronizar]);

    useEffect(() => {
        let avisoTimer = 0;
        const consultar = async () => {
            if (document.visibilityState !== "visible" || !conhecidos.current) return;
            const lista = await buscarMural().catch(() => null);
            if (!lista) return;
            const chegaram = lista.filter((r) => !conhecidos.current!.has(r.id));
            if (!chegaram.length) return;
            chegaram.forEach((r) => conhecidos.current!.add(r.id));
            setNovos(new Set(chegaram.map((r) => r.id)));
            setMural(lista);
            const quem = chegaram[0].autor ?? "alguém";
            setAviso(chegaram.length > 1 ? `${chegaram.length} recados novos no mural` : `Novo recado de ${quem} no mural`);
            clearTimeout(avisoTimer);
            avisoTimer = window.setTimeout(() => setAviso(""), 5200);
        };
        const timer = setInterval(consultar, INTERVALO_MURAL);
        return () => {
            clearInterval(timer);
            clearTimeout(avisoTimer);
        };
    }, []);

    // As seções só existem depois que os dados chegam.
    const temMural = mural.length > 0;
    // Antes do dia a seção não existe; depois da festa ela fica, com as fotos.
    const temFotos = !!festa.mural && (festa.mural.aberta || festa.mural.fotos.length > 0);
    const festaAberta = !!festa.mural?.aberta;
    useEffect(() => (config && fontes ? pausarForaDaTela() : undefined), [config, fontes, temMural, temFotos]);

    const visiveis = useMemo(() => {
        const { min, max } = faixas[faixa];
        // Disponíveis primeiro; os já presenteados vão para o fim.
        return itens
            .filter((i) => i.modo === "fixo" && i.valor_centavos >= min && i.valor_centavos < max)
            .sort((a, b) => Number(b.estoque > 0) - Number(a.estoque > 0));
    }, [itens, faixa]);

    // Contribuições não têm preço fixo: ficam fora do filtro de valor, numa fileira própria.
    const abertos = useMemo(() => itens.filter((i) => i.modo === "contribuicao"), [itens]);

    if (erro) return <p className="carregando">{erro}</p>;
    // O mesmo selo do index.html: a troca do HTML para o React não pisca.
    if (!config || !fontes)
        return (
            <div className="carregando" aria-busy="true">
                <span className="carregando-selo" />
            </div>
        );

    const primeiroNome = (n: string) => n.split(" ")[0];
    const itemViagem = itens.find((i) => i.id === config.item_viagem_id);
    const temDia = config.eventos.length > 0 || !!config.traje || config.traje_cores.length > 0;
    const temQuiz = quiz.length > 0;
    const temDuvidas = config.faq.length > 0;
    const temPresenca = !!presenca?.ativa;
    // Fundo de quem vem antes do agradecimento: a última onda parte dele.
    const fundoFinal = temDuvidas ? "var(--papel)" : temQuiz ? "var(--salvia-banda)" : "var(--papel-fundo)";

    return (
        <>
            <Abertura noivo={config.noivo} noiva={config.noiva} />
            <div className="progresso-rolagem" aria-hidden />

            <nav className="ilha" aria-label="Principal">
                <a href="#topo" className="ilha-monograma" aria-label="Início">
                    {primeiroNome(config.noivo)[0]}
                    <i>&amp;</i>
                    {primeiroNome(config.noiva)[0]}
                </a>
                {config.historia.length > 0 && (
                    <a href="#historia" className="ilha-link ilha-link-extra">
                        História
                    </a>
                )}
                {config.ensaio?.length > 0 && (
                    <a href="#ensaio" className="ilha-link ilha-link-extra">
                        Ensaio
                    </a>
                )}
                {temDia && (
                    <a href="#dia" className="ilha-link ilha-link-extra">
                        O dia
                    </a>
                )}
                {temPresenca && (
                    <a href="#presenca" className="ilha-link ilha-link-extra">
                        Presença
                    </a>
                )}
                <a href="#presentes" className="ilha-link">
                    Presentes
                </a>
                {temFotos && (
                    <a href="#fotos" className={`ilha-link ${festaAberta ? "" : "ilha-link-extra"}`}>
                        Fotos
                    </a>
                )}
                {/* Na festa, "Fotos" ganha o lugar no celular. */}
                <a href="#mural" className={`ilha-link ${festaAberta ? "ilha-link-extra" : ""}`}>
                    Mural
                </a>
                <button className="ilha-tema" onClick={alternarTema} aria-label="Alternar tema claro e escuro">
                    <Lua tamanho={17} className="lua" />
                    <Sol tamanho={17} className="sol" />
                </button>
                <button className="ilha-carrinho" onClick={carrinho.abrir} aria-label={`Carrinho, ${carrinho.quantidadeTotal} itens`}>
                    <Sacola tamanho={17} />
                    {carrinho.quantidadeTotal > 0 && <span className="ilha-contador">{carrinho.quantidadeTotal}</span>}
                </button>
            </nav>

            {modoDemo && <div className="faixa-demo">Modo demonstração: presentes e recados de exemplo</div>}

            <header id="topo" className="capa">
                <div className="capa-aurora" data-profundidade="0.45" aria-hidden>
                    <span />
                    <span />
                    <span />
                </div>
                <div className="capa-brilhos" data-profundidade="-0.5" aria-hidden>
                    {brilhos.map((b, i) => (
                        <span key={i} style={{ left: b.x, top: b.y, width: b.t, height: b.t, animationDelay: `${b.d}s` }} />
                    ))}
                </div>
                <div className="capa-texto">
                    <Revelar>
                        <span className="sobrancelha">Lista de presentes</span>
                    </Revelar>
                    <Revelar atraso={120}>
                        <h1 className="capa-nomes">
                            <span>{config.noivo}</span>
                            <span className="capa-e">&amp;</span>
                            <span>{config.noiva}</span>
                        </h1>
                    </Revelar>
                    <Revelar atraso={240}>
                        <p className="capa-frase">{config.frase_capa}</p>
                    </Revelar>
                    <Revelar atraso={360} className="capa-acoes">
                        <a href="#presentes" className="botao-principal">
                            <span>Escolher um presente</span>
                            <span className="botao-principal-icone">
                                <Seta tamanho={16} />
                            </span>
                        </a>
                        {temPresenca && presenca.aberta && (
                            <a href="#presenca" className="botao-secundario">
                                Confirmar presença
                            </a>
                        )}
                    </Revelar>
                </div>

                <div className="capa-lado">
                    <Revelar atraso={200}>
                        <BoloCapa />
                    </Revelar>
                    {config.data_casamento && (
                        <Revelar atraso={300} className="capa-data">
                            <div className="moldura">
                                <div className="moldura-nucleo capa-data-nucleo">
                                    <Ramo className="ramo" />
                                    <span className="capa-data-dia">{dataLonga(config.data_casamento)}</span>
                                    <span className="capa-data-falta">Faltam</span>
                                    <Contagem data={config.data_casamento} />
                                </div>
                            </div>
                        </Revelar>
                    )}
                </div>
            </header>

            <Letreiro
                frases={[
                    `${primeiroNome(config.noivo)} & ${primeiroNome(config.noiva)}`,
                    config.data_casamento ? dataLonga(config.data_casamento) : "Vamos casar",
                    "Com carinho",
                    config.destino_viagem ? `Rumo a ${config.destino_viagem}` : "Uma casa nova",
                ]}
            />

            <main>
                <Aliancas />

                {config.historia.length > 0 && (
                    <Historia momentos={config.historia} ano={config.data_casamento ? String(new Date(config.data_casamento).getFullYear()) : undefined} />
                )}

                {config.ensaio?.length > 0 ? (
                    <>
                        <Onda de="var(--papel)" para="var(--noite)" />
                        <div className="banda banda-escura banda-noite">
                            <Ensaio fotos={config.ensaio} noivo={config.noivo} noiva={config.noiva} data={config.data_casamento} />
                        </div>
                        <Onda de="var(--noite)" para={temDia || temPresenca ? "var(--papel)" : "var(--salvia-banda)"} virada />
                    </>
                ) : (
                    !temDia && !temPresenca && <Onda de="var(--papel)" para="var(--salvia-banda)" />
                )}

                {(temDia || temPresenca) && (
                    <>
                        <div className="banda banda-papel">
                            {temDia && <GrandeDia config={config} />}
                            {temPresenca && (
                                <Presenca aberta={presenca.aberta} prazo={config.presenca_ate} mesas={presenca.mesas} whatsapp={config.whatsapp} />
                            )}
                        </div>
                        <Onda de="var(--papel)" para="var(--salvia-banda)" />
                    </>
                )}

                <div className="banda banda-salvia">
                    <section id="presentes" className="secao">
                        <Revelar className="secao-cabeca">
                            <span className="sobrancelha">Com carinho</span>
                            <h2 className="secao-titulo">
                                Escolha um <em>presente</em>
                            </h2>
                            <p className="secao-texto">
                                {config.pagbank_chave_publica ? "Pague por Pix ou cartão, direto para os noivos." : "Cada presente vira um Pix direto para os noivos."} Dá para escolher mais de um e montar um carrinho.
                            </p>
                        </Revelar>

                        <div className="filtros" role="group" aria-label="Filtrar por valor">
                            {faixas.map((f, i) => (
                                <button key={f.rotulo} className={`filtro ${faixa === i ? "ativo" : ""}`} onClick={() => setFaixa(i)}>
                                    {f.rotulo}
                                </button>
                            ))}
                        </div>

                        <div className="grade">
                            {visiveis.map((item, i) => (
                                <Revelar key={item.id} atraso={(i % 3) * 90}>
                                    <CartaoPresente item={item} />
                                </Revelar>
                            ))}
                        </div>
                        {visiveis.length === 0 && <p className="vazio">Nenhum presente nessa faixa de valor.</p>}

                        {abertos.length > 0 && (
                            <div className="contribuicoes">
                                <Revelar className="contribuicoes-cabeca">
                                    <h3>
                                        Do <em>seu jeito</em>
                                    </h3>
                                    <p>Escolha quanto quer dar. Nos presentes em grupo, cada contribuição empurra a barra.</p>
                                </Revelar>
                                <div className="grade grade-contribuicoes">
                                    {abertos.map((item, i) => (
                                        <Revelar key={item.id} atraso={(i % 3) * 90}>
                                            <CartaoContribuicao item={item} progresso={contribuicoes.find((p) => p.item_id === item.id)} />
                                        </Revelar>
                                    ))}
                                </div>
                            </div>
                        )}
                    </section>
                </div>

                {itemViagem && viagem ? (
                    <>
                        <Onda de="var(--salvia-banda)" para="var(--salvia-funda)" />
                        <div className="banda banda-escura banda-funda">
                            <RotaViagem item={itemViagem} destino={config.destino_viagem} progresso={viagem} />
                        </div>
                        <Onda de="var(--salvia-funda)" para="var(--papel-fundo)" virada />
                    </>
                ) : (
                    <Onda de="var(--salvia-banda)" para="var(--papel-fundo)" />
                )}

                {temFotos && festa.mural && (
                    <section id="fotos" className="secao secao-fotos">
                        <FotosFesta mural={festa.mural} novas={festa.novas} acrescentar={festa.acrescentar} />
                    </section>
                )}

                <section id="mural" className="secao secao-mural">
                    <div data-profundidade="0.2">
                    <Revelar className="secao-cabeca">
                        <span className="sobrancelha">Mural de recados</span>
                        <h2 className="secao-titulo">
                            Palavras de <em>carinho</em>
                        </h2>
                        <p className="secao-texto">Quem presenteia pode deixar um recado. Ele aparece aqui quando os noivos confirmam o pagamento.</p>
                    </Revelar>
                    </div>

                    {mural.length === 0 ? <p className="vazio">O primeiro recado pode ser o seu.</p> : <Mural3D recados={mural} novos={novos} />}
                </section>

                {temQuiz && (
                    <>
                        <Onda de="var(--papel-fundo)" para="var(--salvia-banda)" virada />
                        <div className="banda banda-salvia">
                            <Quiz perguntas={quiz} />
                        </div>
                    </>
                )}

                {temDuvidas && (
                    <>
                        <Onda de={temQuiz ? "var(--salvia-banda)" : "var(--papel-fundo)"} para="var(--papel)" />
                        <div className="banda banda-papel">
                            <Duvidas perguntas={config.faq} whatsapp={config.whatsapp} />
                        </div>
                    </>
                )}

                <Onda de={fundoFinal} para="var(--noite)" />
                <div className="banda banda-escura banda-noite">
                    <Agradecimento noivo={config.noivo} noiva={config.noiva} />
                </div>
            </main>

            <footer className="rodape">
                <Ramo className="ramo" />
                <p className="rodape-nomes">
                    {primeiroNome(config.noivo)} <i>&amp;</i> {primeiroNome(config.noiva)}
                </p>
                <Link to="/painel" className="rodape-painel">
                    Área dos noivos
                </Link>
            </footer>

            <Carrinho
                aoFinalizar={() => {
                    carrinho.fechar();
                    setCheckout(true);
                }}
            />
            {montarCheckout && (
                <Suspense fallback={null}>
                    <Checkout config={config} aberto={checkout} fechar={() => setCheckout(false)} />
                </Suspense>
            )}
            <Musica url={config.musica_url} demo={modoDemo} />
            <div className={`aviso-mural ${aviso ? "visivel" : ""}`} role="status" aria-live="polite">
                {aviso && (
                    <a href="#mural" onClick={() => setAviso("")}>
                        {aviso}
                    </a>
                )}
            </div>
        </>
    );
};
