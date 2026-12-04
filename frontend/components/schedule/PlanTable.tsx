import { View, Text, TouchableOpacity, ScrollView } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { Appointment } from "../../apiclient/appointments";
import { useTheme } from "../../contexts/ThemeContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { strToDate, formatIsoDate, durationToMs, parseSaat } from "../../utils/date";
import { useSchedule } from "./ScheduleContext";
import PlanList from "./PlanList";

const pad = (n: number) => String(n).padStart(2, "0");
const endOf = (a: Appointment) => {
  const { h, m } = parseSaat(a.startTime);
  const e = h * 60 + m + Math.round(durationToMs(a.duration) / 60000);
  return `${pad(Math.floor(e / 60))}:${pad(e % 60)}`;
};

/**
 * Masaustu/tablet liste gorunumu: takvimde ust uste binen, birbirine yakin isler
 * zor okunur; burada tum ekiplerin isleri saat sirasiyla tek tabloda, gun gun.
 * Takvimle ayni aralik ve ekip filtresi.
 */
export default function PlanTable() {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const { filteredAppointments, teams, visibleRange, calendarMode, todayStr, openDetail } = useSchedule();

  // Ekip yokken telefondaki liste ayni "Henuz ekip yok" yonlendirmesini gosteriyor
  if (teams.length === 0) return <PlanList />;

  const items = filteredAppointments
    .filter((a) => a.tarih >= visibleRange.from && a.tarih <= visibleRange.to)
    .sort((a, b) => (a.tarih !== b.tarih ? a.tarih.localeCompare(b.tarih) : a.startTime.localeCompare(b.startTime)));

  const days = [t("day.sunday"), t("day.monday"), t("day.tuesday"), t("day.wednesday"), t("day.thursday"), t("day.friday"), t("day.saturday")];
  const groups: { day: string; items: Appointment[] }[] = [];
  items.forEach((a) => {
    const last = groups[groups.length - 1];
    if (last && last.day === a.tarih) last.items.push(a);
    else groups.push({ day: a.tarih, items: [a] });
  });

  const emptyText =
    calendarMode === "day" ? t("sch.noPlanDay") : calendarMode === "3days" ? t("sch.noPlan3Days") : calendarMode === "week" ? t("sch.noPlanWeek") : t("sch.noPlanMonth");

  const head = (label: string, className: string) => (
    <Text className={`text-xs font-semibold ${className}`} style={{ color: colors.textSecondary }}>{label}</Text>
  );

  return (
    <View className="rounded-2xl border overflow-hidden" style={{ backgroundColor: colors.bgCard2, borderColor: colors.borderAlt }}>
      <View className="flex-row items-center px-4 py-2.5 border-b" style={{ borderColor: colors.border, backgroundColor: colors.bgCard }}>
        {head(t("sch.time"), "w-32")}
        {head(t("sch.customer"), "flex-1")}
        {head(t("sch.team"), "w-44")}
        {head(t("sch.status"), "w-40")}
        <View className="w-4" />
      </View>

      {items.length === 0 ? (
        <View className="py-12 items-center">
          <Ionicons name="calendar-outline" size={32} color={colors.textMuted} />
          <Text className="text-sm mt-2" style={{ color: colors.textSecondary }}>{emptyText}</Text>
        </View>
      ) : (
        <ScrollView style={{ maxHeight: 620 }} nestedScrollEnabled indicatorStyle={colors.indicatorBg as any}>
          {groups.map((g) => {
            const d = strToDate(g.day);
            return (
              <View key={g.day}>
                {/* Gun basligi (tek gunluk gorunumde de tarih gorunsun) */}
                <View className="flex-row items-center px-4 py-2" style={{ backgroundColor: colors.bg }}>
                  <Text className="text-xs font-semibold" style={{ color: g.day === todayStr ? colors.primary : colors.text }}>
                    {days[d.getDay()]}, {formatIsoDate(g.day)}{g.day === todayStr ? ` · ${t("dash.today")}` : ""}
                  </Text>
                  <Text className="text-xs ml-2" style={{ color: colors.textSecondary }}>{g.items.length}</Text>
                </View>
                {(() => {
                  // Onceki islerden biriyle zaman olarak ust uste mi (farkli ekipler ayni saatte calisiyor olabilir)
                  let maxEnd = "";
                  return g.items.map((a) => {
                  const team = teams.find((x) => x.id === a.ekipId);
                  const color = team?.color || "#9CA3AF";
                  const done = a.status === "DONE";
                  const overdue = !done && a.tarih < todayStr;
                  const overlapsPrev = !!maxEnd && a.startTime < maxEnd;
                  if (endOf(a) > maxEnd) maxEnd = endOf(a);
                  return (
                    <TouchableOpacity
                      key={a.id}
                      className="flex-row items-center px-4 py-2.5"
                      style={{ borderTopWidth: 1, borderTopColor: colors.border, opacity: done ? 0.6 : 1 }}
                      onPress={() => openDetail(a)}
                      activeOpacity={0.7}
                    >
                      <View className="w-32 flex-row items-center">
                        <View style={{ width: 3, height: 30, borderRadius: 2, backgroundColor: overdue ? colors.danger : color, marginRight: 10 }} />
                        <View>
                          <Text className="text-sm font-semibold" style={{ color: colors.text }}>{a.startTime}</Text>
                          <Text className="text-xs" style={{ color: colors.textSecondary }}>– {endOf(a)}</Text>
                        </View>
                        {overlapsPrev ? (
                          <View className="ml-2" accessibilityLabel={t("sch.sameTime")}>
                            <Ionicons name="git-compare-outline" size={13} color={colors.warning} />
                          </View>
                        ) : null}
                      </View>
                      <View className="flex-1 pr-3">
                        <Text className="text-sm font-semibold" style={{ color: colors.text }} numberOfLines={1}>{a.customerName}</Text>
                        <Text className="text-xs mt-0.5" style={{ color: colors.textSecondary }} numberOfLines={1}>{a.tur}{a.notes ? ` · ${a.notes.split("\n")[0]}` : ""}</Text>
                      </View>
                      <View className="w-44 flex-row items-center pr-2">
                        <View className="w-2 h-2 rounded-full mr-2" style={{ backgroundColor: color }} />
                        <Text className="text-sm" style={{ color: colors.text }} numberOfLines={1}>{a.ekip || t("sch.noTeamRow")}</Text>
                      </View>
                      <View className="w-40">
                        {done ? (
                          <View className="flex-row items-center">
                            <Ionicons name="checkmark-circle" size={13} color={colors.success} />
                            <Text className="text-xs font-medium ml-1" style={{ color: colors.success }}>{t("sch.jobDone")}</Text>
                          </View>
                        ) : overdue ? (
                          <View className="flex-row items-center">
                            <Ionicons name="alert-circle" size={13} color={colors.danger} />
                            <Text className="text-xs font-medium ml-1" style={{ color: colors.danger }}>{t("sch.serviceFormPending")}</Text>
                          </View>
                        ) : (
                          <Text className="text-xs" style={{ color: colors.textSecondary }}>{t("sch.planned")}</Text>
                        )}
                      </View>
                      <Ionicons name="chevron-forward" size={15} color={colors.textMuted} />
                    </TouchableOpacity>
                  );
                  });
                })()}
              </View>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}
