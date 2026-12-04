import { View, Text, TouchableOpacity, TextInput, ScrollView, ActivityIndicator } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../../contexts/ThemeContext";
import { useLanguage } from "../../../contexts/LanguageContext";
import { useSchedule, parseHours } from "../ScheduleContext";
import ModalShell from "../ModalShell";

const formatDateInput = (text: string, setText: (v: string) => void, setDate: (d: Date) => void) => {
  const digits = text.replace(/\D/g, "").slice(0, 8);
  let formatted = digits;
  if (digits.length > 2) formatted = digits.slice(0, 2) + "/" + digits.slice(2);
  if (digits.length > 4) formatted = digits.slice(0, 2) + "/" + digits.slice(2, 4) + "/" + digits.slice(4);
  setText(formatted);
  const parts = formatted.split("/");
  if (parts.length === 3 && parts[2].length === 4) {
    const day = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const year = parseInt(parts[2], 10);
    if (!isNaN(day) && !isNaN(month) && !isNaN(year) && day >= 1 && day <= 31 && month >= 0 && month <= 11) {
      const d = new Date(year, month, day);
      if (d.getDate() === day && d.getMonth() === month) {
        setDate(d);
      }
    }
  }
};

export default function AppointmentModal() {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const {
    appointmentModalVisible,
    closeAppointmentModal,
    saveAppointment,
    requestDeleteEditing,
    editingAppointmentId,
    assigningJob,
    dateInputText,
    setDateInputText,
    setSelectedDate,
    selectedCustomer,
    customerSearch,
    timeInput,
    setTimeInput,
    selectedDuration,
    setSelectedDuration,
    customDurationText,
    setCustomDurationText,
    selectedTeamId,
    setSelectedTeamId,
    selectedService,
    notlar,
    setNotlar,
    appointmentSaving,
    openCustomerSelect,
    openServiceSelect,
    teams,
    editingQuoteId,
  } = useSchedule();
  // Tekliften gelen iste musteri ve is turu teklife aittir; burada degistirilemez.
  const locked = editingQuoteId !== null;

  const formatTimeInput = (text: string) => {
    const digits = text.replace(/\D/g, "").slice(0, 4);
    let formatted = digits;
    if (digits.length > 2) formatted = digits.slice(0, 2) + ":" + digits.slice(2);
    setTimeInput(formatted);
  };

  // Sure saat cinsinden; "1,5" ve "1.5" ikisi de kabul edilir (virgul artik silinmiyor)
  const stepDuration = (delta: number) => {
    const base = parseHours(customDurationText) ?? 1;
    const next = Math.min(15, Math.max(0.5, Math.round((base + delta) * 2) / 2));
    setCustomDurationText(String(next).replace(".", ","));
    setSelectedDuration(`${next}saat`);
  };

  const handleCustomDurationChange = (text: string) => {
    const cleaned = text.replace(/[^0-9.,]/g, "").replace(/([.,].*)[.,]/g, "$1");
    setCustomDurationText(cleaned);
    const h = parseHours(cleaned);
    if (h) setSelectedDuration(`${h}saat`);
  };

  const setToday = () => {
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, "0");
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const yyyy = now.getFullYear();
    setDateInputText(`${dd}/${mm}/${yyyy}`);
    setSelectedDate(now);
  };

  return (
    <ModalShell visible={appointmentModalVisible} onRequestClose={closeAppointmentModal}>
      <View className="flex-row items-center justify-between mb-4">
        <Text className="text-lg font-bold" style={{ color: colors.text }}>{assigningJob ? t("sch.assignJobTitle") : editingAppointmentId ? t("sch.updateAppointment") : t("sch.newAppointment")}</Text>
        <TouchableOpacity onPress={closeAppointmentModal}>
          <Ionicons name="close" size={24} color={colors.textMuted} />
        </TouchableOpacity>
      </View>

      <View className="mb-3">
        <Text className="text-xs font-medium mb-1" style={{ color: colors.textSecondary }}>{t("sch.customer")}</Text>
        <TouchableOpacity
          className="h-10 border rounded-lg px-3 flex-row items-center justify-between"
          style={{ backgroundColor: locked ? colors.bgInput : colors.bg, borderColor: colors.border }}
          onPress={openCustomerSelect}
          disabled={locked}
        >
          <Text className="text-sm flex-1" style={{ color: colors.text }} numberOfLines={1}>
            {/* Kayitli olmayan musteri (orn. telefonla gelen is): adi customerSearch'te */}
            {selectedCustomer ? selectedCustomer.companyName : customerSearch || t("sch.selectCustomer")}
          </Text>
          <Ionicons name={locked ? "lock-closed-outline" : "chevron-down"} size={16} color={colors.textMuted} />
        </TouchableOpacity>
        {locked ? <Text className="text-[11px] mt-1" style={{ color: colors.textMuted }}>{t("sch.lockedFromQuote")}</Text> : null}
      </View>

      <ScrollView className="max-h-[400px]" nestedScrollEnabled indicatorStyle={colors.indicatorBg as any}>
        <View className="mb-3">
          <Text className="text-xs font-medium mb-1" style={{ color: colors.textSecondary }}>{t("sch.date")}</Text>
          <View className="flex-row items-center gap-2">
            <TextInput
              className="flex-1 h-10 border rounded-lg px-3 text-sm"
              style={{ backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }}
              placeholder="GG/AA/YYYY"
              placeholderTextColor={colors.textMuted}
              value={dateInputText}
              onChangeText={(text) => formatDateInput(text, setDateInputText, setSelectedDate)}
              keyboardType="number-pad"
              maxLength={10}
            />
            <TouchableOpacity
              className="h-10 px-3 rounded-lg items-center justify-center"
              style={{ backgroundColor: colors.primary + "15" }}
              onPress={setToday}
              accessibilityRole="button"
            >
              <Text className="text-xs font-semibold" style={{ color: colors.primary }}>{t("sch.today")}</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View className="mb-3">
          <Text className="text-xs font-medium mb-1" style={{ color: colors.textSecondary }}>{t("sch.time")}</Text>
          <TextInput
            className="w-full h-10 border rounded-lg px-3 text-sm"
            style={{ backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }}
            placeholder="HH:MM"
            placeholderTextColor={colors.textMuted}
            value={timeInput}
            onChangeText={formatTimeInput}
            keyboardType="number-pad"
            maxLength={5}
          />
        </View>

        <View className="mb-3">
          <Text className="text-xs font-medium mb-1" style={{ color: colors.textSecondary }}>{t("sch.duration")}</Text>
          <View className="flex-row items-center gap-2">
            <TouchableOpacity
              className="h-10 w-11 items-center justify-center rounded-lg border"
              style={{ backgroundColor: colors.bg, borderColor: colors.border }}
              onPress={() => stepDuration(-0.5)}
            >
              <Ionicons name="remove" size={20} color={colors.primary} />
            </TouchableOpacity>
            <TextInput
              className="flex-1 h-10 border rounded-lg px-3 text-sm text-center"
              style={{ backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }}
              placeholder={t("dur.custom")}
              placeholderTextColor={colors.textMuted}
              keyboardType="decimal-pad"
              value={customDurationText}
              onChangeText={handleCustomDurationChange}
              maxLength={5}
            />
            <TouchableOpacity
              className="h-10 w-11 items-center justify-center rounded-lg border"
              style={{ backgroundColor: colors.bg, borderColor: colors.border }}
              onPress={() => stepDuration(0.5)}
            >
              <Ionicons name="add" size={20} color={colors.primary} />
            </TouchableOpacity>
          </View>
          <Text className="text-[11px] mt-1" style={{ color: colors.textMuted }}>{t("sch.durationHint")}</Text>
        </View>

        <View className="mb-3">
          <Text className="text-xs font-medium mb-1" style={{ color: colors.textSecondary }}>
            {t("sch.selectTeam")}<Text style={{ color: colors.danger }}> *</Text>
          </Text>
          <View className="flex-row flex-wrap gap-1.5">
            {teams.map((tm) => (
              <TouchableOpacity
                key={tm.id}
                className={`flex-row items-center px-3 h-8 rounded-lg border`}
                style={{
                  backgroundColor: selectedTeamId === tm.id ? colors.primary + '33' : colors.bg,
                  borderColor: selectedTeamId === tm.id ? colors.primary : colors.border,
                }}
                onPress={() => setSelectedTeamId(tm.id)}
              >
                <View className="w-2 h-2 rounded-full mr-2" style={{ backgroundColor: tm.color }} />
                <Text className="text-xs" style={{ color: selectedTeamId === tm.id ? colors.primary : colors.textSecondary }}>
                  {tm.name}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View className="mb-3">
          <Text className="text-xs font-medium mb-1" style={{ color: colors.textSecondary }}>{t("sch.serviceType")}</Text>
          <TouchableOpacity
            className="h-10 border rounded-lg px-3 flex-row items-center justify-between"
            style={{ backgroundColor: locked ? colors.bgInput : colors.bg, borderColor: colors.border }}
            onPress={openServiceSelect}
            disabled={locked}
          >
            <Text className="text-sm flex-1" style={{ color: colors.text }} numberOfLines={1}>{selectedService}</Text>
            <Ionicons name={locked ? "lock-closed-outline" : "chevron-down"} size={16} color={colors.textMuted} />
          </TouchableOpacity>
        </View>

        <View className="mb-3">
          <Text className="text-xs font-medium mb-1" style={{ color: colors.textSecondary }}>{t("sch.notes")}</Text>
          <TextInput
            className="w-full h-20 border rounded-lg px-3 py-2 text-sm"
            style={{ backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }}
            placeholder={t("sch.notesPlaceholder")}
            placeholderTextColor={colors.textMuted}
            multiline
            textAlignVertical="top"
            value={notlar}
            onChangeText={setNotlar}
          />
        </View>
      </ScrollView>

      <View className="flex-row gap-3 mt-4">
        {editingAppointmentId && !assigningJob && !locked ? (
          <TouchableOpacity
            className="h-10 px-3 rounded-lg flex-row items-center justify-center"
            style={{ backgroundColor: colors.danger + "14" }}
            onPress={requestDeleteEditing}
            accessibilityRole="button"
          >
            <Ionicons name="trash-outline" size={16} color={colors.danger} />
            <Text className="text-xs font-medium ml-1" style={{ color: colors.danger }}>{t("common.delete")}</Text>
          </TouchableOpacity>
        ) : null}
        <View className="flex-1" />
        <TouchableOpacity
          className="h-10 px-4 rounded-lg items-center justify-center"
          style={{ backgroundColor: colors.bgInput }}
          onPress={closeAppointmentModal}
        >
          <Text className="font-medium" style={{ color: colors.textSecondary }}>{t("sch.cancel")}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          className="h-10 px-4 rounded-lg items-center justify-center"
          style={{ backgroundColor: appointmentSaving ? colors.primary + '80' : colors.primary }}
          onPress={saveAppointment}
          disabled={appointmentSaving}
        >
          {appointmentSaving ? (
            <ActivityIndicator size="small" color="white" />
          ) : (
            <Text className="font-medium" style={{ color: "white" }}>{assigningJob ? t("sch.assignJob") : editingAppointmentId ? t("sch.update") : t("sch.assign")}</Text>
          )}
        </TouchableOpacity>
      </View>
    </ModalShell>
  );
}
