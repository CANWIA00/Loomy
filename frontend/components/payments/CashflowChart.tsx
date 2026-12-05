import { useState } from "react";
import { View, Text, TouchableOpacity } from "react-native";
import Svg, { Rect, Line, Polyline, Circle, Text as SvgText } from "react-native-svg";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../contexts/ThemeContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { usePayments } from "./PaymentsContext";
import type { FinanceData } from "./useFinanceData";

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const H = 200;
const PAD_L = 8;
const PAD_B = 22;
const PAD_T = 10;

/**
 * Nakit akisi: her donem icin tahsilat ve gider sutunlari, ustunde net (tahsilat - gider) cizgisi.
 * Stok degeri bilerek yok: stok anlik durumdur, akis degil (eski grafik ikisini karistiriyordu).
 * Sutuna dokununca o donemin rakamlari yazilir.
 */
export default function CashflowChart({ data }: { data: FinanceData }) {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const { formatAmount } = usePayments();
  const [w, setW] = useState(0);
  const [sel, setSel] = useState<number | null>(null);
  const c = data.chart;

  const label = (p: string) => {
    if (!c) return "";
    if (c.kind === "daily") return String(Number(p.slice(8, 10)));
    return t(`month.${MONTHS[Number(p.slice(5, 7)) - 1]}`).slice(0, 3);
  };

  const n = c?.periods.length || 0;
  const net = c ? c.received.map((r, i) => r - c.expense[i]) : [];
  const maxV = c ? Math.max(1, ...c.received, ...c.expense) : 1;
  const minNet = Math.min(0, ...net);
  const range = maxV - minNet || 1;
  const plotH = H - PAD_B - PAD_T;
  const y = (v: number) => PAD_T + ((maxV - v) / range) * plotH;
  const slot = n ? (w - PAD_L * 2) / n : 0;
  const barW = Math.max(2, Math.min(18, slot * 0.32));
  const empty = !c || (c.received.every((v) => !v) && c.expense.every((v) => !v));
  const labelEvery = c?.kind === "daily" && n > 12 ? 5 : 1;
  const i = sel != null && sel < n ? sel : null;

  return (
    <View className="rounded-2xl border p-4" style={{ backgroundColor: colors.bgCard2, borderColor: colors.borderAlt }}>
      <View className="flex-row items-center mb-1">
        <Ionicons name="bar-chart-outline" size={17} color={colors.primary} />
        <Text className="text-[15px] font-semibold ml-2 flex-1" style={{ color: colors.text }}>{t("pay.cashflowTitle")}</Text>
      </View>
      {/* Lejant ya da secili donemin rakamlari */}
      <View className="flex-row flex-wrap items-center gap-x-4 gap-y-1 mb-2 min-h-[20px]">
        {i != null && c ? (
          <>
            <Text className="text-xs font-semibold" style={{ color: colors.text }}>
              {c.kind === "daily" ? `${label(c.periods[i])} ${t(`month.${MONTHS[Number(c.periods[i].slice(5, 7)) - 1]}`)}` : t(`month.${MONTHS[Number(c.periods[i].slice(5, 7)) - 1]}`)}
            </Text>
            <Text className="text-xs" style={{ color: colors.success }}>{t("pay.kpiReceived")}: {formatAmount(c.received[i])}</Text>
            <Text className="text-xs" style={{ color: colors.danger }}>{t("pay.kpiExpense")}: {formatAmount(c.expense[i])}</Text>
            <Text className="text-xs font-semibold" style={{ color: net[i] < 0 ? colors.danger : colors.primary }}>
              {t("pay.kpiNet")}: {net[i] < 0 ? "−" : ""}{formatAmount(Math.abs(net[i]))}
            </Text>
          </>
        ) : (
          [
            { color: colors.success, text: t("pay.kpiReceived") },
            { color: colors.danger, text: t("pay.kpiExpense") },
            { color: colors.primary, text: t("pay.kpiNet"), line: true },
          ].map((l) => (
            <View key={l.text} className="flex-row items-center">
              <View style={{ width: l.line ? 14 : 9, height: l.line ? 2 : 9, borderRadius: 2, backgroundColor: l.color, marginRight: 5 }} />
              <Text className="text-xs" style={{ color: colors.textSecondary }}>{l.text}</Text>
            </View>
          ))
        )}
      </View>

      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: H }}>
        {data.loading && !c ? (
          <View className="flex-1 items-center justify-center"><Text style={{ color: colors.textMuted }}>…</Text></View>
        ) : empty ? (
          <View className="flex-1 items-center justify-center">
            <Ionicons name="bar-chart-outline" size={28} color={colors.textMuted} />
            <Text className="text-xs mt-2" style={{ color: colors.textSecondary }}>{t("pay.chartEmpty")}</Text>
          </View>
        ) : w > 0 && c ? (
          <>
            <Svg width={w} height={H}>
              {/* sifir cizgisi */}
              <Line x1={PAD_L} x2={w - PAD_L} y1={y(0)} y2={y(0)} stroke={colors.border} strokeWidth={1} />
              {c.periods.map((p, k) => {
                const cx = PAD_L + slot * k + slot / 2;
                return (
                  <SvgGroupBars
                    key={p}
                    cx={cx}
                    barW={barW}
                    yZero={y(0)}
                    yR={y(c.received[k])}
                    yE={y(c.expense[k])}
                    colorR={colors.success}
                    colorE={colors.danger}
                    faded={i != null && i !== k}
                  />
                );
              })}
              <Polyline
                points={net.map((v, k) => `${PAD_L + slot * k + slot / 2},${y(v)}`).join(" ")}
                fill="none"
                stroke={colors.primary}
                strokeWidth={2}
              />
              {c.kind === "monthly" ? net.map((v, k) => <Circle key={k} cx={PAD_L + slot * k + slot / 2} cy={y(v)} r={2.5} fill={colors.primary} />) : null}
              {c.periods.map((p, k) =>
                k % labelEvery === 0 || k === n - 1 ? (
                  <SvgText key={`l${p}`} x={PAD_L + slot * k + slot / 2} y={H - 6} fontSize={10} fill={colors.textSecondary} textAnchor="middle">
                    {label(p)}
                  </SvgText>
                ) : null
              )}
            </Svg>
            {/* Dokunma alanlari: her donem icin seffaf sutun */}
            <View style={{ position: "absolute", left: PAD_L, top: 0, right: PAD_L, bottom: 0, flexDirection: "row" }}>
              {c.periods.map((p, k) => (
                <TouchableOpacity key={p} style={{ flex: 1 }} onPress={() => setSel(sel === k ? null : k)} activeOpacity={1} />
              ))}
            </View>
          </>
        ) : null}
      </View>
      {c?.partial ? (
        <Text className="text-[11px] mt-2" style={{ color: colors.textMuted }}>{t("pay.chartPartial")}</Text>
      ) : null}
    </View>
  );
}

function SvgGroupBars(p: { cx: number; barW: number; yZero: number; yR: number; yE: number; colorR: string; colorE: string; faded: boolean }) {
  const o = p.faded ? 0.35 : 1;
  return (
    <>
      <Rect x={p.cx - p.barW - 1} y={p.yR} width={p.barW} height={Math.max(0, p.yZero - p.yR)} rx={2} fill={p.colorR} opacity={o} />
      <Rect x={p.cx + 1} y={p.yE} width={p.barW} height={Math.max(0, p.yZero - p.yE)} rx={2} fill={p.colorE} opacity={o} />
    </>
  );
}
