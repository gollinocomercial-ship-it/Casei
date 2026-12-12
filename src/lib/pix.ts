// Monta o "Pix copia e cola" (BR Code estático, padrão EMV do Banco Central).

const campo = (id: string, valor: string) => id + String(valor.length).padStart(2, "0") + valor;

// Nome e cidade vão sem acento e em maiúsculas: alguns bancos recusam o código com acento.
const limpar = (texto: string, max: number) =>
    texto
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .replace(/[^A-Za-z0-9 ]/g, "")
        .trim()
        .toUpperCase()
        .slice(0, max);

const crc16 = (texto: string) => {
    let crc = 0xffff;
    for (let i = 0; i < texto.length; i++) {
        crc ^= texto.charCodeAt(i) << 8;
        for (let b = 0; b < 8; b++) crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
        crc &= 0xffff;
    }
    return crc.toString(16).toUpperCase().padStart(4, "0");
};

export type TipoChave = "cpf" | "cnpj" | "telefone" | "email" | "aleatoria";

// Telefone precisa do +55; CPF/CNPJ vão só com números; e-mail e chave aleatória em minúsculas.
export const normalizarChave = (chave: string, tipo: TipoChave) => {
    const c = chave.trim();
    const digitos = c.replace(/\D/g, "");
    if (tipo === "cpf" || tipo === "cnpj") return digitos;
    if (tipo === "telefone") return "+" + (digitos.startsWith("55") && digitos.length > 11 ? digitos : "55" + digitos);
    return c.toLowerCase();
};

export type DadosPix = {
    chave: string;
    tipoChave: TipoChave;
    nome: string;
    cidade: string;
    valorCentavos: number;
    txid: string; // código do pedido: é por ele que o casal acha o Pix no extrato
    descricao?: string;
};

export const gerarPix = ({ chave, tipoChave, nome, cidade, valorCentavos, txid, descricao }: DadosPix) => {
    const desc = descricao ? limpar(descricao, 40) : "";
    const conta =
        campo("00", "br.gov.bcb.pix") + campo("01", normalizarChave(chave, tipoChave)) + (desc ? campo("02", desc) : "");
    const corpo =
        campo("00", "01") +
        campo("26", conta) +
        campo("52", "0000") +
        campo("53", "986") +
        campo("54", (valorCentavos / 100).toFixed(2)) +
        campo("58", "BR") +
        campo("59", limpar(nome, 25) || "RECEBEDOR") +
        campo("60", limpar(cidade, 15) || "BRASIL") +
        campo("62", campo("05", txid.replace(/[^A-Za-z0-9]/g, "").slice(0, 25) || "***")) +
        "6304";
    return corpo + crc16(corpo);
};
