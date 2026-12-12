import { useEffect, useState } from "react";

const partes = (alvo: number) => {
    const resto = Math.max(0, alvo - Date.now());
    return [
        ["dias", Math.floor(resto / 86_400_000)],
        ["horas", Math.floor(resto / 3_600_000) % 24],
        ["min", Math.floor(resto / 60_000) % 60],
        ["seg", Math.floor(resto / 1000) % 60],
    ] as const;
};

export const Contagem = ({ data }: { data: string }) => {
    const alvo = new Date(data).getTime();
    const [agora, setAgora] = useState(() => partes(alvo));

    useEffect(() => {
        const t = setInterval(() => setAgora(partes(alvo)), 1000);
        return () => clearInterval(t);
    }, [alvo]);

    if (alvo <= Date.now()) return <p className="contagem-fim">Dissemos sim!</p>;

    return (
        <div className="contagem" role="timer" aria-label="Contagem regressiva para o casamento">
            {agora.map(([rotulo, valor]) => (
                <div key={rotulo} className="contagem-bloco">
                    <span className="contagem-numero">{String(valor).padStart(2, "0")}</span>
                    <span className="contagem-rotulo">{rotulo}</span>
                </div>
            ))}
        </div>
    );
};
