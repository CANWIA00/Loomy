import { View, Text, TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { Appointment } from "../../apiclient/appointments";
import { useTheme } from "../../contexts/ThemeContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { strToDate, formatIsoDate, formatDuration } from "../../utils/date";
import { useSchedule } from "./ScheduleContext";

/**
 * Telefonun ana gorunumu (masaustunde takvim ayni bilgiyi gosterdigi icin kullanilmaz).
 * Takvimle ayni aralik ve ekip filtresi. Gun gorunumunde ekip ekip, digerlerinde gun gun gruplanir.
 */
export default function PlanList() {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const { filteredAppointments, teams, visibleRange, calendarMode, todayStr, openDetail, isAdmin, openNewAppointment, calendarDate, openTeamModal } = useSchedule();

  const items = filteredAppointments
    .filter((a) => a.tarih >= visibleRange.from && a.tarih <= visibleRange.to)
    .sort((a, b) => (a.tarih !== b.tarih ? a.tarih.localeCompare(b.tarih) : a.startTime.localeCompare(b.startTime)));

  const dayShort = [t("dayShort.sun"), t("dayShort.mon"), t("dayShort.tue"), t("dayShort.wed"), t("dayShort.thu"), t("dayShort.fri"), t("dayShort.sat")];
  const byTeam = calendarMode === "day";

  // Gruplar: gun gorunumunde ekip (o gun isi olmayan ekipler de "Bos" olarak gorunur), digerlerinde tarih
  const groups: { key: string; title: string; color?: string; items: Appointment[]; teamId?: number }[] = [];
  if (byTeam) {
    teams.forEach((tm) => {
      const list = items.filter((a) => a.ekipId === tm.id);
      groups.push({ key: `t${tm.id}`, title: tm.name, color: tm.color, items: list, teamId: tm.id });
    });
    const orphan = items.filter((a) => !teams.some((tm) => tm.id === a.ekipId));
    if (orphan.length) groups.push({ key: "t-none", title: t("sch.noTeamRow"), items: orphan });
  } else {
    items.forEach((a) => {
      const last = groups[groups.length - 1];
      if (last && last.key === a.tarih) last.items.push(a);
      else {
        const d = strToDate(a.tarih);
        groups.push({ key: a.tarih, title: `${dayShort[d.getDay()]} ${formatIsoDate(a.tarih)}${a.tarih === todayStr ? ` · ${t("dash.today")}` : ""}`, items: [a] });
      }
    });
  }

  const emptyText =
    calendarMode === "day" ? t("sch.noPlanDay") : calendarMode === "3days" ? t("sch.noPlan3Days") : calendarMode === "week" ? t("sch.noPlanWeek") : t("sch.noPlanMonth");

  // Hic ekip yoksa (gun gorunumunde gruplar ekiplerden olusur) bos ekran yerine ne yapilacagini soyle
  if (byTeam && groups.length === 0) {
    return (
      <View className="rounded-2xl border border-dashed py-10 px-6 items-center mb-4" style={{ backgroundColor: colors.bgCard2, borderColor: colors.border }}>
        <Ionicons name="people-outline" size={36} color={colors.textMuted} />
        <Text className="text-base font-semibold mt-2" style={{ color: colors.text }}>{t("sch.noTeamsTitle")}</Text>
        <Text className="text-sm text-center mt-1" style={{ color: colors.textSecondary }}>{isAdmin ? t("sch.noTeamsAdmin") : t("sch.noTeamsUser")}</Text>
        {isAdmin ? (
          <TouchableOpacity className="mt-4 h-10 px-4 rounded-lg flex-row items-center" style={{ backgroundColor: colors.primary }} onPress={openTeamModal} accessibilityRole="button">
            <Ionicons name="add" size={16} color="white" />
            <Text className="text-sm font-semibold ml-1" style={{ color: "white" }}>{t("sch.newTeam")}</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    );
  }

  if (!byTeam && items.length === 0) {
    return (
      <View className="rounded-2xl border py-10 items-center mb-4" style={{ backgroundColor: colors.bgCard2, borderColor: colors.borderAlt }}>
        <Ionicons name="calendar-outline" size={36} color={colors.textMuted} />
        <Text className="text-sm mt-2" style={{ color: colors.textSecondary }}>{emptyText}</Text>
      </View>
    );
  }

  const row = (a: Appointment) => {
    const team = teams.find((x) => x.id === a.ekipId);
    const color = team?.color || "#6080FF";
    const done = a.status === "DONE";
    const overdue = !done && a.tarih < todayStr;
    return (
      <TouchableOpacity
        key={a.id}
        className="rounded-xl p-3 mb-1.5 flex-row items-center gap-3"
        style={{ backgroundColor: `${color}12`, borderLeftWidth: 3, borderLeftColor: overdue ? colors.danger : color, opacity: done ? 0.55 : 1 }}
        onPress={() => openDetail(a)}
        activeOpacity={0.7}
      >
        <View className="items-center" style={{ minWidth: 46 }}>
          <Text className="text-sm font-bold" style={{ color: colors.text }}>{a.startTime}</Text>
          <Text className="text-xs" style={{ color: colors.textSecondary }}>{formatDuration(a.duration, { h: t("dur.h"), m: t("dur.m") })}</Text>
        </View>
        <View style={{ width: 1, height: 32, backgroundColor: colors.border }} />
        <View className="flex-1">
          <Text className="text-sm font-semibold" style={{ color: colors.text }} numberOfLines={1}>{a.customerName}</Text>
          <Text className="text-xs mt-0.5" style={{ color: colors.textSecondary }} numberOfLines={1}>
            {byTeam ? a.tur : `${a.ekip} · ${a.tur}`}
          </Text>
          {done || overdue ? (
            <View className="flex-row items-center mt-1">
              <Ionicons name={done ? "checkmark-circle" : "alert-circle"} size={12} color={done ? colors.success : colors.danger} />
              <Text className="text-xs font-medium ml-1" style={{ color: done ? colors.success : colors.danger }}>
                {done ? t("sch.jobDone") : t("sch.serviceFormPending")}
              </Text>
            </View>
          ) : null}
        </View>
        <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
      </TouchableOpacity>
    );
  };

  return (
    <View className="mb-4">
      {groups.map((g) => (
        <View key={g.key} className="rounded-2xl border p-3 mb-3" style={{ backgroundColor: colors.bgCard2, borderColor: colors.borderAlt }}>
          <View className="flex-row items-center mb-2 px-1">
            {g.color ? <View className="w-2.5 h-2.5 rounded-full mr-2" style={{ backgroundColor: g.color }} /> : <Ionicons name="calendar" size={14} color={colors.primary} style={{ marginRight: 8 }} />}
            <Text className="text-sm font-semibold flex-1" style={{ color: colors.text }} numberOfLines={1}>{g.title}</Text>
            <Text className="text-xs" style={{ color: colors.textSecondary }}>{g.items.length || t("sch.workloadEmpty")}</Text>
            {byTeam && isAdmin && g.teamId ? (
              <TouchableOpacity
                className="ml-3 h-8 w-8 rounded-lg items-center justify-center"
                style={{ backgroundColor: colors.primary + "15" }}
                onPress={() => openNewAppointment(new Date(calendarDate.getFullYear(), calendarDate.getMonth(), calendarDate.getDate()), undefined, g.teamId)}
                accessibilityRole="button"
                accessibilityLabel={t("sch.addHere")}
              >
                <Ionicons name="add" size={16} color={colors.primary} />
              </TouchableOpacity>
            ) : null}
          </View>
          {g.items.map(row)}
        </View>
      ))}
    </View>
  );
}
