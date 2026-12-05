/**
 * Kisa belge numaralari: servis "S-165", teklif "T-12". Servis, teklif ve odeme listelerinde
 * ayni numara gorunur; odemenin hangi belgeye ait oldugu listelerde aranarak bulunur.
 * Numara firma ici ve ardisiktir (sunucuda DocumentCounter ile verilir); silinen numara tekrar kullanilmaz.
 */
type T = (key: string, params?: Record<string, string>) => string;

export const serviceNo = (id: number | string, t: T) => `${t("doc.servicePrefix")}-${id}`;
export const quoteNo = (id: number | string, t: T) => `${t("doc.quotePrefix")}-${id}`;

/** Aramada "s-165", "S165", "165" hepsi eslessin */
export const matchesDocNo = (query: string, id: number | string, prefix: string) => {
  const q = query.trim().toLocaleLowerCase("tr-TR").replace(/[\s-]/g, "");
  if (!q) return false;
  const p = prefix.toLocaleLowerCase("tr-TR");
  return q === `${p}${id}` || q === String(id);
};
