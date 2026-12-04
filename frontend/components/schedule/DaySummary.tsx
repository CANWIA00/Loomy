import { View, Text, TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../contexts/ThemeContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { useSchedule } from "./ScheduleContext";

/** Sayfanin ustunde gunun ozeti: bugun kac is, kaci bitti, kac gecikmis, kac planlanacak. */
export default function DaySummary() {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const { appointments, overdueJobs, awaitingJobs, todayStr, openDay } = useSchedule();
  const today = appointments.filter((a) => a.tarih === todayStr);
  const done = today.filter((a) => a.status === "DONE").length;

  const chip = (icon: any, text: string, color: string, onPress?: () => void) => (
    <TouchableOpacity
      key={text}
      className="flex-row items-center h-8 px-3 rounded-full"
      style={{ backgroundColor: color + "1A" }}
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
    >
      <Ionicons name={icon} size={14} color={color} />
      <Text className="text-xs font-semibold ml-1.5" style={{ color }}>{text}</Text>
    </TouchableOpacity>
  );

  return (
    <View className="flex-row flex-wrap gap-2 mb-4">
      {chip("today-outline", `${t("sch.sumToday", { n: String(today.length) })}${done ? ` · ${t("sch.sumDone", { n: String(done) })}` : ""}`, colors.primary, () => openDay(new Date()))}
      {overdueJobs.length ? chip("alert-circle-outline", t("sch.sumOverdue", { n: String(overdueJobs.length) }), colors.danger) : null}
      {awaitingJobs.length ? chip("hourglass-outline", t("sch.sumAwaiting", { n: String(awaitingJobs.length) }), colors.warning) : null}
    </View>
  );
}
