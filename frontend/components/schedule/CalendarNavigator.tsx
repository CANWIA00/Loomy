import { View, Text, TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../contexts/ThemeContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { useSchedule, rangeFor } from "./ScheduleContext";
import { dateToStr } from "../../utils/date";

/** Onceki / sonraki aralik, "Bugun" ve gosterilen aralik basligi */
export default function CalendarNavigator({ inline = false }: { inline?: boolean }) {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const { calendarDate, setCalendarDate, calendarMode: mode } = useSchedule();

  // Ileri/geri: gun/hafta gun ekleyerek; ay gorunumunde takvim ayi kadar
  // (30 gun eklemek 31 cekmeli aylarda bir ayi atlatabiliyordu).
  const step = (dir: 1 | -1) => {
    const d = new Date(calendarDate);
    if (mode === "month") {
      setCalendarDate(new Date(d.getFullYear(), d.getMonth() + dir, 1));
      return;
    }
    d.setDate(d.getDate() + dir * (mode === "week" ? 7 : mode === "3days" ? 3 : 1));
    setCalendarDate(d);
  };

  const months = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"].map((m) => t(`month.${m}`));
  const days = [t("day.sunday"), t("day.monday"), t("day.tuesday"), t("day.wednesday"), t("day.thursday"), t("day.friday"), t("day.saturday")];

  // Okunur baslik: "Cuma, 5 Aralik 2026" · "1 – 7 Aralik 2026" · "28 Kasim – 4 Aralik 2026" · "Aralik 2026"
  const { from, to } = rangeFor(mode, calendarDate);
  const label = (() => {
    if (mode === "month") return `${months[from.getMonth()]} ${from.getFullYear()}`;
    if (mode === "day") return `${days[from.getDay()]}, ${from.getDate()} ${months[from.getMonth()]} ${from.getFullYear()}`;
    const sameMonth = from.getMonth() === to.getMonth() && from.getFullYear() === to.getFullYear();
    const sameYear = from.getFullYear() === to.getFullYear();
    const left = sameMonth ? `${from.getDate()}` : `${from.getDate()} ${months[from.getMonth()]}${sameYear ? "" : ` ${from.getFullYear()}`}`;
    return `${left} – ${to.getDate()} ${months[to.getMonth()]} ${to.getFullYear()}`;
  })();

  const todayStr = dateToStr(new Date());
  const showingToday = dateToStr(from) <= todayStr && todayStr <= dateToStr(to);

  const navBtn = (icon: "chevron-back" | "chevron-forward", dir: 1 | -1) => (
    <TouchableOpacity
      className="h-9 w-9 rounded-lg items-center justify-center"
      style={{ backgroundColor: colors.bgInput }}
      onPress={() => step(dir)}
      accessibilityRole="button"
      accessibilityLabel={dir === -1 ? t("sch.prev") : t("sch.next")}
    >
      <Ionicons name={icon} size={16} color={colors.textSecondary} />
    </TouchableOpacity>
  );

  return (
    <View className={`flex-row items-center gap-2 ${inline ? "" : "mb-3"}`}>
      {navBtn("chevron-back", -1)}
      {navBtn("chevron-forward", 1)}
      <TouchableOpacity
        className="h-9 px-3 rounded-lg items-center justify-center border"
        style={{ borderColor: showingToday ? colors.border : colors.primary, backgroundColor: colors.bgCard }}
        onPress={() => setCalendarDate(new Date())}
        disabled={showingToday && mode === "day"}
        accessibilityRole="button"
      >
        <Text className="text-xs font-semibold" style={{ color: showingToday ? colors.textMuted : colors.primary }}>{t("sch.today")}</Text>
      </TouchableOpacity>
      <Text className="flex-1 text-base font-semibold ml-1" style={{ color: colors.text }} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}
