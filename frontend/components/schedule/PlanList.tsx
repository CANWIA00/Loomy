import { View, Text, TouchableOpacity, ScrollView } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../contexts/ThemeContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { dateToStr, strToDate, formatIsoDate, formatDuration } from "../../utils/date";
import { useSchedule } from "./ScheduleContext";

export default function PlanList() {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const { filteredAppointments, teams, visibleRange, calendarMode, selectedTeamFilter, openDetail, isPhone } = useSchedule();

  const todayStr = dateToStr(new Date());

  // Takvimle ayni aralik ve ayni ekip filtresi: ayri filtre yok, takvimde ne goruluyorsa liste de o
  const filtered = filteredAppointments
    .filter((a) => a.tarih >= visibleRange.from && a.tarih <= visibleRange.to)
    .sort((a, b) => (a.tarih !== b.tarih ? a.tarih.localeCompare(b.tarih) : a.startTime.localeCompare(b.startTime)));

  const emptyText =
    calendarMode === "day" ? t("sch.noPlanDay") : calendarMode === "3days" ? t("sch.noPlan3Days") : calendarMode === "week" ? t("sch.noPlanWeek") : t("sch.noPlanMonth");

  return (
    <View className="rounded-2xl border p-4 mb-6" style={{ backgroundColor: colors.bgCard2, borderColor: colors.borderAlt }}>
      <View className="flex-row items-center justify-between mb-3">
        <View className="flex-row items-center gap-2 flex-1">
          <Ionicons name="list" size={18} color={colors.primary} />
          <Text className="font-semibold text-base" style={{ color: colors.text }}>{t("sch.planList")}</Text>
          <View className="px-2 py-0.5 rounded-full" style={{ backgroundColor: colors.primary + '20' }}>
            <Text className="text-xs font-semibold" style={{ color: colors.primary }}>{filtered.length}</Text>
          </View>
          {selectedTeamFilter ? (
            <Text className="text-xs ml-1" style={{ color: colors.textMuted }} numberOfLines={1}>· {selectedTeamFilter}</Text>
          ) : null}
        </View>
      </View>

      {filtered.length === 0 ? (
        <View className="py-8 items-center">
          <Ionicons name="calendar-outline" size={40} color={colors.textMuted} />
          <Text className="text-sm mt-2" style={{ color: colors.textMuted }}>
            {emptyText}
          </Text>
        </View>
      ) : (
        <ScrollView className="max-h-[400px]" nestedScrollEnabled indicatorStyle={colors.indicatorBg as any}>
          {(() => {
            let lastDate = "";
            return filtered.map((a) => {
              const team = teams.find((t) => t.id === a.ekipId);
              const gunler = [t("dayShort.sun"), t("dayShort.mon"), t("dayShort.tue"), t("dayShort.wed"), t("dayShort.thu"), t("dayShort.fri"), t("dayShort.sat")];
              const d2 = strToDate(a.tarih);
              const dateLabel = `${gunler[d2.getDay()]} ${formatIsoDate(a.tarih)}`;
              const done = a.status === "DONE";
              const overdue = !done && a.tarih < todayStr;
              // Durum rozeti: masaustunde sagda, telefonda musteri adini kesmesin diye ekip satirinin altinda
              const badge = (
                <>
                  {done ? (
                      <View className="flex-row items-center px-2 py-0.5 rounded" style={{ backgroundColor: colors.success + '22' }}>
                        <Ionicons name="checkmark" size={11} color={colors.success} />
                        <Text className="text-[10px] font-medium ml-0.5" style={{ color: colors.success }}>{t("sch.jobDone")}</Text>
                      </View>
                    ) : overdue ? (
                      <View className="flex-row items-center px-2 py-0.5 rounded" style={{ backgroundColor: colors.danger + '1F' }}>
                        <Ionicons name="alert-circle" size={11} color={colors.danger} />
                        <Text className="text-[10px] font-medium ml-0.5" style={{ color: colors.danger }}>{t("sch.serviceFormPending")}</Text>
                      </View>
                    ) : a.tarih === todayStr ? (
                      <View className="px-2 py-0.5 rounded" style={{ backgroundColor: colors.primary + '20' }}>
                        <Text className="text-[10px] font-medium" style={{ color: colors.primary }}>{t("dash.today")}</Text>
                      </View>
                    ) : null}
                </>
              );
              const showDateHeader = a.tarih !== lastDate;
              if (showDateHeader) lastDate = a.tarih;
              return (
                <View key={a.id}>
                  {showDateHeader && (
                    <View className="flex-row items-center gap-2 mt-2 mb-1.5">
                      <Ionicons name="calendar" size={13} color={colors.primary} />
                      <Text className="text-xs font-semibold" style={{ color: colors.primary }}>{dateLabel}</Text>
                      <View className="flex-1 h-px" style={{ backgroundColor: colors.border }} />
                    </View>
                  )}
                  <TouchableOpacity
                    className="rounded-xl p-3 mb-1.5 flex-row items-center gap-3"
                    style={{
                      backgroundColor: `${team?.color || "#6080FF"}10`,
                      borderLeftWidth: 3,
                      borderLeftColor: overdue ? colors.danger : team?.color || "#6080FF",
                      // Tamamlanan isler soluk; tarihi gecmis ama servis formu olmayanlar one cikar.
                      opacity: done ? 0.55 : 1,
                    }}
                    onPress={() => openDetail(a)}
                    activeOpacity={0.7}
                  >
                    <View className="items-center" style={{ minWidth: 45 }}>
                      <Text className="text-sm font-bold" style={{ color: colors.text }}>{a.startTime}</Text>
                      <Text className="text-[10px]" style={{ color: colors.textMuted }}>{formatDuration(a.duration, { h: t("dur.h"), m: t("dur.m") })}</Text>
                    </View>
                    <View style={{ width: 1, height: 32, backgroundColor: colors.border }} />
                    <View className="flex-1">
                      <Text className="text-sm font-semibold" style={{ color: colors.text }} numberOfLines={1}>{a.customerName}</Text>
                      <View className="flex-row items-center gap-1.5 mt-0.5">
                        <View className="w-2 h-2 rounded-full" style={{ backgroundColor: team?.color || "#6080FF" }} />
                        <Text className="text-xs" style={{ color: colors.textSecondary }}>{a.ekip}</Text>
                        <Text className="text-xs" style={{ color: colors.textMuted }}>•</Text>
                        <Text className="text-xs" style={{ color: colors.textSecondary }}>{a.tur}</Text>
                      </View>
                      {isPhone ? <View className="flex-row mt-1">{badge}</View> : null}
                    </View>
                    {!isPhone && badge}
                  </TouchableOpacity>
                </View>
              );
            });
          })()}
        </ScrollView>
      )}
    </View>
  );
}
