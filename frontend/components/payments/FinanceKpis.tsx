import { useState } from "react";
import { View, Text, TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../contexts/ThemeContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { formatMoney } from "../stock/format";
import { usePayments } from "./PaymentsContext";
import type { FinanceData } from "./useFinanceData";

/**
 * Dort ozet kart (secili donem):
 * - Tahsilat: donemdeki servislerden odendi isaretlenenler
 * - Alacak: su an acik tum alacaklar (donemden bagimsiz), 30+ gun olani ayrica
 * - Gider: donemdeki alis faturalari
 * - Net nakit: tahsilat - gider (kasaya giren net para)
 * Eski "Genel finansal durum" (stok + alacak dahil toplam) ve "Tahmini kasa" yaniltici oldugu icin yok.
 */
export default function FinanceKpis({ data, columns }: { data: FinanceData; columns: 2 | 4 }) {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const { formatAmount, setStatusFilter, setAgeFilter, focusList } = usePayments();
  const [infoOpen, setInfoOpen] = useState(false);

  const o = data.overview;
  const r = data.receivables;
  const paid = o?.paidTotal || 0;
  const late = r ? r.buckets.filter((b) => b.key !== "0-30").reduce((a, b) => a + b.amount, 0) : 0;
  const net = data.expenseTry != null ? paid - data.expenseTry : null;
  const expenseText = data.expenseTry != null
    ? formatAmount(data.expenseTry)
    : o ? Object.entries(o.expenseByCurrency || {}).filter(([, v]) => v).map(([c, v]) => formatMoney(v, c)).join(" + ") || formatAmount(0) : "—";

  const card = (p: {
    key: string; icon: any; color: string; label: string; value: string; sub: string; subColor?: string; valueColor?: string; onPress?: () => void;
  }) => (
    <TouchableOpacity
      key={p.key}
      disabled={!p.onPress}
      onPress={p.onPress}
      activeOpacity={0.75}
      className="rounded-2xl border p-4"
      style={{ backgroundColor: colors.bgCard2, borderColor: colors.borderAlt, flexBasis: columns === 4 ? "23%" : "47%", flexGrow: 1 }}
      accessibilityRole={p.onPress ? "button" : undefined}
    >
      <View className="flex-row items-center">
        <View className="w-7 h-7 rounded-lg items-center justify-center" style={{ backgroundColor: p.color + "1F" }}>
          <Ionicons name={p.icon} size={15} color={p.color} />
        </View>
        <Text className="text-xs font-semibold ml-2 flex-1" style={{ color: colors.textSecondary }} numberOfLines={1}>{p.label}</Text>
        {p.onPress ? <Ionicons name="chevron-forward" size={14} color={colors.textMuted} /> : null}
      </View>
      <Text className={`${columns === 4 ? "text-2xl" : "text-xl"} font-bold mt-2.5`} style={{ color: p.valueColor || colors.text }} numberOfLines={1} adjustsFontSizeToFit>
        {data.loading && !o ? "…" : p.value}
      </Text>
      <Text className="text-xs mt-1" style={{ color: p.subColor || colors.textSecondary }} numberOfLines={2}>{p.sub}</Text>
    </TouchableOpacity>
  );

  return (
    <View className="mb-4">
      <View className="flex-row flex-wrap gap-3">
        {card({
          key: "paid", icon: "cash-outline", color: colors.success, label: t("pay.kpiReceived"),
          value: formatAmount(paid), sub: t("pay.kpiReceivedSub", { n: String(o?.paidCount || 0) }),
        })}
        {card({
          key: "recv", icon: "hourglass-outline", color: colors.warning, label: t("pay.kpiReceivable"),
          value: formatAmount(r?.total || 0),
          sub: late > 0 ? t("pay.kpiReceivableLate", { amount: formatAmount(late) }) : t("pay.kpiReceivableSub", { n: String(r?.count || 0) }),
          subColor: late > 0 ? colors.danger : undefined,
          // Tum acik alacaklari listede goster
          onPress: () => {
            setStatusFilter("bekliyor");
            setAgeFilter("any");
            focusList();
          },
        })}
        {card({
          key: "exp", icon: "receipt-outline", color: colors.danger, label: t("pay.kpiExpense"),
          value: expenseText, sub: t("pay.kpiExpenseSub"),
        })}
        {card({
          key: "net", icon: "trending-up-outline", color: colors.primary, label: t("pay.kpiNet"),
          value: net != null ? `${net < 0 ? "−" : ""}${formatAmount(Math.abs(net))}` : "—",
          valueColor: net != null ? (net < 0 ? colors.danger : colors.success) : undefined,
          sub: t("pay.kpiNetSub"),
        })}
      </View>

      {/* Hesaplama notu: tek bir "i" altinda (sayfada kucuk not kalabaligi yerine) */}
      <TouchableOpacity className="flex-row items-center self-start mt-2.5" onPress={() => setInfoOpen((v) => !v)} accessibilityRole="button">
        <Ionicons name="information-circle-outline" size={14} color={colors.textMuted} />
        <Text className="text-xs ml-1" style={{ color: colors.textMuted }}>{t("pay.kpiInfoToggle")}</Text>
      </TouchableOpacity>
      {infoOpen ? (
        <View className="rounded-xl p-3 mt-2" style={{ backgroundColor: colors.bgCard2 }}>
          <Text className="text-xs" style={{ color: colors.textSecondary, lineHeight: 18 }}>{t("pay.kpiInfo")}</Text>
        </View>
      ) : null}
    </View>
  );
}
