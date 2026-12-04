import { View, Text, TouchableOpacity, ScrollView } from "react-native";
import { useTheme } from "../../../contexts/ThemeContext";
import { useLanguage } from "../../../contexts/LanguageContext";
import { useSchedule } from "../ScheduleContext";
import ModalShell from "../ModalShell";

/** Takvim ve plan listesinin ortak ekip filtresi */
export default function TeamFilterModal() {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const {
    teamFilterVisible: visible,
    closeTeamFilter,
    teams,
    selectedTeamFilter: current,
    setSelectedTeamFilter: setCurrent,
  } = useSchedule();

  return (
    <ModalShell
      visible={visible}
      onRequestClose={closeTeamFilter}
      onBackdropPress={closeTeamFilter}
      maxWidth="max-w-64"
      padded={false}
    >
      <ScrollView className="max-h-60" nestedScrollEnabled bounces={false}>
        <TouchableOpacity
          className="px-4 py-3 border-b"
          style={{ borderColor: colors.border }}
          onPress={() => {
            setCurrent("");
            closeTeamFilter();
          }}
        >
          <Text className="text-sm" style={{ color: !current ? colors.primary : colors.text, fontWeight: !current ? '600' : '400' }}>
            {t("sch.allTeams")}
          </Text>
        </TouchableOpacity>
        {teams.map((tm) => (
          <TouchableOpacity
            key={tm.id}
            className="px-4 py-3 border-b flex-row items-center"
            style={{ borderColor: colors.border }}
            onPress={() => {
              setCurrent(tm.name);
              closeTeamFilter();
            }}
          >
            <View
              className="w-2.5 h-2.5 rounded-full mr-3"
              style={{ backgroundColor: tm.color }}
            />
            <Text className="text-sm" style={{ color: current === tm.name ? colors.primary : colors.text, fontWeight: current === tm.name ? '600' : '400' }}>
              {tm.name}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </ModalShell>
  );
}
