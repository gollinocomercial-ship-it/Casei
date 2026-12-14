// Conversa com o PagBank (API de Pedidos) e com o banco do site. Roda nas Edge Functions (Deno).
// Segredos, definidos com `supabase secrets set`:
//   PAGBANK_TOKEN     token da conta PagBank (sandbox ou produção)
//   PAGBANK_AMBIENTE  "producao" para cobrar de verdade; qualquer outro valor usa o sandbox
// SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY já existem em toda Edge Function.
import { createClient } from "npm:@supabase/supabase-js@2";

const producao = Deno.env.get("PAGBANK_AMBIENTE") === "producao";
export const baseApi = producao ? "https://api.pagseguro.com" : "https://sandbox.api.pagseguro.com";

const token = () => {
    const t = Deno.env.get("PAGBANK_TOKEN");
    if (!t) throw new Error("PAGBANK_TOKEN não configurado.");
    return t;
};

export const banco = () => createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

export type Cobranca = { id: string; status: string; payment_response?: { code?: string; message?: string } };
export type PedidoPagBank = { id: string; reference_id?: string; charges?: Cobranca[]; error_messages?: { code?: string; description?: string; parameter_name?: string }[] };

export const pagbank = async (caminho: string, init: RequestInit = {}): Promise<{ ok: boolean; status: number; corpo: PedidoPagBank }> => {
    const r = await fetch(`${baseApi}${caminho}`, {
        ...init,
        headers: { Authorization: `Bearer ${token()}`, "Content-Type": "application/json", Accept: "application/json", ...init.headers },
    });
    const corpo = (await r.json().catch(() => ({}))) as PedidoPagBank;
    return { ok: r.ok, status: r.status, corpo };
};

// A cobrança que vale é a mais recente: uma recusada pode ser seguida de outra tentativa no mesmo pedido.
export const ultimaCobranca = (p: PedidoPagBank) => p.charges?.at(-1);

// Guarda o que o PagBank disse e, se pagou, confirma o pedido (baixa o estoque, publica o recado).
export const registrar = async (pedidoId: string, pagbankId: string, cobranca: Cobranca | undefined) => {
    const db = banco();
    const status = cobranca?.status ?? "SEM_COBRANCA";
    await db
        .from("pedidos")
        .update({ pagbank_id: pagbankId, pagamento_status: status, pagamento_mensagem: cobranca?.payment_response?.message ?? null })
        .eq("id", pedidoId);
    if (status === "PAID") {
        const { error } = await db.rpc("baixar_pedido", { p_id: pedidoId });
        // Já confirmado (pela notificação ou à mão no painel): nada a fazer.
        if (error && !/pendentes/.test(error.message)) throw error;
    }
    return status;
};

export const cors = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export const resposta = (corpo: unknown, status = 200) =>
    new Response(JSON.stringify(corpo), { status, headers: { ...cors, "Content-Type": "application/json" } });
