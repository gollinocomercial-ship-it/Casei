import type { FotoEnsaio } from "../lib/api";
import PastaFosca from "./PastaFosca.jsx";
import { Revelar } from "./Revelar";

// Ensaio do casal guardado numa pasta de plástico fosco: abrir espalha as fotos pela mesa.
export const Ensaio = ({ fotos, noivo, noiva, data }: { fotos: FotoEnsaio[]; noivo: string; noiva: string; data: string | null }) => (
    <section id="ensaio" className="secao secao-ensaio">
        <div data-profundidade="0.3">
        <Revelar className="secao-cabeca">
            <span className="sobrancelha">Ensaio</span>
            <h2 className="secao-titulo">
                Um pouco de <em>nós dois</em>
            </h2>
            <p className="secao-texto">Abra a pasta para ver as fotos.</p>
        </Revelar>
        </div>
        <Revelar atraso={120} className="ensaio-mesa">
            <PastaFosca
                titulo="Ensaio"
                subtitulo={`${noivo.split(" ")[0]} & ${noiva.split(" ")[0]}`}
                linha={data ? new Date(data).getFullYear().toString() : undefined}
                rodape="Com amor"
                marca="Aceito"
                folhas={fotos.map((f, i) => ({ titulo: f.titulo, codigo: String(i + 1).padStart(2, "0"), imagem: f.imagem_url }))}
                rotuloAbrir="Abrir a pasta"
                rotuloFechar="Guardar as fotos"
                tint="#a3b18f"
                papel="#fffdf8"
                fundo="#1b1815"
                altura="clamp(480px, 74vh, 680px)"
            />
        </Revelar>
    </section>
);
