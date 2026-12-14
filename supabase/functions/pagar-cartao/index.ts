// Cobra no cartão um pedido já criado pelo criar_pedido.
// Recebe o cartão criptografado no navegador pelo SDK do PagBank: número e CVV não passam abertos por aqui.
// O valor vem sempre do banco, nunca do navegador. Aprovado, o pedido é confirmado na hora.
import { banco, cors, pagbank, registrar, resposta, ultimaCobranca } from "../_shared/pagbank.ts";

const MAX_TENTATIVAS = 5;
const EM_ANDAMENTO = ["PAID", "AUTHORIZED", "IN_ANALYSIS", "WAITING"];

type Entrada = { pedido_id?: string; cartao?: string; titular?: string; cpf?: string; email?: string };

const recusa = "O banco do cartão não aprovou o pagamento. Confira os dados ou tente outro cartão.";

Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
    if (req.method !== "POST") return resposta({ erro: "Método não permitido." }, 405);

    let e: Entrada;
    try {
        e = await req.json();
    } catch {
        return resposta({ erro: "Pedido inválido." }, 400);
    }
    const cpf = (e.cpf ?? "").replace(/\D/g, "");
    const titular = (e.titular ?? "").trim().replace(/\s+/g, " ");
    const email = (e.email ?? "").trim();
    if (!e.pedido_id || !/^[0-9a-f-]{36}$/i.test(e.pedido_id)) return resposta({ erro: "Pedido inválido." }, 400);
    if (!e.cartao || e.cartao.length > 4096) return resposta({ erro: "Dados do cartão inválidos." }, 400);
    if (cpf.length !== 11) return resposta({ erro: "Informe o CPF do titular do cartão." }, 400);
    if (titular.length < 2 || titular.length > 60) return resposta({ erro: "Informe o nome impresso no cartão." }, 400);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 60) return resposta({ erro: "Informe um e-mail válido." }, 400);

    const db = banco();
    const { data: pedido } = await db
        .from("pedidos")
        .select("id, codigo, nome, total_centavos, status, metodo, tentativas_cartao, pagamento_status")
        .eq("id", e.pedido_id)
        .maybeSingle();
    if (!pedido) return resposta({ erro: "Pedido não encontrado." }, 404);
    if (pedido.status === "confirmado") return resposta({ status: "PAID" });
    if (pedido.status !== "pendente" || pedido.metodo !== "cartao") return resposta({ erro: "Este pedido não pode ser pago no cartão." }, 409);
    // Já pago ou em análise: não cobra de novo.
    if (EM_ANDAMENTO.includes(pedido.pagamento_status ?? "")) return resposta({ status: pedido.pagamento_status });

    // Reserva a tentativa antes de cobrar: duas abas ao mesmo tempo não passam do limite.
    const { data: reservada } = await db
        .from("pedidos")
        .update({ tentativas_cartao: pedido.tentativas_cartao + 1 })
        .eq("id", pedido.id)
        .eq("tentativas_cartao", pedido.tentativas_cartao)
        .lt("tentativas_cartao", MAX_TENTATIVAS)
        .select("tentativas_cartao")
        .maybeSingle();
    if (!reservada) {
        return resposta({ erro: "Muitas tentativas neste pedido. Escolha Pix ou fale com os noivos." }, 429);
    }

    const notificacao = `${Deno.env.get("SUPABASE_URL")}/functions/v1/pagbank-notificacao`;
    const { ok, corpo } = await pagbank("/orders", {
        method: "POST",
        headers: { "x-idempotency-key": `${pedido.id}-${reservada.tentativas_cartao}` },
        body: JSON.stringify({
            reference_id: pedido.codigo,
            customer: { name: titular, email, tax_id: cpf },
            items: [{ reference_id: pedido.codigo, name: `Presente de casamento ${pedido.codigo}`, quantity: 1, unit_amount: pedido.total_centavos }],
            notification_urls: [notificacao],
            charges: [
                {
                    reference_id: pedido.codigo,
                    description: `Presente de casamento ${pedido.codigo}`,
                    amount: { value: pedido.total_centavos, currency: "BRL" },
                    payment_method: {
                        type: "CREDIT_CARD",
                        installments: 1,
                        capture: true,
                        soft_descriptor: "PRESENTE CASAMENT",
                        card: { encrypted: e.cartao, store: false },
                        holder: { name: titular, tax_id: cpf },
                    },
                },
            ],
        }),
    });

    if (!ok || !corpo.id) {
        const detalhe = corpo.error_messages?.map((m) => `${m.parameter_name ?? ""} ${m.description ?? m.code ?? ""}`.trim()).join("; ");
        console.error("PagBank recusou a criação do pedido", pedido.codigo, detalhe);
        await db.from("pedidos").update({ pagamento_status: "ERRO", pagamento_mensagem: detalhe?.slice(0, 300) ?? null }).eq("id", pedido.id);
        return resposta({ erro: "Não foi possível processar o cartão. Confira os dados e tente de novo." }, 422);
    }

    const status = await registrar(pedido.id, corpo.id, ultimaCobranca(corpo));
    if (status === "DECLINED" || status === "CANCELED") return resposta({ status, erro: recusa });
    return resposta({ status });
});
