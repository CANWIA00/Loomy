import { View, Text, TouchableOpacity } from "react-native";
import type { Mode } from "react-native-big-calendar";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../contexts/ThemeContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { useSchedule } from "./ScheduleContext";

/**
 * Gorunum (gun/hafta/ay), ekip filtresi, ekipleri yonet ve yeni plan.
 * Filtre takvim ve listede ortaktir. Telefonda ikincil butonlar yalnizca ikon (tek satira sigsin).
 */
export default function CalendarToolbar({ inline = false }: { inline?: boolean }) {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const {
    mode, setMode, selectedTeamFilter, setSelectedTeamFilter, showTeamFilter, openNewAppointment,
    isPhone, isAdmin, teams, openTeamsManager,
  } = useSchedule();
  const teamFiltered = !!selectedTeamFilter;
  const teamColor = teams.find((x) => x.name === selectedTeamFilter)?.color;

  return (
    <View className={`flex-row ${isPhone ? "" : "flex-wrap"} gap-2 items-center ${inline ? "" : "mb-3"}`}>
      <View className="flex-row rounded-lg p-0.5" style={{ backgroundColor: colors.bgInput }}>
        {(["day", "week", "month"] as Mode[]).map((m) => {
          const active = mode === m;
          return (
            <TouchableOpacity
              key={m}
              className={`${isPhone ? "px-3" : "px-4"} h-8 rounded-md items-center justify-center`}
              style={{ backgroundColor: active ? colors.primary : "transparent" }}
              onPress={() => setMode(m)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            >
              <Text className="text-xs font-semibold" style={{ color: active ? "white" : colors.textSecondary }}>
                {m === "day" ? t("sch.day") : m === "week" ? (isPhone ? t("sch.threeDays") : t("sch.week")) : t("sch.month")}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <TouchableOpacity
        className="flex-row items-center h-9 px-3 border rounded-lg"
        style={{ flexShrink: 1, backgroundColor: teamFiltered ? colors.primary + "15" : colors.bgCard, borderColor: teamFiltered ? colors.primary : colors.border }}
        onPress={showTeamFilter}
        accessibilityRole="button"
      >
        {teamColor ? <View className="w-2 h-2 rounded-full mr-2" style={{ backgroundColor: teamColor }} /> : <Ionicons name="funnel-outline" size={13} color={colors.textMuted} style={{ marginRight: 6 }} />}
        <Text className="text-xs mr-1" style={{ color: colors.text, flexShrink: 1 }} numberOfLines={1}>
          {selectedTeamFilter || t("sch.allTeams")}
        </Text>
        <Ionicons name="chevron-down" size={14} color={colors.textMuted} />
      </TouchableOpacity>

      {teamFiltered ? (
        <TouchableOpacity
          className="h-9 w-9 rounded-lg items-center justify-center"
          style={{ backgroundColor: colors.bgInput }}
          onPress={() => setSelectedTeamFilter("")}
          accessibilityLabel={t("sch.clearTeamFilter")}
        >
          <Ionicons name="close" size={16} color={colors.danger} />
        </TouchableOpacity>
      ) : null}

      <View className="flex-1" />

      {/* Ekip kurma/duzenleme: nadir is, ayri pencerede */}
      <TouchableOpacity
        className={`h-9 ${isPhone ? "w-9" : "px-3"} rounded-lg flex-row items-center justify-center border`}
        style={{ borderColor: colors.border, backgroundColor: colors.bgCard }}
        onPress={openTeamsManager}
        accessibilityRole="button"
        accessibilityLabel={t("sch.manageTeams")}
      >
        <Ionicons name="people-outline" size={16} color={colors.textSecondary} />
        {isPhone ? null : <Text className="text-xs font-medium ml-1.5" style={{ color: colors.textSecondary }}>{t("sch.manageTeams")}</Text>}
      </TouchableOpacity>

      {isAdmin ? (
        <TouchableOpacity
          className={`h-9 ${isPhone ? "w-9" : "px-3"} rounded-lg flex-row items-center justify-center`}
          style={{ backgroundColor: colors.primary }}
          onPress={() => openNewAppointment()}
          accessibilityRole="button"
          accessibilityLabel={t("sch.newPlan")}
        >
          <Ionicons name="add" size={18} color="white" />
          {isPhone ? null : <Text className="text-xs font-semibold ml-1" style={{ color: "white" }}>{t("sch.newPlan")}</Text>}
        </TouchableOpacity>
      ) : null}
    </View>
  );
}
