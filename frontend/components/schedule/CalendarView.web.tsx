import { useEffect, useMemo, useRef } from "react";
import { View, Text } from "react-native";
import FullCalendar from "@fullcalendar/react";
import timeGridPlugin from "@fullcalendar/timegrid";
import dayGridPlugin from "@fullcalendar/daygrid";
import interactionPlugin, { type DateClickArg, type EventResizeDoneArg } from "@fullcalendar/interaction";
import trLocale from "@fullcalendar/core/locales/tr";
import type { DateSelectArg, EventClickArg, EventContentArg, EventDropArg, EventInput } from "@fullcalendar/core";
import { useTheme } from "../../contexts/ThemeContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { dateToStr } from "../../utils/date";
import { useSchedule } from "./ScheduleContext";

/**
 * Web takvimi: FullCalendar (yalnizca MIT lisansli standart eklentiler: timegrid, daygrid, interaction).
 * Gorunum ve tarih sayfadaki araç cubugundan yonetilir; takvim onlari izler.
 * - Bos saate tikla / surukleyerek aralik sec -> o saatle yeni plan
 * - Plani surukle -> tasi, alt kenarindan cek -> sureyi degistir (ikisi de onayla kaydedilir)
 * - Ay gorunumunde gune tikla -> o gunun gun gorunumu
 */

const VIEW_BY_MODE: Record<string, string> = {
  day: "timeGridDay",
  "3days": "timeGrid3Day",
  week: "timeGridWeek",
  month: "dayGridMonth",
};

const pad = (n: number) => String(n).padStart(2, "0");
const hhmm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const SLOT_MIN = 30;

export default function CalendarView() {
  const { colors } = useTheme();
  const { t, locale } = useLanguage();
  const {
    events,
    calendarMode,
    calendarDate,
    setCalendarDate,
    setMode,
    isAdmin,
    isPhone,
    openNewAppointment,
    openDetailFromEvent,
    handleDragEnd,
  } = useSchedule();
  const ref = useRef<FullCalendar>(null);
  const isMonth = calendarMode === "month";

  // Arac cubugundaki gorunum/tarih degisince takvimi oraya goturur
  useEffect(() => {
    ref.current?.getApi().changeView(VIEW_BY_MODE[calendarMode] || "timeGridDay", calendarDate);
  }, [calendarMode, calendarDate]);

  const fcEvents: EventInput[] = useMemo(
    () =>
      events.map((e) => ({
        id: String(e.eventId),
        start: e.start,
        end: e.end,
        backgroundColor: `${e.renk}22`,
        borderColor: e.durum === "overdue" ? colors.danger : e.renk,
        textColor: colors.text,
        editable: isAdmin && e.durum !== "done",
        classNames: [`lm-ev-${e.durum || "open"}`],
        extendedProps: { ...e },
      })),
    [events, colors, isAdmin]
  );

  // Tasima/boyutlandirma sirasinda takvim yeniden cizilmesin diye olay listesi id ile eslenir
  const findEvent = (id: string) => events.find((e) => String(e.eventId) === id);

  const onDateClick = (arg: DateClickArg) => {
    if (arg.view.type === "dayGridMonth") {
      setCalendarDate(arg.date);
      setMode("day");
      return;
    }
    openNewAppointment(arg.date);
  };

  // Tek tik zaten dateClick ile aciliyor; select yalnizca birden fazla dilim secilince plan acar
  const onSelect = (arg: DateSelectArg) => {
    ref.current?.getApi().unselect();
    const minutes = Math.round((arg.end.getTime() - arg.start.getTime()) / 60000);
    if (minutes <= SLOT_MIN) return;
    openNewAppointment(arg.start, minutes);
  };

  const onEventClick = (arg: EventClickArg) => {
    const ev = findEvent(arg.event.id);
    if (ev) openDetailFromEvent(ev);
  };

  const onEventDrop = (arg: EventDropArg) => {
    const start = arg.event.start;
    if (!start) return arg.revert();
    handleDragEnd(Number(arg.event.id), hhmm(start), dateToStr(start), { revert: arg.revert });
  };

  const onEventResize = (arg: EventResizeDoneArg) => {
    const { start, end } = arg.event;
    if (!start || !end) return arg.revert();
    const hours = Math.round(((end.getTime() - start.getTime()) / 3600000) * 100) / 100;
    handleDragEnd(Number(arg.event.id), hhmm(start), dateToStr(start), { duration: `${hours}saat`, revert: arg.revert });
  };

  const renderEvent = (arg: EventContentArg) => {
    const p = arg.event.extendedProps as { durum?: string; customerName?: string; tur?: string; ekipAdi?: string; renk?: string };
    const mark = p.durum === "done" ? "✓ " : p.durum === "overdue" ? "⚠ " : "";
    if (arg.view.type === "dayGridMonth") {
      return (
        <div className="lm-ev-month">
          <span className="lm-dot" style={{ background: p.renk }} />
          <span className="lm-ev-time">{arg.timeText}</span>
          <span className="lm-ev-title">{mark}{p.customerName}</span>
        </div>
      );
    }
    return (
      <div className="lm-ev">
        <div className="lm-ev-time">{arg.timeText}</div>
        <div className="lm-ev-title">{mark}{p.customerName}</div>
        <div className="lm-ev-sub">{[p.tur, p.ekipAdi].filter(Boolean).join(" · ")}</div>
      </div>
    );
  };

  const now = new Date();
  const scrollHour = Math.min(20, Math.max(8, now.getHours() - 1));
  const coarse = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;

  const css = `
.loomy-fc {
  --fc-border-color: ${colors.border};
  --fc-page-bg-color: ${colors.bgCard2};
  --fc-neutral-bg-color: ${colors.bgInput};
  --fc-today-bg-color: ${colors.primary}12;
  --fc-now-indicator-color: ${colors.danger};
  --fc-highlight-color: ${colors.primary}26;
  --fc-event-selected-overlay-color: rgba(0,0,0,0.08);
  color: ${colors.text};
  font-family: inherit;
  font-size: 13px;
}
.loomy-fc a { color: inherit; text-decoration: none; }
.loomy-fc .fc-col-header-cell-cushion { color: ${colors.textSecondary}; font-weight: 600; padding: 8px 4px; }
.loomy-fc .fc-day-today .fc-col-header-cell-cushion,
.loomy-fc .fc-day-today .fc-daygrid-day-number { color: ${colors.primary}; font-weight: 700; }
.loomy-fc .fc-timegrid-slot-label-cushion { color: ${colors.textMuted}; font-size: 11px; }
.loomy-fc .fc-timegrid-slot { height: 2.4em; }
.loomy-fc .fc-timegrid-slot-minor { border-top-style: dotted; border-top-color: ${colors.border}80; }
.loomy-fc .fc-daygrid-day-number { color: ${colors.textSecondary}; font-size: 12px; padding: 6px; }
.loomy-fc .fc-daygrid-day { cursor: pointer; }
.loomy-fc .fc-daygrid-day:hover { background: ${colors.primary}0A; }
.loomy-fc .fc-timegrid-col.fc-day:hover { background: ${colors.primary}06; }
.loomy-fc .fc-scrollgrid { border-radius: 14px; overflow: hidden; border-color: ${colors.borderAlt}; }
.loomy-fc .fc-timegrid-event, .loomy-fc .fc-daygrid-event { border-radius: 6px; border-width: 0 0 0 3px; box-shadow: none; }
.loomy-fc .fc-daygrid-event { background: transparent !important; border: 0; }
.loomy-fc .fc-daygrid-event:hover { background: ${colors.bgInput} !important; }
.loomy-fc .fc-event { cursor: pointer; }
.loomy-fc .lm-ev-done { opacity: 0.55; }
.loomy-fc .lm-ev { padding: 2px 4px; overflow: hidden; line-height: 1.25; color: ${colors.text}; }
.loomy-fc .lm-ev-time { font-size: 11px; color: ${colors.textSecondary}; }
.loomy-fc .lm-ev-title { font-size: 12px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.loomy-fc .lm-ev-sub { font-size: 11px; color: ${colors.textSecondary}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.loomy-fc .lm-ev-month { display: flex; align-items: center; gap: 4px; overflow: hidden; padding: 1px 2px; color: ${colors.text}; }
.loomy-fc .lm-ev-month .lm-ev-title { font-size: 12px; font-weight: 500; }
.loomy-fc .lm-ev-month .lm-ev-time { flex-shrink: 0; }
.loomy-fc .lm-dot { width: 7px; height: 7px; border-radius: 4px; flex-shrink: 0; }
.loomy-fc .lm-ev-overdue .lm-ev-title { color: ${colors.danger}; }
.loomy-fc .fc-daygrid-more-link { color: ${colors.primary}; font-weight: 600; font-size: 12px; }
.loomy-fc .fc-popover { background: ${colors.bgCard}; border-color: ${colors.border}; border-radius: 10px; overflow: hidden; }
.loomy-fc .fc-popover-header { background: ${colors.bgInput}; color: ${colors.text}; }
.loomy-fc .fc-event-mirror { opacity: 0.85; }
`;

  return (
    <View>
      <style>{css}</style>
      <View
        className="rounded-2xl border overflow-hidden"
        style={{ backgroundColor: colors.bgCard2, borderColor: colors.borderAlt }}
      >
        <div className="loomy-fc">
          <FullCalendar
            ref={ref}
            plugins={[timeGridPlugin, dayGridPlugin, interactionPlugin]}
            initialView={VIEW_BY_MODE[calendarMode] || "timeGridDay"}
            initialDate={calendarDate}
            views={{ timeGrid3Day: { type: "timeGrid", duration: { days: 3 } } }}
            headerToolbar={false}
            locales={[trLocale]}
            locale={locale?.startsWith("tr") ? "tr" : "en"}
            firstDay={1}
            height={isMonth ? "auto" : isPhone ? 560 : 640}
            allDaySlot={false}
            slotMinTime="08:00:00"
            slotMaxTime="23:00:00"
            slotDuration="00:30:00"
            snapDuration="00:15:00"
            scrollTime={`${pad(scrollHour)}:00:00`}
            slotLabelFormat={{ hour: "2-digit", minute: "2-digit", hour12: false }}
            eventTimeFormat={{ hour: "2-digit", minute: "2-digit", hour12: false }}
            dayHeaderFormat={isPhone && !isMonth ? { weekday: "short", day: "numeric" } : isMonth ? { weekday: "short" } : { weekday: "short", day: "numeric", month: "short" }}
            nowIndicator
            dayMaxEvents={isPhone ? 2 : 3}
            events={fcEvents}
            eventContent={renderEvent}
            eventClick={onEventClick}
            dateClick={onDateClick}
            selectable={isAdmin && !isMonth}
            selectMirror
            selectAllow={(span) => span.start.toDateString() === new Date(span.end.getTime() - 1).toDateString()}
            select={onSelect}
            editable={isAdmin}
            eventDurationEditable={isAdmin}
            eventDrop={onEventDrop}
            eventResize={onEventResize}
            eventOverlap
            eventLongPressDelay={350}
            selectLongPressDelay={350}
          />
        </div>
      </View>
      {isAdmin ? (
        <Text className="text-[11px] mt-2 px-1" style={{ color: colors.textMuted }}>
          {coarse ? t("sch.calendarHintTouch") : t("sch.calendarHint")}
        </Text>
      ) : null}
    </View>
  );
}
