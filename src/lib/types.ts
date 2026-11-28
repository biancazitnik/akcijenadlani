export interface OfferRow {
  id: number;
  flyer_id: number;
  page_id: number;
  retailer_id: number;
  retailer_slug: string;
  retailer_name: string;
  product_id: number | null;
  match: "exact" | "similar" | null;
  name: string;
  brand: string | null;
  category_id: number | null;
  category_slug: string | null;
  category_name: string | null;
  quantity: number | null;
  unit: string | null;
  pack_count: number;
  promo_price: number;
  regular_price: number | null;
  regular_price_reliable: boolean;
  published_discount_pct: number | null;
  multi_buy_pay: number | null;
  multi_buy_get: number | null;
  loyalty_card: boolean;
  weekend_only: boolean;
  limited_qty: string | null;
  conditions_text: string | null;
  valid_from: string | null;
  valid_to: string | null;
  image_path: string | null;
  confidence: number;
  status: "pending_review" | "approved" | "published" | "rejected";
  flyer_status: string;
  flyer_title: string | null;
  flyer_url: string;
  page_no: number;
  page_image: string | null;
  group_id: number | null;
  ean: string | null;
  private_label: boolean;
  group_name: string | null;
  raw?: { generic_name?: string } | null;
}
export interface Retailer { id: number; slug: string; name: string; source_url: string; module: string; enabled: boolean; settings: Record<string, unknown>; brand_color: string | null }
export interface Category { id: number; slug: string; name: string; sort: number }
