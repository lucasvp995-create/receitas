import { createClient } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";

// Chamada uma vez por dia pela Vercel (ver vercel.json) para o Supabase
// grátis não pausar o banco depois de uma semana sem uso.
// Só a Vercel conhece o CRON_SECRET; sem ele, ninguém de fora consegue chamar.
export const dynamic = "force-dynamic";

const TABELAS = ["receitas", "perfis", "comentarios"] as const;

export async function GET(request: NextRequest) {
  const segredo = process.env.CRON_SECRET;
  if (!segredo || request.headers.get("authorization") !== `Bearer ${segredo}`) {
    return new Response("Unauthorized", { status: 401 });
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );

  // Consultas reais ao banco. Sem login, as regras de acesso devolvem zero
  // linhas, mas o Postgres executa cada uma, e é isso que conta como uso.
  const erros: string[] = [];
  for (const tabela of TABELAS) {
    const { error } = await supabase.from(tabela).select("id").limit(1);
    if (error) erros.push(`${tabela}: ${error.message}`);
  }

  if (erros.length) {
    return Response.json({ ok: false, erros }, { status: 500 });
  }
  return Response.json({ ok: true, em: new Date().toISOString() });
}
