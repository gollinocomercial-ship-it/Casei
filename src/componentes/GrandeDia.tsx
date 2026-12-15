import type { Config, Evento } from "../lib/api";
import { Ceu } from "./Ceu";
import { dataLonga } from "../lib/formato";
import { Calendario, Pino } from "./Icones";
import { Revelar } from "./Revelar";

const mapa = (endereco: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(endereco)}`;
const waze = (endereco: string) => `https://waze.com/ul?q=${encodeURIComponent(endereco)}&navigate=yes`;

// Data no formato do .ics, sempre em UTC.
const ics = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const escapar = (t: string) => t.replace(/\\/g, "\\\\").replace(/([,;])/g, "\\$1").replace(/\n/g, "\\n");

// Dados do evento, os mesmos para o .ics e para o link do Google Agenda.
const evento = (config: Config) => {
    const inicio = new Date(config.data_casamento!);
    return {
        inicio,
        fim: new Date(inicio.getTime() + 6 * 3600 * 1000),
        local: config.eventos.find((e) => e.endereco)?.endereco ?? "",
        programa: config.eventos.map((e) => `${e.horario} ${e.titulo}${e.local ? ` (${e.local})` : ""}`).join("\n"),
        titulo: `Casamento ${config.noivo.split(" ")[0]} & ${config.noiva.split(" ")[0]}`,
    };
};

// No Android o .ics nem sempre abre a agenda; o link do Google abre direto no app.
const linkGoogle = (config: Config) => {
    const { inicio, fim, local, programa, titulo } = evento(config);
    const q = new URLSearchParams({ action: "TEMPLATE", text: titulo, dates: `${ics(inicio)}/${ics(fim)}`, details: programa, location: local });
    return `https://calendar.google.com/calendar/render?${q}`;
};

// Gera o convite de agenda no próprio navegador: funciona no Apple, Outlook e Google Agenda.
const baixarAgenda = (config: Config) => {
    const { inicio, fim, local, programa, titulo } = evento(config);
    const texto = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Casei//Lista de presentes//PT",
        "BEGIN:VEVENT",
        `UID:casamento-${ics(inicio)}@casei`,
        `DTSTAMP:${ics(new Date())}`,
        `DTSTART:${ics(inicio)}`,
        `DTEND:${ics(fim)}`,
        `SUMMARY:${escapar(titulo)}`,
        local && `LOCATION:${escapar(local)}`,
        programa && `DESCRIPTION:${escapar(programa)}`,
        "END:VEVENT",
        "END:VCALENDAR",
    ]
        .filter(Boolean)
        .join("\r\n");
    const url = URL.createObjectURL(new Blob([texto], { type: "text/calendar;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "casamento.ics";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const CartaoEvento = ({ evento, indice }: { evento: Evento; indice: number }) => (
    <Revelar atraso={indice * 110} className="dia-evento">
        <div className="moldura">
            <div className="moldura-nucleo dia-evento-nucleo">
                <span className="dia-hora">{evento.horario}</span>
                <h3 className="dia-titulo">{evento.titulo}</h3>
                {evento.local && <p className="dia-local">{evento.local}</p>}
                {evento.endereco && (
                    <>
                        <p className="dia-endereco">
                            <Pino tamanho={15} />
                            <span>{evento.endereco}</span>
                        </p>
                        <div className="dia-rotas">
                            <a className="botao-secundario pequeno" href={mapa(evento.endereco)} target="_blank" rel="noreferrer">
                                Google Maps
                            </a>
                            <a className="botao-secundario pequeno" href={waze(evento.endereco)} target="_blank" rel="noreferrer">
                                Waze
                            </a>
                        </div>
                    </>
                )}
            </div>
        </div>
    </Revelar>
);

// Programação, endereços com rota, traje com paleta e botão de agenda. Some quando nada foi preenchido.
export const GrandeDia = ({ config }: { config: Config }) => {
    const { eventos, traje, traje_cores, data_casamento } = config;

    return (
        <section id="dia" className="secao secao-dia">
            <Revelar className="secao-cabeca">
                <span className="sobrancelha">O grande dia</span>
                <h2 className="secao-titulo">
                    Onde e <em>quando</em>
                </h2>
                {data_casamento && <p className="secao-texto">{dataLonga(data_casamento)}. Esperamos vocês para celebrar com a gente.</p>}
            </Revelar>

            {eventos.length > 0 && <Ceu eventos={eventos} />}

            {eventos.length > 0 && (
                <div className={`dia-eventos ${eventos.length === 1 ? "unico" : ""}`}>
                    {eventos.map((e, i) => (
                        <CartaoEvento key={i} evento={e} indice={i} />
                    ))}
                </div>
            )}

            {(traje || traje_cores.length > 0) && (
                <Revelar className="dia-traje">
                    <span className="sobrancelha">Traje</span>
                    {traje && <p className="dia-traje-texto">{traje}</p>}
                    {traje_cores.length > 0 && (
                        <ul className="dia-paleta" aria-label="Cores sugeridas">
                            {traje_cores.map((cor) => (
                                <li key={cor} style={{ background: cor }} title={cor} />
                            ))}
                        </ul>
                    )}
                </Revelar>
            )}

            {data_casamento && (
                <Revelar className="dia-agenda">
                    <button className="botao-principal" onClick={() => baixarAgenda(config)}>
                        <span>Salvar na agenda</span>
                        <span className="botao-principal-icone">
                            <Calendario tamanho={16} />
                        </span>
                    </button>
                    <a className="botao-secundario" href={linkGoogle(config)} target="_blank" rel="noreferrer">
                        Google Agenda
                    </a>
                </Revelar>
            )}
        </section>
    );
};
