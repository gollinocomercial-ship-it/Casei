import type { Pergunta } from "../lib/api";
import { Mais } from "./Icones";
import { Revelar } from "./Revelar";

// Perguntas frequentes em sanfona nativa (details): funciona no teclado e sem JavaScript.
export const Duvidas = ({ perguntas, whatsapp }: { perguntas: Pergunta[]; whatsapp: string }) => (
    <section id="duvidas" className="secao secao-duvidas">
        <Revelar className="secao-cabeca">
            <span className="sobrancelha">Perguntas frequentes</span>
            <h2 className="secao-titulo">
                Ficou alguma <em>dúvida?</em>
            </h2>
        </Revelar>

        <div className="duvidas">
            {perguntas.map((p, i) => (
                <Revelar key={i} atraso={Math.min(i, 5) * 70}>
                    <details className="duvida">
                        <summary>
                            <span>{p.pergunta}</span>
                            <span className="duvida-icone" aria-hidden>
                                <Mais tamanho={16} />
                            </span>
                        </summary>
                        <p>{p.resposta}</p>
                    </details>
                </Revelar>
            ))}
        </div>

        {whatsapp && (
            <p className="duvidas-contato">
                Não achou a resposta?{" "}
                <a className="link-sutil" href={`https://wa.me/${whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noreferrer">
                    Fale com a gente no WhatsApp
                </a>
            </p>
        )}
    </section>
);
