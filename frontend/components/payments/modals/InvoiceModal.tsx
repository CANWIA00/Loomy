import { useEffect, useState } from "react";
import { View, Text, TextInput, TouchableOpacity, Modal, ActivityIndicator, ScrollView } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../../contexts/ThemeContext";
import { useLanguage } from "../../../contexts/LanguageContext";
import { usePayments } from "../PaymentsContext";
import InvoiceDraftView from "./InvoiceDraftView";

const pad = (n: number) => String(n).padStart(2, "0");
const todayTr = () => {
  const d = new Date();
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
};
/** Yazarken GG/AA/YYYY bicimi */
const formatDateInput = (text: string) => {
  const digits = text.replace(/\D/g, "").slice(0, 8);
  if (digits.length > 4) return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
  if (digits.length > 2) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return digits;
};

/**
 * Satis faturasi: tek servis ya da toplu secim icin fatura no (istege bagli) ve tarihi.
 * Faturalanmis tek serviste bilgiler duzeltilebilir ya da fatura geri alinabilir.
 */
export default function InvoiceModal() {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const { invoiceTarget, closeInvoice, saveInvoice, revertInvoice, formatAmount } = usePayments();
  const list = invoiceTarget || [];
  const single = list.length === 1 ? list[0] : null;
  const already = !!single?.invoiced;
  const [no, setNo] = useState("");
  const [date, setDate] = useState(todayTr());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [confirmRevert, setConfirmRevert] = useState(false);
  // form: fatura no/tarih | draft: GIB portali icin hazir bilgi
  const [mode, setMode] = useState<"form" | "draft">("form");

  useEffect(() => {
    if (!invoiceTarget) return;
    setNo(single?.invoiceNo || "");
    setDate(single?.invoiceDate || todayTr());
    setError("");
    setSaving(false);
    setConfirmRevert(false);
    setMode("form");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoiceTarget]);

  const total = list.reduce((a, r) => a + (r.amount || 0), 0);
  const customers = Array.from(new Set(list.map((r) => r.customer)));

  const run = async (fn: () => Promise<string | null>) => {
    setSaving(true);
    setError("");
    const err = await fn();
    setSaving(false);
    if (err) setError(err);
  };

  const input = { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text };

  return (
    <Modal visible={!!invoiceTarget} transparent animationType="fade" onRequestClose={closeInvoice}>
      <TouchableOpacity className="flex-1 justify-center items-center bg-black/55 px-4" activeOpacity={1} onPress={closeInvoice}>
        <TouchableOpacity activeOpacity={1} className={`w-full ${mode === "draft" ? "max-w-2xl" : "max-w-md"} rounded-2xl p-5`} style={{ backgroundColor: colors.bgCard, maxHeight: "92%" }}>
          {mode === "draft" ? (
            <InvoiceDraftView ids={list.map((r) => r.id)} onBack={() => setMode("form")} onClose={closeInvoice} onDone={() => setMode("form")} />
          ) : (
          <>
          <View className="flex-row items-center mb-3">
            <View className="w-9 h-9 rounded-xl items-center justify-center" style={{ backgroundColor: colors.primary + "1F" }}>
              <Ionicons name="receipt-outline" size={18} color={colors.primary} />
            </View>
            <Text className="text-base font-bold ml-3 flex-1" style={{ color: colors.text }}>
              {list.length > 1 ? t("pay.invBulkTitle", { n: String(list.length) }) : already ? t("pay.invEditTitle") : t("pay.invTitle")}
            </Text>
            <TouchableOpacity onPress={closeInvoice} accessibilityLabel={t("common.close")}>
              <Ionicons name="close" size={22} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          {/* Hangi servis(ler) */}
          <View className="rounded-xl p-3 mb-4" style={{ backgroundColor: colors.bg }}>
            {single ? (
              <>
                <Text className="text-sm font-semibold" style={{ color: colors.text }} numberOfLines={1}>{single.customer}</Text>
                <Text className="text-xs mt-0.5" style={{ color: colors.textSecondary }} numberOfLines={1}>
                  {[single.serviceType, single.tarih].filter(Boolean).join(" · ")}
                </Text>
              </>
            ) : (
              <ScrollView style={{ maxHeight: 90 }}>
                <Text className="text-xs" style={{ color: colors.textSecondary }}>{customers.join(", ")}</Text>
              </ScrollView>
            )}
            <Text className="text-sm font-bold mt-1.5" style={{ color: colors.text }}>{formatAmount(total)}</Text>
          </View>

          {/* 1. adim: faturayi GIB portalinda kesmek icin hazir bilgi */}
          {!already ? (
            <TouchableOpacity
              className="flex-row items-center rounded-xl px-3 py-3 mb-4"
              style={{ borderWidth: 1, borderColor: colors.primary + "55", backgroundColor: colors.primary + "0D" }}
              onPress={() => setMode("draft")}
              accessibilityRole="button"
            >
              <Ionicons name="document-text-outline" size={18} color={colors.primary} />
              <View className="flex-1 ml-2.5">
                <Text className="text-sm font-semibold" style={{ color: colors.primary }}>{t("pay.draftOpen")}</Text>
                <Text className="text-[11px] mt-0.5" style={{ color: colors.textSecondary }}>{t("pay.draftOpenSub")}</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.primary} />
            </TouchableOpacity>
          ) : null}

          <Text className="text-xs font-semibold mb-1" style={{ color: colors.textSecondary }}>{t("pay.invNo")}</Text>
          <TextInput
            className="h-11 border rounded-lg px-3 text-sm"
            style={input}
            placeholder={t("pay.invNoHint")}
            placeholderTextColor={colors.textMuted}
            value={no}
            onChangeText={setNo}
            maxLength={50}
            autoCapitalize="characters"
          />

          <Text className="text-xs font-semibold mb-1 mt-3" style={{ color: colors.textSecondary }}>{t("pay.invDate")}</Text>
          <View className="flex-row gap-2">
            <TextInput
              className="flex-1 h-11 border rounded-lg px-3 text-sm"
              style={input}
              placeholder="GG/AA/YYYY"
              placeholderTextColor={colors.textMuted}
              value={date}
              onChangeText={(v) => setDate(formatDateInput(v))}
              keyboardType="number-pad"
              maxLength={10}
            />
            <TouchableOpacity className="h-11 px-3 rounded-lg items-center justify-center" style={{ backgroundColor: colors.primary + "15" }} onPress={() => setDate(todayTr())}>
              <Text className="text-xs font-semibold" style={{ color: colors.primary }}>{t("sch.today")}</Text>
            </TouchableOpacity>
          </View>

          {/* Uygulama fatura kesmez: yalnizca takip (yanlis beklenti olusmasin) */}
          <View className="flex-row items-start mt-3">
            <Ionicons name="information-circle-outline" size={14} color={colors.textMuted} style={{ marginTop: 1 }} />
            <Text className="text-[11px] ml-1.5 flex-1" style={{ color: colors.textMuted, lineHeight: 16 }}>{t("pay.invNote")}</Text>
          </View>

          {error ? <Text className="text-xs mt-3" style={{ color: colors.danger }}>{error}</Text> : null}

          <TouchableOpacity
            className="h-11 rounded-xl items-center justify-center flex-row mt-5"
            style={{ backgroundColor: colors.primary, opacity: saving ? 0.7 : 1 }}
            disabled={saving}
            onPress={() => run(() => saveInvoice(no, date))}
            accessibilityRole="button"
          >
            {saving ? <ActivityIndicator size="small" color="white" /> : (
              <>
                <Ionicons name="checkmark" size={16} color="white" />
                <Text className="text-sm font-semibold ml-1.5" style={{ color: "white" }}>
                  {already ? t("pay.invSaveChanges") : t("pay.invSave")}
                </Text>
              </>
            )}
          </TouchableOpacity>

          {/* Geri alma: kucuk ve onayli (yanlislikla basilmasin) */}
          {already ? (
            confirmRevert ? (
              <View className="flex-row items-center justify-center mt-3 gap-3">
                <Text className="text-xs" style={{ color: colors.textSecondary }}>{t("pay.invRevertAsk")}</Text>
                <TouchableOpacity onPress={() => run(revertInvoice)} disabled={saving}>
                  <Text className="text-xs font-bold" style={{ color: colors.danger }}>{t("pay.invRevertYes")}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setConfirmRevert(false)}>
                  <Text className="text-xs font-semibold" style={{ color: colors.textSecondary }}>{t("common.cancel")}</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity className="self-center flex-row items-center mt-3 px-2 py-1" onPress={() => setConfirmRevert(true)}>
                <Ionicons name="arrow-undo-outline" size={13} color={colors.danger} />
                <Text className="text-xs font-medium ml-1" style={{ color: colors.danger }}>{t("pay.invRevert")}</Text>
              </TouchableOpacity>
            )
          ) : null}
          </>
          )}
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}
