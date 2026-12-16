// Las formas de Estrategia (packages/client/src/strategy). packages/client es JS: acá se tipan.
export interface StClient { id: string; name: string; status: string; owner_id: string | null; industry: string | null; website: string | null; archived_at: string | null; is_internal?: boolean }
export interface Member { id: string; name: string; active?: boolean }
export interface Project { id: string; client_id: string; kind: string; status: string; archived_at: string | null }

/** Una fila de client_strategy: textos, listas (jsonb) y la versión. */
export interface Strategy {
  client_id: string; status: 'draft' | 'in_review' | 'approved'; version: number; updated_at: string | null; updated_by: string | null; created_at?: string | null;
  approved_at: string | null; approved_by_name: string | null; share_in_portal: boolean;
  [field: string]: unknown;
}
export interface ListData { clients: StClient[]; strategies: Strategy[]; members: Member[]; projects: Project[]; contentClients: string[] }

export interface Revision { id: string; client_id: string; version: number; snapshot: Strategy; note: string | null; member_id: string | null; created_at: string }

export interface Product { id: string; client_id: string; name: string; url: string | null; price_text: string | null; summary: string | null; highlights: string[] | null; active?: boolean }
export interface Audience {
  id: string; client_id: string; product_id: string | null; name: string; description: string | null;
  pain_points: string[] | null; desired_outcomes: string[] | null; objections: string[] | null; approved: boolean;
}
export interface Asset { id: string; client_id: string; kind: string; name: string; description: string | null; image_url: string | null; storage_path: string | null; tags: string[] | null }
export interface Creative { products: Product[]; audiences: Audience[]; assets: Asset[] }

/** El formulario del editor (toForm): textos como string y listas con una clave `_k` por fila. */
export type Form = Record<string, any>;

/** Una fila de una lista del editor. */
export type FormRow = Record<string, any> & { _k: string };

/** Lo que devuelve «Investigar marca con IA». */
export interface Research {
  summary?: string; value_proposition?: string; tone_of_voice?: string; visual_style?: string; dos?: string; donts?: string; hashtags?: string;
  locale_variant?: string; source_url?: string; logo_url?: string;
  brand_colors?: { name: string; hex: string; usage?: string }[]; typography?: { name: string; usage?: string; url?: string }[];
  content_pillars?: { name: string; description?: string; share_pct?: number }[];
  products?: { name: string; summary?: string; price_text?: string; highlights?: string[] }[];
  audiences?: { name: string; description?: string; pain_points?: string[]; desired_outcomes?: string[]; objections?: string[] }[];
}
