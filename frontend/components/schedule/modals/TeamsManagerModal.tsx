import { Modal, View, ScrollView, TouchableOpacity, StyleSheet } from "react-native";
import { useTheme } from "../../../contexts/ThemeContext";
import { useSchedule } from "../ScheduleContext";
import TeamsSection from "../TeamsSection";

/**
 * Ekip kurma/duzenleme (kisi, lider, renk) nadir yapilan bir ayar isi;
 * gunluk plan sayfasinin altinda yer kaplamasin diye "Ekipleri yonet" ile acilir.
 */
export default function TeamsManagerModal() {
  const { colors } = useTheme();
  const { teamsManagerVisible, closeTeamsManager } = useSchedule();

  return (
    <Modal visible={teamsManagerVisible} transparent animationType="fade" onRequestClose={closeTeamsManager}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={closeTeamsManager}>
        <TouchableOpacity activeOpacity={1} className="w-full max-w-5xl rounded-2xl" style={{ backgroundColor: colors.bgCard2, maxHeight: "90%" }}>
          <ScrollView contentContainerStyle={{ padding: 16 }} indicatorStyle={colors.indicatorBg as any}>
            <View>
              <TeamsSection inModal onClose={closeTeamsManager} />
            </View>
          </ScrollView>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.6)",
    padding: 16,
  },
});
