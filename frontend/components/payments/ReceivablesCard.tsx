import { View, Text, TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useTheme } from "../../contexts/ThemeContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { usePayments } from "./PaymentsContext";
import { formatMoney } from "../stock/format";
import type { FinanceData } from "./useFinanceData";
import type { AgeFilter } from "./types";

/**
 * Alacak takibi: yasa gore uc kutu (0-30 / 31-60 / 60+ gun) ve en cok borclu musteriler.
 * Kutuya ya da musteriye tiklayinca liste o alacaklara suzulur. Altta eldeki stok degeri.
 */
export default function ReceivablesCard({ data }: { data: FinanceData }) {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const router = useRouter();
  const { formatAmount, setStatusFilter, setAgeFilter, setSearchQuery, focusList, ageFilter, setPeriod, setInvoiceFilter } = usePayments();
  const r = data.receivables;

  const show = (f: Exclude<AgeFilter, null>, search = "") => {
    setStatusFilter("bekliyor");
    setAgeFilter(f);
    setSearchQuery(search);
    focusList();
  };

  const bucketColor = (k: string) => (k === "60+" ? colors.danger : k === "31-60" ? colors.warning : colors.textSecondary);
  const bucketLabel = (k: string) => (k === "0-30" ? t("pay.age0") : k === "31-60" ? t("pay.age31") : t("pay.age60"));

  return (
    <View className="rounded-2xl border p-4" style={{ backgroundColor: colors.bgCard2, borderColor: colors.borderAlt }}>
      <View className="flex-row items-center mb-3">
        <Ionicons name="hourglass-outline" size={17} color={colors.warning} />
        <Text className="text-[15px] font-semibold ml-2 flex-1" style={{ color: colors.text }}>{t("pay.receivablesTitle")}</Text>
        <Text className="text-xs" style={{ color: colors.textSecondary }}>{t("pay.receivablesAllTime")}</Text>
      </View>

      {/* Yas kutulari */}
      <View className="flex-row gap-2">
        {(r?.buckets || [{ key: "0-30", count: 0, amount: 0 }, { key: "31-60", count: 0, amount: 0 }, { key: "60+", count: 0, amount: 0 }]).map((b) => {
          const c = bucketColor(b.key);
          const active = ageFilter === b.key;
          return (
            <TouchableOpacity
              key={b.key}
              className="flex-1 rounded-xl p-3 border"
              style={{ backgroundColor: active ? c + "1A" : colors.bg, borderColor: active ? c : colors.border }}
              onPress={() => show(b.key as Exclude<AgeFilter, null>)}
              disabled={!b.count}
              accessibilityRole="button"
            >
              <Text className="text-[11px] font-semibold" style={{ color: c }} numberOfLines={1}>{bucketLabel(b.key)}</Text>
              <Text className="text-base font-bold mt-1" style={{ color: b.amount ? colors.text : colors.textMuted }} numberOfLines={1} adjustsFontSizeToFit>
                {formatAmount(b.amount)}
              </Text>
              <Text className="text-[11px]" style={{ color: colors.textSecondary }}>{t("pay.nServices", { n: String(b.count) })}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* En cok borclu musteriler */}
      <Text className="text-xs font-semibold mt-4 mb-1.5" style={{ color: colors.textSecondary }}>{t("pay.topDebtors")}</Text>
      {!r || r.topCustomers.length === 0 ? (
        <Text className="text-xs py-2" style={{ color: colors.textMuted }}>{t("pay.noReceivables")}</Text>
      ) : (
        r.topCustomers.map((c, i) => (
          <TouchableOpacity
            key={`${c.customerId || c.customer}-${i}`}
            className="flex-row items-center py-2"
            style={i ? { borderTopWidth: 1, borderTopColor: colors.border } : undefined}
            onPress={() => show("any", c.customer)}
            accessibilityRole="button"
          >
            <View className="flex-1 pr-2">
              <Text className="text-sm font-medium" style={{ color: colors.text }} numberOfLines={1}>{c.customer}</Text>
              <Text className="text-[11px]" style={{ color: c.oldestDays > 60 ? colors.danger : colors.textSecondary }}>
                {t("pay.debtorSub", { n: String(c.count), d: String(c.oldestDays) })}
              </Text>
            </View>
            <Text className="text-sm font-semibold" style={{ color: colors.text }}>{formatAmount(c.amount)}</Text>
            <Ionicons name="chevron-forward" size={14} color={colors.textMuted} style={{ marginLeft: 6 }} />
          </TouchableOpacity>
        ))
      )}

      {/* Fatura takibi: faturasi kesilmemis servisler (odenmis olsa da), tum donemler */}
      {r?.unbilled ? (
        <TouchableOpacity
          className="flex-row items-center rounded-xl px-3 py-2.5 mt-4"
          style={{ backgroundColor: r.unbilled.count ? colors.primary + "12" : colors.bg }}
          disabled={!r.unbilled.count}
          onPress={() => {
            setPeriod({ kind: "all" });
            setStatusFilter("all");
            setSearchQuery("");
            setInvoiceFilter("faturalanmadi");
            focusList();
          }}
          accessibilityRole="button"
        >
          <Ionicons name="receipt-outline" size={16} color={colors.primary} />
          <View className="flex-1 ml-2">
            <Text className="text-xs font-semibold" style={{ color: colors.text }}>{t("pay.unbilledTitle")}</Text>
            <Text className="text-[11px]" style={{ color: r.unbilled.oldestDays > 30 ? colors.danger : colors.textSecondary }}>
              {r.unbilled.count ? t("pay.unbilledSub", { n: String(r.unbilled.count), d: String(r.unbilled.oldestDays) }) : t("pay.unbilledNone")}
            </Text>
          </View>
          {r.unbilled.count ? <Text className="text-sm font-semibold" style={{ color: colors.text }}>{formatAmount(r.unbilled.amount)}</Text> : null}
          {r.unbilled.count ? <Ionicons name="chevron-forward" size={14} color={colors.textMuted} style={{ marginLeft: 6 }} /> : null}
        </TouchableOpacity>
      ) : null}

      {/* Eldeki stok degeri: anlik durum (akis degil), hesaplara karismaz */}
      <TouchableOpacity
        className="flex-row items-center rounded-xl px-3 py-2.5 mt-2"
        style={{ backgroundColor: colors.bg }}
        onPress={() => router.push("/stock")}
        accessibilityRole="link"
      >
        <Ionicons name="cube-outline" size={16} color={colors.teal} />
        <Text className="text-xs ml-2 flex-1" style={{ color: colors.textSecondary }}>{t("pay.stockValue")}</Text>
        <Text className="text-sm font-semibold" style={{ color: colors.text }}>{data.stockTry != null
            ? formatAmount(data.stockTry)
            : Object.entries(data.overview?.stockByCurrency || {}).filter(([, v]) => v).map(([c, v]) => formatMoney(v, c)).join(" + ") || "—"}</Text>
        <Ionicons name="chevron-forward" size={14} color={colors.textMuted} style={{ marginLeft: 6 }} />
      </TouchableOpacity>
    </View>
  );
}
