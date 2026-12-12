import { useEffect, useMemo, useState, type FormEvent } from "react";
import { buscarRankingQuiz, responderQuiz, type PerguntaQuiz, type PosicaoQuiz } from "../lib/api";
import { Seta } from "./Icones";
import { Revelar } from "./Revelar";

const CHAVE = "casei:quiz";

type Etapa = "inicio" | "perguntas" | "resultado";

// Embaralha a ordem em que as opções aparecem; a resposta enviada continua sendo o índice original.
const embaralhar = (n: number) => {
    const ordem = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [ordem[i], ordem[j]] = [ordem[j], ordem[i]];
    }
    return ordem;
};

const frase = (acertos: number, total: number) => {
    const r = acertos / total;
    if (r === 1) return "Gabaritou! Você sabe mais do que os próprios noivos.";
    if (r >= 0.7) return "Quase tudo! Dá para ser padrinho honorário.";
    if (r >= 0.4) return "Nada mal. Na festa você descobre o resto.";
    return "Tudo bem, a festa é a chance de conhecer o casal melhor.";
};

export const Quiz = ({ perguntas: inicial }: { perguntas: PerguntaQuiz[] }) => {
    const [perguntas] = useState(inicial);
    const ordens = useMemo(() => perguntas.map((p) => embaralhar(p.opcoes.length)), [perguntas]);
    const [nome, setNome] = useState("");
    const [atual, setAtual] = useState(0);
    const [respostas, setRespostas] = useState<Record<number, number>>({});
    const [resultado, setResultado] = useState<{ acertos: number; total: number } | null>(() => {
        try {
            return JSON.parse(localStorage.getItem(CHAVE) || "null");
        } catch {
            return null;
        }
    });
    // Quem já respondeu neste aparelho vê direto o resultado.
    const [etapa, setEtapa] = useState<Etapa>(resultado ? "resultado" : "inicio");
    const [ranking, setRanking] = useState<PosicaoQuiz[]>([]);
    const [enviando, setEnviando] = useState(false);
    const [erro, setErro] = useState("");

    useEffect(() => {
        buscarRankingQuiz().then(setRanking, () => undefined);
    }, []);

    const comecar = (e: FormEvent) => {
        e.preventDefault();
        if (nome.trim().length < 2) return setErro("Diga seu nome para entrar no ranking.");
        setErro("");
        // Voltou aqui por nome repetido: as respostas já estão completas, só reenvia.
        if (Object.keys(respostas).length === perguntas.length) return enviar(respostas);
        setEtapa("perguntas");
    };

    const responder = (opcao: number) => {
        const novas = { ...respostas, [perguntas[atual].id]: opcao };
        setRespostas(novas);
        if (atual < perguntas.length - 1) return setAtual(atual + 1);
        enviar(novas);
    };

    const enviar = async (novas: Record<number, number>) => {
        setEnviando(true);
        setErro("");
        try {
            const r = await responderQuiz(nome.trim(), novas);
            localStorage.setItem(CHAVE, JSON.stringify(r));
            setResultado(r);
            setEtapa("resultado");
            buscarRankingQuiz().then(setRanking, () => undefined);
        } catch (err) {
            setErro(err instanceof Error ? err.message : "Não deu para enviar. Tente de novo.");
            // Nome repetido: volta ao início mantendo as respostas para não refazer tudo.
            setEtapa("inicio");
        } finally {
            setEnviando(false);
        }
    };

    const p = perguntas[atual];

    return (
        <section id="quiz" className="secao secao-quiz">
            <Revelar className="secao-cabeca">
                <span className="sobrancelha">Quiz</span>
                <h2 className="secao-titulo">
                    Quanto você <em>conhece</em> a gente?
                </h2>
                <p className="secao-texto">
                    {perguntas.length} perguntas rápidas. Quem acertar mais (e responder primeiro) fica no topo do ranking.
                </p>
            </Revelar>

            <div className="quiz-palco">
                <div className="moldura quiz-moldura">
                    <div className="moldura-nucleo quiz-nucleo">
                        {etapa === "inicio" && (
                            <form className="quiz-inicio" onSubmit={comecar}>
                                <label className="campo">
                                    <span>Seu nome, como aparece no ranking</span>
                                    <input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={40} autoComplete="name" placeholder="Ex.: Tia Lúcia" />
                                </label>
                                {erro && (
                                    <p className="aviso-erro" role="alert">
                                        {erro}
                                    </p>
                                )}
                                <button className="botao-principal largo" disabled={enviando}>
                                    <span>{enviando ? "Enviando…" : Object.keys(respostas).length === perguntas.length ? "Enviar respostas" : "Começar"}</span>
                                    <span className="botao-principal-icone">
                                        <Seta tamanho={16} />
                                    </span>
                                </button>
                            </form>
                        )}

                        {etapa === "perguntas" && p && (
                            <div className="quiz-pergunta" key={p.id}>
                                <div className="quiz-passos" aria-hidden>
                                    {perguntas.map((_, i) => (
                                        <span key={i} className={i < atual ? "feito" : i === atual ? "atual" : ""} />
                                    ))}
                                </div>
                                <span className="quiz-contador">
                                    Pergunta {atual + 1} de {perguntas.length}
                                </span>
                                <h3 className="quiz-titulo">{p.pergunta}</h3>
                                <div className="quiz-opcoes">
                                    {ordens[atual].map((indice) => (
                                        <button
                                            key={indice}
                                            className={`quiz-opcao ${respostas[p.id] === indice ? "marcada" : ""}`}
                                            disabled={enviando}
                                            onClick={() => responder(indice)}
                                        >
                                            {p.opcoes[indice]}
                                        </button>
                                    ))}
                                </div>
                                {atual > 0 && (
                                    <button className="link-sutil pequeno" onClick={() => setAtual(atual - 1)} disabled={enviando}>
                                        Voltar
                                    </button>
                                )}
                                {enviando && <p className="quiz-enviando">Conferindo suas respostas…</p>}
                            </div>
                        )}

                        {etapa === "resultado" && resultado && (
                            <div className="quiz-resultado" role="status">
                                <span className="quiz-placar">
                                    {resultado.acertos}
                                    <small>/{resultado.total}</small>
                                </span>
                                <p>{frase(resultado.acertos, resultado.total)}</p>
                            </div>
                        )}
                    </div>
                </div>

                {ranking.length > 0 && (
                    <div className="quiz-ranking">
                        <span className="sobrancelha">Ranking</span>
                        <ol>
                            {ranking.map((r, i) => (
                                <li key={r.nome + i}>
                                    <span className="quiz-posicao">{i + 1}</span>
                                    <span className="quiz-nome">{r.nome}</span>
                                    <span className="quiz-pontos">
                                        {r.acertos}/{r.total}
                                    </span>
                                </li>
                            ))}
                        </ol>
                    </div>
                )}
            </div>
        </section>
    );
};
