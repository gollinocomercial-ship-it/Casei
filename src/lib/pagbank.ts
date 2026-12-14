// SDK oficial do PagBank: criptografa o cartão no navegador com a chave pública da conta.
// Só o texto criptografado sai daqui; quem consegue abrir é o PagBank. O script só é baixado
// quando o convidado chega na etapa do cartão.
const SDK = "https://assets.pagseguro.com.br/checkout-sdk-js/rc/dist/browser/pagseguro.min.js";

type ResultadoSdk = { encryptedCard?: string; hasErrors: boolean; errors?: { code: string; message?: string }[] };
declare global {
    interface Window {
        PagSeguro?: {
            encryptCard: (dados: { publicKey: string; holder: string; number: string; expMonth: string; expYear: string; securityCode: string }) => ResultadoSdk;
        };
    }
}

let carregando: Promise<void> | null = null;

export const carregarPagBank = () => {
    if (window.PagSeguro) return Promise.resolve();
    carregando ??= new Promise<void>((ok, falhou) => {
        const s = document.createElement("script");
        s.src = SDK;
        s.async = true;
        s.onload = () => ok();
        s.onerror = () => {
            carregando = null;
            s.remove();
            falhou(new Error("Não conseguimos falar com o PagBank. Confira a internet e tente de novo."));
        };
        document.head.append(s);
    });
    return carregando;
};

// Mensagens do SDK em português, apontando o campo a corrigir.
const motivos: Record<string, string> = {
    INVALID_NUMBER: "Confira o número do cartão.",
    INVALID_SECURITY_CODE: "Confira o código de segurança (CVV).",
    INVALID_EXPIRATION_MONTH: "Confira o mês da validade.",
    INVALID_EXPIRATION_YEAR: "Confira o ano da validade.",
    INVALID_HOLDER: "Confira o nome impresso no cartão.",
    INVALID_PUBLIC_KEY: "O pagamento com cartão está fora do ar. Use o Pix ou fale com os noivos.",
};

export const criptografarCartao = async (chavePublica: string, c: { numero: string; titular: string; mes: string; ano: string; cvv: string }) => {
    await carregarPagBank();
    const r = window.PagSeguro!.encryptCard({
        publicKey: chavePublica,
        holder: c.titular,
        number: c.numero,
        expMonth: c.mes,
        expYear: c.ano.length === 2 ? `20${c.ano}` : c.ano,
        securityCode: c.cvv,
    });
    if (r.hasErrors || !r.encryptedCard) {
        const codigo = r.errors?.[0]?.code ?? "";
        throw new Error(motivos[codigo] ?? "Confira os dados do cartão.");
    }
    return r.encryptedCard;
};
