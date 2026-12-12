import { useState } from "react";
import { GiftReveal } from "./ui/fancy-gift-reveal";
import { ChuvaArroz } from "./ChuvaArroz";
import { Revelar } from "./Revelar";

// Fecho da página: uma caixa de presente que, aberta, entrega o agradecimento dos noivos com chuva de arroz.
export const Agradecimento = ({ noivo, noiva }: { noivo: string; noiva: string }) => {
    const [chuva, setChuva] = useState(0);

    return (
        <section id="obrigado" className="secao secao-obrigado">
            <div data-profundidade="0.25">
            <Revelar className="secao-cabeca">
                <span className="sobrancelha">Uma surpresa</span>
                <h2 className="secao-titulo">
                    Tem um presente <em>para você</em>
                </h2>
                <p className="secao-texto">A gente também preparou um. Toque na caixa.</p>
            </Revelar>
            </div>

            <Revelar atraso={150} className="obrigado-palco">
                <GiftReveal
                    label="Abrir o presente dos noivos"
                    color="#56664c"
                    ribbonColor="#e9dcc3"
                    glowColor="#ffd9a0"
                    size={168}
                    onOpen={() => setChuva(Date.now())}
                >
                    <div className="obrigado-cartao">
                        <span className="obrigado-cartao-sobre">Obrigado</span>
                        <p>Por fazer parte do nosso começo. Cada presente e cada recado vão morar com a gente na casa nova.</p>
                        <span className="obrigado-cartao-assinatura">
                            {noivo.split(" ")[0]} &amp; {noiva.split(" ")[0]}
                        </span>
                    </div>
                </GiftReveal>
            </Revelar>
            <ChuvaArroz disparo={chuva} />
        </section>
    );
};
