// Recebe os avisos do PagBank quando um pagamento muda depois da resposta inicial
// (saiu da análise antifraude, foi cancelado, estornado...). Publicar sem JWT: o PagBank não manda um.
// Não acredita no corpo do aviso: pega só o id e pergunta ao PagBank, com o token da conta, como o pedido está.
// Quem forjar um aviso consegue no máximo fazer o site consultar de novo.
import { banco, pagbank, registrar, ultimaCobranca } from "../_shared/pagbank.ts";

Deno.serve(async (req) => {
    if (req.method !== "POST") return new Response("Método não permitido", { status: 405 });

    const aviso = await req.json().catch(() => null);
    const id = typeof aviso?.id === "string" ? aviso.id : "";
    if (!/^ORDE_[A-Za-z0-9-]{8,80}$/.test(id)) return new Response("ignorado", { status: 200 });

    const { ok, corpo } = await pagbank(`/orders/${id}`);
    if (!ok || !corpo.reference_id) {
        console.error("Aviso do PagBank para um pedido que a API não devolveu", id);
        return new Response("pedido não encontrado no PagBank", { status: 200 });
    }

    const db = banco();
    const { data: pedido } = await db.from("pedidos").select("id, status, pagbank_id").eq("codigo", corpo.reference_id).maybeSingle();
    if (!pedido) return new Response("pedido não encontrado", { status: 200 });

    const cobranca = ultimaCobranca(corpo);
    // Aviso de uma tentativa antiga (já substituída por outra) só importa se ela tiver sido paga.
    if (pedido.pagbank_id && pedido.pagbank_id !== id && cobranca?.status !== "PAID") return new Response("tentativa antiga", { status: 200 });

    try {
        const status = await registrar(pedido.id, id, cobranca);
        // Estorno ou cancelamento depois de confirmado: fica registrado para o painel; quem decide é o casal.
        console.log("PagBank", corpo.reference_id, status);
    } catch (e) {
        console.error("Falha ao registrar aviso do PagBank", corpo.reference_id, e);
        return new Response("erro", { status: 500 }); // o PagBank tenta de novo
    }
    return new Response("ok", { status: 200 });
});
