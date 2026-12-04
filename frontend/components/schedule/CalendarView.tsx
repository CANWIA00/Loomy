import { View } from "react-native";
import { Calendar } from "react-native-big-calendar";
import { useTheme } from "../../contexts/ThemeContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { useSchedule } from "./ScheduleContext";
import MonthGrid from "./MonthGrid";
import ScheduleEventCard from "./ScheduleEventCard";
import TrWeekHeader from "./TrWeekHeader";
import type { ScheduleEvent } from "./types";

/**
 * Mobil (iOS/Android) takvim: react-native-big-calendar.
 * Web'de bunun yerine CalendarView.web.tsx (FullCalendar) kullanilir.
 */
export default function CalendarView() {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const {
    events,
    mode,
    calendarMode,
    calendarDate,
    appointments,
    containerWidth,
    setContainerWidth,
    openDetailFromEvent,
    handleDragEnd,
    openNewAppointment,
    isAdmin,
  } = useSchedule();

  const now = new Date();
  // Takvim 24 saat; acilista mesai saatleri gorunsun
  const scrollOffset = Math.min(20 * 60, Math.max(7 * 60 + 45, now.getHours() * 60 + now.getMinutes() - 30));

  const months = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"].map((m) => t(`month.${m}`));
  const calendarLocale = {
    monthNames: months,
    monthNamesShort: months.map((m) => m.substring(0, 3)),
    dayNames: [t("day.monday"), t("day.tuesday"), t("day.wednesday"), t("day.thursday"), t("day.friday"), t("day.saturday"), t("day.sunday")],
    dayNamesShort: [t("dayShort.mon"), t("dayShort.tue"), t("dayShort.wed"), t("dayShort.thu"), t("dayShort.fri"), t("dayShort.sat"), t("dayShort.sun")],
    today: t("dash.today"),
  };

  return (
    <View
      className="rounded-2xl border overflow-hidden"
      style={{ backgroundColor: colors.bgCard2, borderColor: colors.borderAlt }}
      onLayout={(e) => setContainerWidth(e.nativeEvent.layout.width)}
    >
      {mode === "month" ? (
        <MonthGrid />
      ) : (
        <Calendar
          date={calendarDate}
          mode={calendarMode}
          events={events}
          height={500}
          swipeEnabled={false}
          scrollOffsetMinutes={scrollOffset}
          weekStartsOn={1}
          onPressCell={(d: Date) => openNewAppointment(d, undefined, undefined, true)}
          onPressEvent={openDetailFromEvent}
          renderHeader={TrWeekHeader}
          locale={calendarLocale as any}
          eventCellStyle={(event: ScheduleEvent) => ({
            backgroundColor: `${event.renk}20`,
            borderLeftWidth: 3,
            borderLeftColor: event.renk,
            borderRadius: 6,
          })}
          renderEvent={(event: ScheduleEvent, touchableOpacityProps: any) => (
            <ScheduleEventCard
              event={event}
              touchableOpacityProps={touchableOpacityProps}
              containerWidth={containerWidth}
              mode={calendarMode}
              originalAppointment={appointments.find((a) => a.id === event.eventId)}
              onDragEnd={handleDragEnd}
              onPressEvent={openDetailFromEvent}
              dragEnabled={isAdmin && event.durum !== "done"}
            />
          )}
          theme={{
            palette: {
              primary: { main: colors.primary, contrastText: "#fff" },
              nowIndicator: colors.primary,
              gray: { 100: "#f5f5f5", 200: colors.border, 300: colors.textSecondary, 500: colors.textMuted, 800: colors.bgCard },
              moreLabel: colors.primary,
            },
            typography: {
              xs: { fontSize: 11 },
              sm: { fontSize: 13 },
              xl: { fontSize: 16, fontWeight: "600" },
              moreLabel: { fontSize: 12 },
            },
          }}
        />
      )}
    </View>
  );
}
