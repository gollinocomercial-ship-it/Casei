import { useLayoutEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { reais } from "../lib/formato";
import { Cadeado } from "./Icones";
import "./PagamentoCartao.css";

// Formulário do cartão com o cartão desenhado ao lado: os dígitos deslizam para o lugar ao digitar,
// um contorno acompanha o campo em foco e o cartão vira para mostrar o verso no CVV.
// Os dados ficam só neste componente; quem envia é o Checkout, depois de criptografar pelo PagBank.

export type DadosFormCartao = { numero: string; titular: string; mes: string; ano: string; cvv: string; cpf: string; email: string };
type Foco = "numero" | "titular" | "validade" | "cvv" | null;

const soDigitos = (v: string, max: number) => v.replace(/\D/g, "").slice(0, max);

// Tamanho do número por bandeira: Amex 15, Diners 14, Hipercard até 19, as demais 16.
const marcas: { nome: string; teste: RegExp; amex?: boolean; casas?: number }[] = [
    { nome: "Elo", teste: /^(4011(78|79)|43(1274|8935)|45(1416|7393|763(1|2))|50(4175|6699|67[0-7][0-9]|9[0-9]{3})|627780|63(6297|6368)|650(0|4|5|9)|6516|6550)/ },
    { nome: "Hipercard", teste: /^(606282|3841)/, casas: 19 },
    { nome: "Amex", teste: /^3[47]/, amex: true, casas: 15 },
    { nome: "Diners", teste: /^3(0[0-5]|[68])/, casas: 14 },
    { nome: "Visa", teste: /^4/ },
    { nome: "Mastercard", teste: /^(5[1-5]|2[2-7])/ },
];
const marcaDe = (n: string) => marcas.find((m) => m.teste.test(n));
const casasDe = (n: string) => marcaDe(n)?.casas ?? 16;

// Nome gravado no cartão: no máximo 26 caracteres, só letras, sem espaço no começo nem espaços repetidos.
const MAX_TITULAR = 26;
const limparTitular = (v: string) =>
    v
        .toUpperCase()
        .replace(/[^A-ZÀ-Ý' ]/g, "")
        .replace(/^\s+/, "")
        .replace(/\s{2,}/g, " ")
        .slice(0, MAX_TITULAR);

// Validade MM/AA: "5" já vira "05"; mês acima de 12 ou zero não entra.
const limparValidade = (v: string) => {
    let d = v.replace(/\D/g, "");
    if (/^[2-9]/.test(d)) d = `0${d}`;
    if (/^1[3-9]/.test(d) || /^00/.test(d)) d = d.slice(0, 1);
    return d.slice(0, 4);
};

// Algoritmo de Luhn: pega número digitado errado antes de ir ao banco.
const luhn = (n: string) => {
    let soma = 0;
    for (let i = 0; i < n.length; i++) {
        let d = Number(n[n.length - 1 - i]);
        if (i % 2) d = d * 2 > 9 ? d * 2 - 9 : d * 2;
        soma += d;
    }
    return n.length >= 13 && soma % 10 === 0;
};

const cpfValido = (c: string) => {
    if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
    const dv = (ate: number) => {
        let s = 0;
        for (let i = 0; i < ate; i++) s += Number(c[i]) * (ate + 1 - i);
        return ((s * 10) % 11) % 10;
    };
    return dv(9) === Number(c[9]) && dv(10) === Number(c[10]);
};

// Amex (15) e Diners (14) agrupam 4-6-resto; as demais, de 4 em 4.
const formatarNumero = (n: string, casas: number) =>
    casas === 15 || casas === 14 ? [n.slice(0, 4), n.slice(4, 10), n.slice(10)].filter(Boolean).join(" ") : n.replace(/(\d{4})(?=\d)/g, "$1 ");
const formatarCpf = (c: string) => c.replace(/^(\d{3})(\d)/, "$1.$2").replace(/^(\d{3}\.\d{3})(\d)/, "$1.$2").replace(/(\.\d{3})(\d{1,2})$/, "$1-$2");

// Posição de um elemento dentro da face, somando offsets: não sofre com o giro 3D do cartão.
const caixaDe = (el: HTMLElement, face: HTMLElement) => {
    let x = 0;
    let y = 0;
    let n: HTMLElement | null = el;
    while (n && n !== face) {
        x += n.offsetLeft;
        y += n.offsetTop;
        n = n.offsetParent as HTMLElement | null;
    }
    return { x, y, l: el.offsetWidth, a: el.offsetHeight };
};

type Props = {
    total: number;
    monograma: [string, string];
    enviando: boolean;
    aprovado: boolean;
    erro: string;
    nomeSugerido: string;
    aoPagar: (dados: DadosFormCartao) => void;
};

export const PagamentoCartao = ({ total, monograma, enviando, aprovado, erro, nomeSugerido, aoPagar }: Props) => {
    const [numero, setNumero] = useState("");
    const [titular, setTitular] = useState(() => limparTitular(nomeSugerido));
    const [validade, setValidade] = useState("");
    const [cvv, setCvv] = useState("");
    const [cpf, setCpf] = useState("");
    const [email, setEmail] = useState("");
    const [foco, setFoco] = useState<Foco>(null);
    const [tentou, setTentou] = useState(false);

    const frente = useRef<HTMLDivElement>(null);
    const alvos = { numero: useRef<HTMLDivElement>(null), titular: useRef<HTMLDivElement>(null), validade: useRef<HTMLDivElement>(null) };
    const contorno = useRef<HTMLDivElement>(null);

    const marca = marcaDe(numero);
    const amex = !!marca?.amex;
    const casas = casasDe(numero);
    const [mes, ano] = [validade.slice(0, 2), validade.slice(2, 4)];

    const valido = useMemo(() => {
        const agora = new Date();
        const anoAtual = agora.getFullYear() % 100;
        const m = Number(mes);
        const a = Number(ano);
        return {
            numero: luhn(numero) && (marca?.casas === 19 ? numero.length >= 16 : numero.length === casas),
            titular: /^[A-ZÀ-Ý' ]{2,}\s+[A-ZÀ-Ý' ]{1,}$/.test(titular.trim()),
            validade: validade.length === 4 && m >= 1 && m <= 12 && (a > anoAtual || (a === anoAtual && m >= agora.getMonth() + 1)) && a <= anoAtual + 20,
            cvv: cvv.length === (amex ? 4 : 3),
            cpf: cpfValido(cpf),
            email: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim()),
        };
    }, [numero, titular, validade, mes, ano, cvv, cpf, email, amex, marca, casas]);
    const tudoValido = Object.values(valido).every(Boolean);

    // O contorno corre até o campo em foco na frente do cartão.
    useLayoutEffect(() => {
        const face = frente.current;
        const caixa = contorno.current;
        if (!face || !caixa) return;
        const medir = () => {
            const alvo = foco && foco !== "cvv" ? alvos[foco].current : null;
            if (!alvo) {
                caixa.style.opacity = "0";
                return;
            }
            const { x, y, l, a } = caixaDe(alvo, face);
            const folga = face.offsetWidth * 0.022;
            caixa.style.opacity = "1";
            caixa.style.transform = `translate(${x - folga}px, ${y - folga}px)`;
            caixa.style.width = `${l + folga * 2}px`;
            caixa.style.height = `${a + folga * 2}px`;
        };
        medir();
        const olho = new ResizeObserver(medir);
        olho.observe(face);
        return () => olho.disconnect();
        // Os alvos têm tamanho fixo no cartão: só o foco muda a posição.
    }, [foco]); // eslint-disable-line react-hooks/exhaustive-deps

    const casasNumero = Array.from({ length: casas }, (_, i) => {
        const d = numero[i];
        // Do 5º ao 12º dígito o cartão mostra pontos; o campo mostra tudo para o convidado conferir.
        const oculto = i >= 4 && i < casas - 4;
        return { cheio: d !== undefined, valor: d === undefined ? "" : oculto ? "•" : d, grupo: amex ? i === 3 || i === 9 : casas === 14 ? i === 3 || i === 9 : i % 4 === 3 && i < casas - 1 };
    });

    const enviar = (e: FormEvent) => {
        e.preventDefault();
        setTentou(true);
        if (!tudoValido || enviando) return;
        aoPagar({ numero, titular: titular.trim(), mes, ano, cvv, cpf, email: email.trim() });
    };

    const mostrarErro = (campo: keyof typeof valido, preenchido: boolean) => (tentou || (preenchido && foco === null)) && !valido[campo];
    const sair = () => setFoco(null);

    return (
        <form className="cc" onSubmit={enviar} noValidate>
            <div className="cc-palco" aria-hidden>
                <div className={`cc-cartao ${foco === "cvv" ? "virado" : ""} ${enviando ? "processando" : ""} ${aprovado ? "aprovado" : ""}`}>
                    <div ref={frente} className="cc-face cc-frente">
                        <div ref={contorno} className="cc-contorno" />
                        <div className="cc-topo">
                            <span className="cc-monograma">
                                {monograma[0]}
                                <i>&amp;</i>
                                {monograma[1]}
                            </span>
                            <span className="cc-marca" key={marca?.nome ?? "nenhuma"}>
                                {marca?.nome ?? "Cartão"}
                            </span>
                        </div>
                        <span className="cc-chip" />
                        <div ref={alvos.numero} className="cc-numero">
                            {casasNumero.map((c, i) => (
                                <span key={i} className={`cc-casa ${c.grupo ? "grupo" : ""}`}>
                                    <span className={`cc-digito ${c.cheio ? "cheio" : ""}`}>
                                        <span>#</span>
                                        <span>{c.valor}</span>
                                    </span>
                                </span>
                            ))}
                        </div>
                        <div className="cc-rodape">
                            <div ref={alvos.titular} className="cc-titular">
                                <small>Nome no cartão</small>
                                <span>{titular.trim() || "SEU NOME AQUI"}</span>
                            </div>
                            <div ref={alvos.validade} className="cc-validade">
                                <small>Validade</small>
                                <span>
                                    {mes.padEnd(2, "M")}/{ano.padEnd(2, "A")}
                                </span>
                            </div>
                        </div>
                    </div>
                    <div className="cc-face cc-verso">
                        <span className="cc-tarja" />
                        <div className="cc-assinatura">
                            <span className="cc-assinatura-faixa" />
                            <span className={`cc-cvv ${foco === "cvv" ? "ativo" : ""}`}>{"•".repeat(cvv.length) || "CVV"}</span>
                        </div>
                        <p className="cc-verso-texto">
                            {monograma[0]} <i>&amp;</i> {monograma[1]} · presente de casamento
                        </p>
                    </div>
                </div>
            </div>

            <div className="cc-campos">
                <label className="campo">
                    <span>Número do cartão</span>
                    <input
                        inputMode="numeric"
                        autoComplete="cc-number"
                        placeholder={amex ? "0000 000000 00000" : casas === 14 ? "0000 000000 0000" : "0000 0000 0000 0000"}
                        value={formatarNumero(numero, casas)}
                        onChange={(e) => setNumero(soDigitos(e.target.value, casasDe(soDigitos(e.target.value, 19))))}
                        onFocus={() => setFoco("numero")}
                        onBlur={sair}
                        aria-invalid={mostrarErro("numero", numero.length > 0)}
                    />
                    {mostrarErro("numero", numero.length > 0) && <small className="campo-erro">Confira o número do cartão.</small>}
                </label>

                <label className="campo">
                    <span>Nome impresso no cartão</span>
                    <input
                        autoComplete="cc-name"
                        placeholder="Como está no cartão"
                        value={titular}
                        maxLength={MAX_TITULAR}
                        onChange={(e) => setTitular(limparTitular(e.target.value))}
                        onFocus={() => setFoco("titular")}
                        onBlur={sair}
                        aria-invalid={mostrarErro("titular", titular.length > 0)}
                    />
                    {mostrarErro("titular", titular.length > 0) && <small className="campo-erro">Nome e sobrenome, como no cartão.</small>}
                </label>

                <div className="campos-lado">
                    <label className="campo">
                        <span>Validade</span>
                        <input
                            inputMode="numeric"
                            autoComplete="cc-exp"
                            placeholder="MM/AA"
                            value={validade.length > 2 ? `${mes}/${ano}` : validade}
                            maxLength={5}
                            onChange={(e) => setValidade(limparValidade(e.target.value))}
                            onFocus={() => setFoco("validade")}
                            onBlur={sair}
                            aria-invalid={mostrarErro("validade", validade.length > 0)}
                        />
                        {mostrarErro("validade", validade.length > 0) && <small className="campo-erro">Mês e ano válidos.</small>}
                    </label>
                    <label className="campo">
                        <span>CVV</span>
                        <input
                            inputMode="numeric"
                            autoComplete="cc-csc"
                            placeholder={amex ? "4 dígitos" : "3 dígitos"}
                            value={cvv}
                            onChange={(e) => setCvv(soDigitos(e.target.value, amex ? 4 : 3))}
                            onFocus={() => setFoco("cvv")}
                            onBlur={sair}
                            aria-invalid={mostrarErro("cvv", cvv.length > 0)}
                        />
                        {mostrarErro("cvv", cvv.length > 0) && <small className="campo-erro">O código do verso.</small>}
                    </label>
                </div>

                <div className="campos-lado cc-dados">
                    <label className="campo">
                        <span>CPF do titular</span>
                        <input
                            inputMode="numeric"
                            placeholder="000.000.000-00"
                            value={formatarCpf(cpf)}
                            maxLength={14}
                            onChange={(e) => setCpf(soDigitos(e.target.value, 11))}
                            onBlur={sair}
                            aria-invalid={mostrarErro("cpf", cpf.length > 0)}
                        />
                        {mostrarErro("cpf", cpf.length > 0) && <small className="campo-erro">CPF inválido.</small>}
                    </label>
                    <label className="campo">
                        <span>E-mail</span>
                        <input
                            type="email"
                            autoComplete="email"
                            placeholder="Para o comprovante"
                            value={email}
                            maxLength={80}
                            onChange={(e) => setEmail(e.target.value.replace(/\s/g, "").toLowerCase())}
                            onBlur={sair}
                            aria-invalid={mostrarErro("email", email.length > 0)}
                        />
                        {mostrarErro("email", email.length > 0) && <small className="campo-erro">E-mail inválido.</small>}
                    </label>
                </div>
            </div>

            {erro && (
                <p className="aviso-erro" role="alert">
                    {erro}
                </p>
            )}

            <button className="botao-principal largo" disabled={enviando || aprovado}>
                <span>{aprovado ? "Pagamento aprovado" : enviando ? "Processando…" : `Pagar ${reais(total)}`}</span>
                <span className="botao-principal-icone">
                    <Cadeado tamanho={16} />
                </span>
            </button>

            <p className="cc-seguro">
                <Cadeado tamanho={14} />
                <span>À vista, processado pelo PagBank. Os dados do cartão são criptografados no seu aparelho e não ficam guardados no site.</span>
            </p>
        </form>
    );
};
