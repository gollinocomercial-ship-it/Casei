import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { buscarConfig, buscarEstadoPresenca, type Config } from "../lib/api";
import { dataLonga } from "../lib/formato";
import { FotosFesta, useMuralFesta } from "../componentes/FotosFesta";
import { Ramo } from "../componentes/Icones";
import { OndeSento } from "../componentes/Presenca";

// Para onde o QR code das mesas aponta: abre direto na câmera e no mural, sem a abertura nem as cenas 3D.
export const Fotos = () => {
    const [config, setConfig] = useState<Config | null>(null);
    const festa = useMuralFesta(10000);
    // Quem chega pelo QR da mesa também pode procurar onde senta.
    const [mesas, setMesas] = useState(false);

    useEffect(() => {
        buscarConfig().then(setConfig, () => undefined);
        buscarEstadoPresenca().then((p) => setMesas(p.ativa && p.mesas), () => undefined);
    }, []);

    const primeiro = (n: string) => n.split(" ")[0];
    const { mural } = festa;

    return (
        <div className="pagina-fotos">
            <header className="pagina-fotos-topo">
                <Link to="/" className="pagina-fotos-nomes">
                    {config ? (
                        <>
                            {primeiro(config.noivo)} <i>&amp;</i> {primeiro(config.noiva)}
                        </>
                    ) : (
                        <>&nbsp;</>
                    )}
                </Link>
                <Link to="/" className="link-sutil pequeno">
                    Ver o site
                </Link>
            </header>

            {mesas && (
                <div className="pagina-fotos-mesa">
                    <OndeSento />
                </div>
            )}

            <main className="secao secao-fotos">
                {!mural ? (
                    <div className="carregando" aria-busy="true" />
                ) : mural.aberta || mural.fotos.length > 0 ? (
                    <FotosFesta mural={mural} novas={festa.novas} acrescentar={festa.acrescentar} pagina />
                ) : (
                    <div className="secao-cabeca">
                        <Ramo className="ramo" />
                        <span className="sobrancelha">Mural da festa</span>
                        <h1 className="secao-titulo">
                            Ainda não é <em>a hora</em>
                        </h1>
                        <p className="secao-texto">
                            A câmera abre no dia da festa{config?.data_casamento ? `, ${dataLonga(config.data_casamento)}` : ""}. Volte por este
                            mesmo link e mande as suas fotos.
                        </p>
                    </div>
                )}
            </main>
        </div>
    );
};
