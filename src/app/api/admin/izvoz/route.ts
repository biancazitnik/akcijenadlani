import ExcelJS from "exceljs";
import { sql } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { calcOffer } from "@/lib/calc";

export async function GET() {
  if (!(await getSession())) return new Response("Prijava je obvezna", { status: 401 });
  const rows = await sql`select * from v_offers order by retailer_name, valid_from desc nulls last, name limit 50000`;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Ponudbe");
  ws.columns = [
    ["ID", "id", 8], ["Trgovec", "retailer_name", 12], ["Naziv", "name", 36], ["Znamka", "brand", 18], ["Lastna znamka", "own", 9], ["Kategorija", "category_name", 22],
    ["Količina", "quantity", 10], ["Enota", "unit", 7], ["Kosov", "pack_count", 7], ["Akcijska cena", "promo_price", 12], ["Redna cena", "regular_price", 11],
    ["Redna cena zanesljiva", "regular_price_reliable", 10], ["Popust %", "discount", 9], ["Prihranek €", "savings", 11], ["Cena na enoto", "unit_price", 12], ["Enota cene", "unit_label", 8],
    ["Pogoji", "conditions", 24], ["Velja od", "valid_from", 11], ["Velja do", "valid_to", 11], ["Letak", "flyer_title", 22], ["Stran", "page_no", 6],
    ["Vir (URL letaka)", "flyer_url", 40], ["Zaupanje", "confidence", 9], ["Status", "status", 14],
  ].map(([header, key, width]) => ({ header: header as string, key: key as string, width: width as number }));
  for (const r of rows) {
    const c = calcOffer(r as never);
    const cond = [r.multi_buy_pay && r.multi_buy_get ? `${r.multi_buy_pay}+${r.multi_buy_get - r.multi_buy_pay}` : "", r.loyalty_card ? "kartica" : "", r.weekend_only ? "vikend" : "", r.limited_qty ?? "", r.conditions_text ?? ""].filter(Boolean).join("; ");
    ws.addRow({ ...r, discount: c.discountPct, savings: c.savings, unit_price: c.unitPrice, unit_label: c.unitLabel, conditions: cond, own: r.private_label ? "da" : "ne" });
  }
  ws.getRow(1).font = { bold: true };
  ws.views = [{ state: "frozen", ySplit: 1 }];
  ws.autoFilter = { from: "A1", to: "X1" };
  const buf = await wb.xlsx.writeBuffer();
  return new Response(buf as ArrayBuffer, { headers: {
    "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "content-disposition": `attachment; filename="akcije-${new Date().toISOString().slice(0, 10)}.xlsx"`,
  } });
}
