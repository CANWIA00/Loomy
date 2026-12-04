import { View, Text, TouchableOpacity } from "react-native";
import type { Mode } from "react-native-big-calendar";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../contexts/ThemeContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { useSchedule } from "./ScheduleContext";

/** Gorunum (gun/hafta/ay), ekip filtresi ve yeni plan. Filtre takvim ve plan listesi icin ortaktir. */
export default function CalendarToolbar() {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const { mode, setMode, selectedTeamFilter, setSelectedTeamFilter, showTeamFilter, openNewAppointment, isPhone, isAdmin, teams } =
    useSchedule();
  const teamFiltered = !!selectedTeamFilter;
  const teamColor = teams.find((x) => x.name === selectedTeamFilter)?.color;

  return (
    <View className="flex-row flex-wrap gap-2 mb-3 items-center">
      {/* Gorunum: tek parca segment */}
      <View className="flex-row rounded-lg p-0.5" style={{ backgroundColor: colors.bgInput }}>
        {(["day", "week", "month"] as Mode[]).map((m) => {
          const active = mode === m;
          return (
            <TouchableOpacity
              key={m}
              className="px-4 h-8 rounded-md items-center justify-center"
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
        style={{ backgroundColor: teamFiltered ? colors.primary + "15" : colors.bgCard, borderColor: teamFiltered ? colors.primary : colors.border }}
        onPress={showTeamFilter}
        accessibilityRole="button"
      >
        {teamColor ? <View className="w-2 h-2 rounded-full mr-2" style={{ backgroundColor: teamColor }} /> : <Ionicons name="people-outline" size={14} color={colors.textMuted} style={{ marginRight: 6 }} />}
        <Text className="text-xs mr-2" style={{ color: colors.text }} numberOfLines={1}>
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

      {isAdmin ? (
        <TouchableOpacity
          className="flex-row items-center h-9 px-3 rounded-lg ml-auto"
          style={{ backgroundColor: colors.primary }}
          onPress={() => openNewAppointment()}
          accessibilityRole="button"
        >
          <Ionicons name="add" size={16} color="white" />
          <Text className="text-xs font-semibold ml-1" style={{ color: "white" }}>{t("sch.newPlan")}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}
