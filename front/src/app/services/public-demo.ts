/** Contratos e regras puras do guia demo público e do plano exibido na landing. */

export interface DemoStep {
  order: number;
  title: string;
  text: string;
  image: string;
  image_alt: string;
}

export interface PublicPlan {
  name: string;
  max_guides: number;
  daily_ai_tokens: number;
  price: string;
  billing: boolean;
}

export interface DemoGuide {
  slug: string;
  title: string;
  summary: string;
  estimated_minutes: number;
  read_only: boolean;
  sample_data: boolean;
  steps: DemoStep[];
  plan: PublicPlan;
}

/** Plano padrão exibido antes da API responder (ou se ela falhar); os valores reais vêm de /api/public/plan/. */
export const FALLBACK_PLAN: PublicPlan = Object.freeze({
  name: 'Free', max_guides: 3, daily_ai_tokens: 200000, price: 'Grátis', billing: false,
});

export function formatTokenLimit(value: number | null | undefined): string {
  const tokens = Number(value);
  if (!Number.isFinite(tokens) || tokens <= 0) return 'cota diária de IA';
  return `${Math.round(tokens).toLocaleString('pt-BR')} tokens de IA por dia`;
}
