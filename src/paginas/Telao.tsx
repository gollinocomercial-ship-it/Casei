import { useCallback, useEffect, useRef, useState } from "react";
import { buscarConfig, buscarMural, buscarMuralFesta, urlFotoFesta, type Config, type FotoFesta, type Recado } from "../lib/api";
import "./Telao.css";

// Para o projetor ou a TV da festa: as fotos que os convidados mandam passam em rodízio, a mais nova
// sempre entra na frente da fila, e os recados do mural se alternam no rodapé. O QR leva para /fotos.
const TEMPO_FOTO = 7000;
const TEMPO_RECADO = 12000;
const CONSULTA = 10000;

export const Telao = () => {
    const [config, setConfig] = useState<Config | null>(null);
    const [fotos, setFotos] = useState<FotoFesta[]>([]);
    const [recados, setRecados] = useState<Recado[]>([]);
    const [atual, setAtual] = useState<FotoFesta | null>(null);
    const [recado, setRecado] = useState(0);
    const [qr, setQr] = useState("");
    const [cheia, setCheia] = useState(false);
    // Fila do que ainda não passou nesta volta; fotos novas entram na frente.
    const fila = useRef<FotoFesta[]>([]);
    const vistas = useRef(new Set<string>());
    const todas = useRef<FotoFesta[]>([]);
    const mostrando = useRef(false);

    // Pega a próxima da fila; acabou a volta, recomeça pela mais nova. Pré-carrega antes de mostrar,
    // para a troca não piscar em branco.
    const proxima = useCallback(() => {
        if (!fila.current.length) fila.current = [...todas.current];
        const f = fila.current.shift();
        if (!f) return;
        mostrando.current = true;
        const img = new Image();
        img.onload = img.onerror = () => setAtual(f);
        img.src = urlFotoFesta(f.caminho);
    }, []);

    useEffect(() => {
        buscarConfig().then(setConfig, () => undefined);
        import("qrcode").then(({ default: QRCode }) =>
            QRCode.toDataURL(`${window.location.origin}/fotos`, { margin: 1, width: 400, color: { dark: "#2b2420", light: "#fffdf8" } }).then(setQr),
        );
    }, []);

    useEffect(() => {
        let vivo = true;
        const consultar = async () => {
            const [m, r] = await Promise.all([buscarMuralFesta().catch(() => null), buscarMural().catch(() => null)]);
            if (!vivo) return;
            if (m) {
                const novas = m.fotos.filter((f) => !vistas.current.has(f.id));
                novas.forEach((f) => vistas.current.add(f.id));
                // Na primeira carga as novas são todas; depois, só as que acabaram de chegar furam a fila.
                fila.current = [...novas, ...fila.current.filter((f) => m.fotos.some((x) => x.id === f.id))];
                todas.current = m.fotos;
                setFotos(m.fotos);
                if (!mostrando.current) proxima();
            }
            if (r) setRecados(r);
        };
        consultar();
        const t = setInterval(consultar, CONSULTA);
        return () => {
            vivo = false;
            clearInterval(t);
        };
    }, [proxima]);

    useEffect(() => {
        const t = setInterval(proxima, TEMPO_FOTO);
        return () => clearInterval(t);
    }, [proxima]);

    useEffect(() => {
        if (recados.length < 2) return;
        const t = setInterval(() => setRecado((i) => (i + 1) % recados.length), TEMPO_RECADO);
        return () => clearInterval(t);
    }, [recados.length]);

    useEffect(() => {
        const mudou = () => setCheia(!!document.fullscreenElement);
        document.addEventListener("fullscreenchange", mudou);
        return () => document.removeEventListener("fullscreenchange", mudou);
    }, []);

    const primeiro = (n: string) => n.split(" ")[0];
    const r = recados[recado % Math.max(recados.length, 1)];

    return (
        <div className="telao">
            <div className="telao-palco" aria-live="polite">
                {atual ? (
                    <figure key={atual.id} className="telao-foto">
                        <img src={urlFotoFesta(atual.caminho)} alt={atual.autor ? `Foto de ${atual.autor}` : "Foto da festa"} />
                        <img className="telao-foto-fundo" src={urlFotoFesta(atual.caminho, true)} alt="" aria-hidden />
                        {atual.autor && <figcaption>por {atual.autor}</figcaption>}
                    </figure>
                ) : (
                    <div className="telao-vazio">
                        <p>As fotos da festa aparecem aqui.</p>
                        <p>Aponte a câmera para o QR code e mande a sua!</p>
                    </div>
                )}
            </div>

            <header className="telao-nomes">
                {config && (
                    <>
                        {primeiro(config.noivo)} <i>&amp;</i> {primeiro(config.noiva)}
                    </>
                )}
            </header>

            {r && (
                <blockquote key={r.id} className="telao-recado">
                    <p>“{r.recado}”</p>
                    <cite>{r.autor ?? "Anônimo"}</cite>
                </blockquote>
            )}

            {qr && (
                <aside className="telao-qr">
                    <img src={qr} alt="QR code para mandar fotos" />
                    <span>
                        Mande sua foto
                        <small>{fotos.length} no mural</small>
                    </span>
                </aside>
            )}

            {!cheia && (
                <button className="telao-cheia" onClick={() => document.documentElement.requestFullscreen?.()}>
                    Tela cheia
                </button>
            )}
        </div>
    );
};
