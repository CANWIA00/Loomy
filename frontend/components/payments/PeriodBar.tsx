import { useState } from "react";
import { View, Text, TouchableOpacity, ScrollView, Modal } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../contexts/ThemeContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { monthKey, type FinancePeriod } from "./types";

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

export const periodLabel = (p: FinancePeriod, t: (k: string) => string) => {
  if (p.kind === "all") return t("pay.periodAllTime");
  if (p.kind === "year") return p.value;
  const [y, m] = p.value.split("-");
  return `${t(`month.${MONTHS[Number(m) - 1]}`)} ${y}`;
};

/**
 * Finans sayfasinin tek donem secimi (ozet, grafik ve liste ayni doneme gore).
 * Hazir secenekler + "Ozel": yil ve ay secimi.
 */
export default function PeriodBar({ period, onChange, availablePeriods, compact }: {
  period: FinancePeriod;
  onChange: (p: FinancePeriod) => void;
  availablePeriods: string[];
  compact: boolean;
}) {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const [customOpen, setCustomOpen] = useState(false);
  const now = new Date();
  const thisMonth = monthKey(now);
  const lastMonth = monthKey(new Date(now.getFullYear(), now.getMonth() - 1, 1));
  const thisYear = String(now.getFullYear());

  const presets: { key: string; label: string; p: FinancePeriod }[] = [
    { key: "tm", label: t("pay.thisMonth"), p: { kind: "month", value: thisMonth } },
    { key: "lm", label: t("pay.lastMonth"), p: { kind: "month", value: lastMonth } },
    { key: "ty", label: t("pay.thisYear"), p: { kind: "year", value: thisYear } },
    { key: "all", label: t("pay.periodAllTime"), p: { kind: "all" } },
  ];
  const same = (a: FinancePeriod, b: FinancePeriod) => a.kind === b.kind && (a.kind === "all" || (a as any).value === (b as any).value);
  const isPreset = presets.some((x) => same(x.p, period));

  // Ozel secim: veri olan yillar + bu yil
  const years = Array.from(new Set([thisYear, ...availablePeriods.map((p) => p.slice(0, 4))])).filter((y) => y <= thisYear).sort().reverse();
  const [pickYear, setPickYear] = useState(period.kind === "all" ? thisYear : period.value.slice(0, 4));

  const chip = (label: string, active: boolean, onPress: () => void, icon?: any) => (
    <TouchableOpacity
      key={label}
      className="flex-row items-center h-9 px-3.5 rounded-lg"
      style={{ backgroundColor: active ? colors.primary : colors.bgCard, borderWidth: active ? 0 : 1, borderColor: colors.border }}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
    >
      {icon ? <Ionicons name={icon} size={14} color={active ? "white" : colors.textSecondary} style={{ marginRight: 6 }} /> : null}
      <Text className="text-xs font-semibold" style={{ color: active ? "white" : colors.textSecondary }}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <View className={compact ? "mb-4" : "flex-row items-center mb-5"}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={compact ? undefined : { flexGrow: 0 }}>
        {presets.map((x) => chip(x.label, same(x.p, period), () => onChange(x.p)))}
        {chip(isPreset ? t("pay.periodCustom") : periodLabel(period, t), !isPreset, () => setCustomOpen(true), "calendar-outline")}
      </ScrollView>
      {!compact ? (
        <Text className="ml-auto text-base font-semibold" style={{ color: colors.text }}>{periodLabel(period, t)}</Text>
      ) : null}

      <Modal visible={customOpen} transparent animationType="fade" onRequestClose={() => setCustomOpen(false)}>
        <TouchableOpacity className="flex-1 justify-center items-center bg-black/50 px-4" activeOpacity={1} onPress={() => setCustomOpen(false)}>
          <TouchableOpacity activeOpacity={1} className="w-full max-w-sm rounded-2xl p-4" style={{ backgroundColor: colors.bgCard }}>
            <Text className="text-base font-bold mb-3" style={{ color: colors.text }}>{t("pay.periodCustomTitle")}</Text>
            <Text className="text-xs font-semibold mb-2" style={{ color: colors.textSecondary }}>{t("common.year")}</Text>
            <View className="flex-row flex-wrap gap-2 mb-4">
              {years.map((y) => chip(y, pickYear === y, () => setPickYear(y)))}
            </View>
            <Text className="text-xs font-semibold mb-2" style={{ color: colors.textSecondary }}>{t("common.month")}</Text>
            <View className="flex-row flex-wrap gap-2">
              {chip(t("pay.wholeYear"), false, () => {
                onChange({ kind: "year", value: pickYear });
                setCustomOpen(false);
              })}
              {MONTHS.map((m, i) => {
                const key = `${pickYear}-${String(i + 1).padStart(2, "0")}`;
                const future = key > thisMonth;
                return (
                  <TouchableOpacity
                    key={m}
                    disabled={future}
                    className="h-9 px-3 rounded-lg items-center justify-center"
                    style={{
                      width: "30%",
                      backgroundColor: period.kind === "month" && period.value === key ? colors.primary : colors.bg,
                      opacity: future ? 0.35 : 1,
                    }}
                    onPress={() => {
                      onChange({ kind: "month", value: key });
                      setCustomOpen(false);
                    }}
                  >
                    <Text className="text-xs font-medium" style={{ color: period.kind === "month" && period.value === key ? "white" : colors.text }}>
                      {t(`month.${m}`)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}
