import { useEffect, useRef, useState } from "react";
import { View, Text, TouchableOpacity, ActivityIndicator, ScrollView, Linking, useWindowDimensions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { useRouter } from "expo-router";
import { useTheme } from "../../../contexts/ThemeContext";
import { useLanguage } from "../../../contexts/LanguageContext";
import { paymentApi, InvoiceDraft, InvoiceDraftWarning } from "../../../apiclient/payments";

/** GIB e-Arsiv portali (adres degisirse yalnizca burasi guncellenir) */
export const GIB_EARSIV_PORTAL_URL = "https://earsivportal.efatura.gov.tr/intragiris.html";

/** Portala yapistirmak icin: binlik ayraci yok, ondalik virgul (1234,50) */
const plain = (n: number) => n.toFixed(2).replace(".", ",");
const qtyText = (n: number) => (Number.isInteger(n) ? String(n) : String(n).replace(".", ","));

/**
 * "GIB portali icin hazirla": faturayi portalda elle keserken gereken her bilgi,
 * kopyala dugmeleriyle. Uygulama fatura kesmez.
 */
export default function InvoiceDraftView({ ids, onBack, onClose, onDone }: { ids: number[]; onBack: () => void; onClose: () => void; onDone: () => void }) {
  const { colors } = useTheme();
  const { t, locale } = useLanguage();
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const wide = width >= 700;
  const [draft, setDraft] = useState<InvoiceDraft | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let alive = true;
    setDraft(null);
    setError("");
    paymentApi
      .getInvoiceDraft(ids)
      .then((r) => alive && setDraft(r.data))
      .catch((e) => alive && setError(e?.response?.data?.message || t("pay.draftError")));
    return () => {
      alive = false;
      if (timer.current) clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids.join(",")]);

  const copy = async (key: string, value: string) => {
    if (!value) return;
    try {
      await Clipboard.setStringAsync(value);
      setCopied(key);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(""), 1500);
    } catch {
      /* panoya erisim yok */
    }
  };

  const money = (n: number) =>
    `${n.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${draft?.currency === "TRY" || !draft ? "₺" : draft.currency}`;

  const CopyBtn = ({ k, value }: { k: string; value: string }) =>
    value ? (
      <TouchableOpacity onPress={() => copy(k, value)} hitSlop={8} accessibilityRole="button" accessibilityLabel={t("pay.draftCopy")} className="ml-2 w-7 h-7 rounded-md items-center justify-center" style={{ backgroundColor: copied === k ? colors.success + "22" : colors.bgInput }}>
        <Ionicons name={copied === k ? "checkmark" : "copy-outline"} size={14} color={copied === k ? colors.success : colors.textSecondary} />
      </TouchableOpacity>
    ) : null;

  const Field = ({ k, label, value }: { k: string; label: string; value: string }) => (
    <View className="flex-row items-center py-2" style={{ borderTopWidth: 1, borderTopColor: colors.border }}>
      <Text className="text-xs w-28" style={{ color: colors.textMuted }}>{label}</Text>
      <Text className="text-sm flex-1" style={{ color: value ? colors.text : colors.danger }} selectable>
        {value || t("pay.draftMissing")}
      </Text>
      <CopyBtn k={k} value={value} />
    </View>
  );

  const editable: InvoiceDraftWarning[] = ["noTaxNo", "badTaxNo", "noTaxOffice", "noAddress"];
  const canEditCustomer = !!draft?.buyer.customerId && draft.warnings.some((w) => editable.includes(w));

  return (
    <View style={{ maxHeight: "100%" }}>
      <View className="flex-row items-center mb-3">
        <TouchableOpacity onPress={onBack} hitSlop={8} accessibilityLabel={t("pay.draftBack")} className="mr-2">
          <Ionicons name="arrow-back" size={20} color={colors.textSecondary} />
        </TouchableOpacity>
        <Text className="text-base font-bold flex-1" style={{ color: colors.text }}>{t("pay.draftTitle")}</Text>
        <TouchableOpacity onPress={onClose} accessibilityLabel={t("common.close")}>
          <Ionicons name="close" size={22} color={colors.textMuted} />
        </TouchableOpacity>
      </View>

      {!draft && !error ? (
        <View className="py-12 items-center"><ActivityIndicator color={colors.primary} /></View>
      ) : error ? (
        <Text className="text-sm py-6 text-center" style={{ color: colors.danger }}>{error}</Text>
      ) : draft ? (
        <ScrollView style={{ maxHeight: Math.max(260, Math.min(560, height - 260)) }} contentContainerStyle={{ paddingBottom: 4 }}>
          {/* Adimlar */}
          <Text className="text-xs mb-3" style={{ color: colors.textSecondary, lineHeight: 18 }}>{t("pay.draftSteps")}</Text>

          {/* Eksikler */}
          {draft.warnings.length ? (
            <View className="rounded-xl p-3 mb-3" style={{ backgroundColor: colors.warning + "18" }}>
              {draft.warnings.map((w) => (
                <View key={w} className="flex-row items-start mb-1">
                  <Ionicons name="alert-circle-outline" size={14} color={colors.warning} style={{ marginTop: 2 }} />
                  <Text className="text-xs ml-1.5 flex-1" style={{ color: colors.text, lineHeight: 17 }}>{t(`pay.draftWarn.${w}`)}</Text>
                </View>
              ))}
              {canEditCustomer ? (
                <TouchableOpacity
                  className="self-start mt-1 flex-row items-center"
                  onPress={() => {
                    onClose();
                    router.push({ pathname: "/customers", params: { edit: draft.buyer.customerId! } } as any);
                  }}
                >
                  <Text className="text-xs font-semibold" style={{ color: colors.primary }}>{t("pay.draftEditCustomer")}</Text>
                  <Ionicons name="chevron-forward" size={12} color={colors.primary} />
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}

          {/* Alici */}
          <Text className="text-xs font-bold mb-1" style={{ color: colors.textSecondary }}>{t("pay.draftBuyer")}</Text>
          <View className="mb-4">
            <Field k="name" label={t("pay.draftName")} value={draft.buyer.name} />
            <Field k="tax" label={draft.buyer.taxIdKind === "tckn" ? t("pay.draftTckn") : t("pay.draftVkn")} value={draft.buyer.taxNo} />
            {draft.buyer.taxIdKind !== "tckn" ? <Field k="office" label={t("pay.draftTaxOffice")} value={draft.buyer.taxOffice} /> : null}
            <Field k="addr" label={t("pay.draftAddress")} value={draft.buyer.address} />
            {draft.buyer.email ? <Field k="mail" label={t("cst.email")} value={draft.buyer.email} /> : null}
          </View>

          {/* Kalemler */}
          <Text className="text-xs font-bold mb-1" style={{ color: colors.textSecondary }}>{t("pay.draftLines", { n: String(draft.lines.length) })}</Text>
          <View className="mb-4">
            {draft.lines.map((l, i) => (
              <View key={i} className="py-2.5" style={{ borderTopWidth: 1, borderTopColor: colors.border }}>
                <View className="flex-row items-center">
                  <Text className="text-sm font-semibold flex-1" style={{ color: colors.text }} selectable>{l.name}</Text>
                  <CopyBtn k={`n${i}`} value={l.name} />
                </View>
                <View className={wide ? "flex-row items-center mt-1.5 gap-5" : "mt-1 gap-1"}>
                  <View className="flex-row items-center">
                    <Text className="text-xs" style={{ color: colors.textMuted }}>{t("pay.draftQty")} </Text>
                    <Text className="text-xs font-semibold" style={{ color: colors.text }}>{qtyText(l.quantity)} {l.unit}</Text>
                    <CopyBtn k={`q${i}`} value={qtyText(l.quantity)} />
                  </View>
                  <View className="flex-row items-center">
                    <Text className="text-xs" style={{ color: colors.textMuted }}>{t("pay.draftUnitPrice")} </Text>
                    <Text className="text-xs font-semibold" style={{ color: colors.text }}>{money(l.unitPrice)}</Text>
                    <CopyBtn k={`p${i}`} value={plain(l.unitPrice)} />
                  </View>
                  <Text className="text-xs" style={{ color: colors.textMuted }}>
                    {t("pay.draftVat")} %{l.vatRate} · {t("pay.draftLineTotal")} <Text style={{ color: colors.text, fontWeight: "600" }}>{money(l.gross)}</Text>
                  </Text>
                </View>
              </View>
            ))}
          </View>

          {/* Toplamlar: portaldaki toplamla karsilastirmak icin */}
          <View className="rounded-xl p-3 mb-3" style={{ backgroundColor: colors.bg }}>
            {[
              [t("pay.draftNet"), draft.totals.net],
              [t("pay.draftVatTotal"), draft.totals.vat],
            ].map(([label, v]) => (
              <View key={String(label)} className="flex-row justify-between mb-1">
                <Text className="text-xs" style={{ color: colors.textSecondary }}>{label}</Text>
                <Text className="text-xs" style={{ color: colors.text }}>{money(v as number)}</Text>
              </View>
            ))}
            <View className="flex-row justify-between mt-1">
              <Text className="text-sm font-bold" style={{ color: colors.text }}>{t("pay.draftGross")}</Text>
              <Text className="text-sm font-bold" style={{ color: colors.text }}>{money(draft.totals.gross)}</Text>
            </View>
          </View>

          {/* Aciklama */}
          <View className="flex-row items-center mb-2">
            <Text className="text-xs w-28" style={{ color: colors.textMuted }}>{t("pay.draftNote")}</Text>
            <Text className="text-xs flex-1" style={{ color: colors.text }} selectable>{draft.note}</Text>
            <CopyBtn k="note" value={draft.note} />
          </View>
          <Text className="text-[11px]" style={{ color: colors.textMuted, lineHeight: 16 }}>{t("pay.draftDisclaimer")}</Text>
        </ScrollView>
      ) : null}

      {/* Eylemler */}
      <View className={wide ? "flex-row gap-2 mt-4" : "gap-2 mt-4"}>
        <TouchableOpacity
          className={`${wide ? "flex-1 " : ""}h-11 rounded-xl flex-row items-center justify-center`}
          style={{ backgroundColor: colors.primary + "18" }}
          onPress={() => Linking.openURL(GIB_EARSIV_PORTAL_URL)}
          accessibilityRole="link"
        >
          <Ionicons name="open-outline" size={15} color={colors.primary} />
          <Text className="text-sm font-semibold ml-1.5" style={{ color: colors.primary }}>{t("pay.draftOpenPortal")}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          className={`${wide ? "flex-1 " : ""}h-11 rounded-xl flex-row items-center justify-center`}
          style={{ backgroundColor: colors.primary }}
          onPress={onDone}
          accessibilityRole="button"
        >
          <Ionicons name="create-outline" size={15} color="white" />
          <Text className="text-sm font-semibold ml-1.5" style={{ color: "white" }}>{t("pay.draftDone")}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
