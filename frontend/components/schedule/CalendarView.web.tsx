import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type DragEvent, type MouseEvent as RMouseEvent, type PointerEvent as RPointerEvent, type ReactNode } from "react";
import { View, Text } from "react-native";
import type { Appointment } from "../../apiclient/appointments";
import type { Team } from "../../apiclient/teams";
import { useTheme } from "../../contexts/ThemeContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { dateToStr, strToDate, durationToMs, parseSaat } from "../../utils/date";
import { useSchedule, DAY_START_MIN, DAY_END_MIN } from "./ScheduleContext";
import MonthGrid from "./MonthGrid";
import { dragState, startDrag, endDrag } from "./dragState";

/**
 * Web takvimi: ekip panosu. Her ekip bir satir.
 * - Gun: saatler yatay (08-23); plan bloklari saatine ve suresine gore. Blok surukle -> saat/ekip
 *   degisir, sag kenari cek -> sure degisir (onayli). Bos yere tikla -> o ekip ve saatte yeni plan.
 * - Hafta / 3 gun: sutunlar gunler; hucrede o ekibin o gunku planlari. Plani baska hucreye surukle.
 * - "Planlanacak isler" listesinden bir isi ekibin satirina/hucresine birak -> planlama formu
 *   o ekip, gun (ve saat) secili acilir.
 * Disaridan kutuphane yok; ucretli "resource" gorunumune gerek kalmadan ekipler gorunur.
 */

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
const DAY_MIN = DAY_END_MIN - DAY_START_MIN; // 900 dk
const SNAP = 15;
const pad = (n: number) => String(n).padStart(2, "0");
const minToHHMM = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const startMinOf = (a: Appointment) => {
  const { h, m } = parseSaat(a.startTime);
  return h * 60 + m;
};
const durMinOf = (a: Appointment) => Math.round(durationToMs(a.duration) / 60000);

type Row = { id: number; name: string; color: string; orphan?: boolean };

export default function CalendarView() {
  const { calendarMode } = useSchedule();
  return calendarMode === "month" ? <MonthCard /> : calendarMode === "day" ? <DayBoard /> : <WeekBoard />;
}

function MonthCard() {
  const { colors } = useTheme();
  const { teams } = useSchedule();
  // Ekip yokken bos ay izgarasi hicbir sey soylemiyordu
  if (teams.length === 0) return <EmptyTeams />;
  return (
    <View className="rounded-2xl border overflow-hidden" style={{ backgroundColor: colors.bgCard2, borderColor: colors.borderAlt }}>
      <MonthGrid />
    </View>
  );
}

/** Gosterilecek ekip satirlari (filtreye gore) + ekibi silinmis planlar icin "Ekipsiz" satiri */
function useRows(appts: Appointment[]): Row[] {
  const { teams, selectedTeamFilter } = useSchedule();
  const { t } = useLanguage();
  const visible: Team[] = selectedTeamFilter ? teams.filter((x) => x.name === selectedTeamFilter) : teams;
  const rows: Row[] = visible.map((x) => ({ id: x.id, name: x.name, color: x.color || "#6080FF" }));
  if (!selectedTeamFilter && appts.some((a) => !teams.some((x) => x.id === a.ekipId))) {
    rows.push({ id: -1, name: t("sch.noTeamRow"), color: "#9CA3AF", orphan: true });
  }
  return rows;
}
const rowOf = (rows: Row[], a: Appointment) => (rows.some((r) => r.id === a.ekipId) ? a.ekipId : -1);

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, width };
}

/** Ekip yokken (ya da filtredeki ekip silinmisse) bos takvim yerine ne yapilacagini soyler */
function EmptyTeams() {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const { isAdmin, openTeamModal, teams, selectedTeamFilter, setSelectedTeamFilter } = useSchedule();
  const filteredOut = teams.length > 0 && !!selectedTeamFilter;
  return (
    <View className="rounded-2xl border border-dashed p-8 items-center" style={{ backgroundColor: colors.bgCard2, borderColor: colors.border }}>
      <Text className="text-base font-semibold text-center" style={{ color: colors.text }}>
        {filteredOut ? t("sch.teamFilterEmpty") : t("sch.noTeamsTitle")}
      </Text>
      <Text className="text-sm text-center mt-1.5" style={{ color: colors.textSecondary }}>
        {filteredOut ? "" : isAdmin ? t("sch.noTeamsAdmin") : t("sch.noTeamsUser")}
      </Text>
      {filteredOut ? (
        <Text className="text-sm font-semibold mt-4" style={{ color: colors.primary }} onPress={() => setSelectedTeamFilter("")} accessibilityRole="button">
          {t("sch.clearTeamFilter")}
        </Text>
      ) : isAdmin ? (
        <Text
          className="text-sm font-semibold mt-4 px-4 py-2 rounded-lg overflow-hidden"
          style={{ color: "white", backgroundColor: colors.primary }}
          onPress={openTeamModal}
          accessibilityRole="button"
        >
          + {t("sch.newTeam")}
        </Text>
      ) : null}
    </View>
  );
}

const HINT_KEY = "loomy.sch.boardHintSeen";
/** Surukle-birak ipucu: ilk kullanimda gorunur, "Anladim" deyince bir daha cikmaz */
function Hint({ text }: { text: string }) {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const [seen, setSeen] = useState(() => {
    try {
      return window.localStorage.getItem(HINT_KEY) === "1";
    } catch {
      return false;
    }
  });
  if (seen) return null;
  return (
    <View className="flex-row items-start mt-2 rounded-xl px-3 py-2" style={{ backgroundColor: colors.primary + "14" }}>
      <Text className="text-xs flex-1" style={{ color: colors.text, lineHeight: 18 }}>{text}</Text>
      <Text
        className="text-xs font-semibold ml-3"
        style={{ color: colors.primary }}
        onPress={() => {
          try {
            window.localStorage.setItem(HINT_KEY, "1");
          } catch {}
          setSeen(true);
        }}
        accessibilityRole="button"
      >
        {t("sch.hintGotIt")}
      </Text>
    </View>
  );
}

/** Ekip satirindaki gunluk yuk: "3 is · 5 sa" */
function useWorkload() {
  const { t } = useLanguage();
  return (list: Appointment[]) => {
    if (!list.length) return t("sch.workloadEmpty");
    const min = list.reduce((sum, a) => sum + durMinOf(a), 0);
    const h = Math.floor(min / 60);
    const m = min % 60;
    const dur = [h ? `${h} ${t("dur.h")}` : "", m ? `${m} ${t("dur.m")}` : ""].filter(Boolean).join(" ");
    return t("sch.workload", { n: String(list.length), h: dur });
  };
}

function TeamLabel({ row, sub, sticky, width }: { row: Row; sub: string; sticky: CSSProperties; width: number }) {
  const { colors } = useTheme();
  return (
    <div style={{ ...sticky, width, flexShrink: 0, display: "flex", alignItems: "center", gap: 8, padding: "0 10px", borderRight: `1px solid ${colors.border}`, boxShadow: `inset 3px 0 0 ${row.color}`, boxSizing: "border-box" }}>
      <span style={{ width: 8, height: 8, borderRadius: 4, background: row.color, flexShrink: 0 }} />
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: row.orphan ? colors.textSecondary : colors.text }}>{row.name}</div>
        <div style={{ fontSize: 11, color: colors.textSecondary, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{sub}</div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Gun gorunumu

type DragInfo = {
  id: number;
  kind: "move" | "resize";
  x0: number;
  y0: number;
  start: number;
  dur: number;
  team: number;
  active: boolean;
  dMin: number;
  targetTeam: number;
};

function DayBoard() {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const {
    filteredAppointments, calendarDate, isAdmin, isPhone, todayStr,
    openNewAppointment, openDetail, openAssignJob, handleDragEnd,
  } = useSchedule();
  const dayStr = dateToStr(calendarDate);
  const appts = filteredAppointments.filter((a) => a.tarih === dayStr);
  const rows = useRows(appts);
  const { ref, width } = useWidth<HTMLDivElement>();

  const LABEL_W = isPhone ? 108 : 156;
  const ROW_H = 60;
  const HEAD_H = 28;
  // 24 saat tek ekrana sigdirilirsa bloklar okunmaz: saat basina en az 56 px (gunduz ~15 saat gorunur),
  // takvim yatay kayar ve acilista sabaha kaydirilir; gece saatleri sola kaydirinca gorunur
  const minHourW = isPhone ? 52 : 56;
  const trackW = Math.max(width - LABEL_W - 2, (DAY_MIN / 60) * minHourW);
  const ppm = trackW / DAY_MIN;

  const [drag, setDrag] = useState<DragInfo | null>(null);
  const dragRef = useRef<DragInfo | null>(null);
  const [dropHover, setDropHover] = useState<{ team: number; min: number } | null>(null);
  // Fare bos yerin uzerindeyken "+ saat" hayaleti (tiklanabilecegini gostermek icin)
  const [hoverAdd, setHoverAdd] = useState<{ team: number; min: number } | null>(null);
  const workload = useWorkload();
  const [now, setNow] = useState(new Date());
  // Gun degisince saat cizelgesini mesai saatine kaydir
  useEffect(() => {
    const el = ref.current;
    if (!el || !width) return;
    // 07:00'den baslat; o gun daha erken bir is varsa onu da gosterecek kadar sola
    const earliest = appts.reduce((m, a) => Math.min(m, startMinOf(a)), 7 * 60 + 30);
    const target = Math.max(0, Math.min(7 * 60, earliest - 30));
    el.scrollLeft = Math.max(0, target * ppm);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dayStr, width > 0]);
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(id);
  }, []);

  if (rows.length === 0) return <EmptyTeams />;

  const setD = (d: DragInfo | null) => {
    dragRef.current = d;
    setDrag(d);
  };

  const minAt = (clientX: number, el: HTMLElement) => {
    const x = clientX - el.getBoundingClientRect().left;
    return Math.max(0, Math.min(DAY_MIN, x / ppm));
  };

  const onBlockDown = (e: RPointerEvent<HTMLDivElement>, a: Appointment, kind: "move" | "resize") => {
    e.stopPropagation();
    if (e.button !== 0) return;
    const editable = isAdmin && a.status !== "DONE";
    if (!editable && kind === "resize") return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setD({
      id: a.id, kind, x0: e.clientX, y0: e.clientY, start: startMinOf(a), dur: durMinOf(a),
      team: rowOf(rows, a), active: false, dMin: 0, targetTeam: rowOf(rows, a),
    });
  };

  const onBlockMove = (e: RPointerEvent<HTMLDivElement>, a: Appointment) => {
    const d = dragRef.current;
    if (!d || d.id !== a.id) return;
    const editable = isAdmin && a.status !== "DONE";
    const dx = e.clientX - d.x0;
    const dy = e.clientY - d.y0;
    const active = d.active || (editable && Math.hypot(dx, dy) > 5);
    if (!active) return;
    const dMin = Math.round(dx / ppm / SNAP) * SNAP;
    let targetTeam = d.targetTeam;
    if (d.kind === "move") {
      const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-team-row]") as HTMLElement | null;
      const tid = hit ? Number(hit.dataset.teamRow) : NaN;
      if (!isNaN(tid) && tid !== -1) targetTeam = tid;
    }
    setD({ ...d, active, dMin, targetTeam });
  };

  const onBlockUp = (a: Appointment) => {
    const d = dragRef.current;
    setD(null);
    if (!d || d.id !== a.id) return;
    if (!d.active) {
      openDetail(a);
      return;
    }
    if (d.kind === "move") {
      const start = Math.max(DAY_START_MIN, Math.min(DAY_END_MIN - d.dur, d.start + d.dMin));
      handleDragEnd(a.id, minToHHMM(start), a.tarih, { teamId: d.targetTeam !== d.team ? d.targetTeam : undefined });
    } else {
      const dur = Math.max(30, Math.min(DAY_END_MIN - d.start, d.dur + d.dMin));
      if (dur !== d.dur) handleDragEnd(a.id, a.startTime, a.tarih, { duration: `${Math.round((dur / 60) * 100) / 100}saat` });
    }
  };

  // Bos yere tiklama: o ekip ve (yarim saate yuvarlanmis) saatte yeni plan
  const onTrackClick = (e: RMouseEvent<HTMLDivElement>, row: Row) => {
    if (!isAdmin || row.orphan) return;
    const m = Math.floor(minAt(e.clientX, e.currentTarget) / 30) * 30;
    const start = Math.min(DAY_START_MIN + m, DAY_END_MIN - 60);
    const d = new Date(calendarDate);
    d.setHours(Math.floor(start / 60), start % 60, 0, 0);
    openNewAppointment(d, undefined, row.id, true);
  };

  // Planlanacak isler listesinden birakma
  const onTrackDragOver = (e: DragEvent<HTMLDivElement>, row: Row) => {
    if (!isAdmin || row.orphan || dragState.kind !== "awaiting") return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    const m = Math.floor(minAt(e.clientX, e.currentTarget) / SNAP) * SNAP;
    if (!dropHover || dropHover.team !== row.id || dropHover.min !== m) setDropHover({ team: row.id, min: m });
  };
  const onTrackDrop = (e: DragEvent<HTMLDivElement>, row: Row) => {
    e.preventDefault();
    const job = dragState.job;
    setDropHover(null);
    endDrag();
    if (!job || row.orphan) return;
    const m = Math.floor(minAt(e.clientX, e.currentTarget) / SNAP) * SNAP;
    const start = Math.min(DAY_START_MIN + m, DAY_END_MIN - 60);
    const d = new Date(calendarDate);
    d.setHours(Math.floor(start / 60), start % 60, 0, 0);
    openAssignJob(job, { date: d, teamId: row.id, withTime: true });
  };

  const hourW = 60 * ppm;
  const grid: CSSProperties = {
    backgroundImage: `repeating-linear-gradient(to right, ${colors.border} 0 1px, transparent 1px ${hourW / 2}px, ${colors.border}55 ${hourW / 2}px ${hourW / 2 + 1}px, transparent ${hourW / 2 + 1}px ${hourW}px)`,
  };
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const showNow = dayStr === todayStr && nowMin >= DAY_START_MIN && nowMin <= DAY_END_MIN;
  const hours = Array.from({ length: DAY_MIN / 60 }, (_, i) => DAY_START_MIN / 60 + i);
  const sticky: CSSProperties = { position: "sticky", left: 0, zIndex: 3, background: colors.bgCard2 };

  const dragged = drag?.active ? appts.find((a) => a.id === drag.id) : undefined;

  return (
    <View>
      <View className="rounded-2xl border overflow-hidden" style={{ backgroundColor: colors.bgCard2, borderColor: colors.borderAlt }}>
        {/* Cok ekip olursa takvim sonsuza uzamasin: en fazla ~8 satir, kendi icinde kayar; saat basligi ve ekip adlari sabit */}
        <div ref={ref} style={{ overflow: "auto", maxHeight: isPhone ? 440 : 560, fontFamily: FONT, color: colors.text, userSelect: drag ? "none" : undefined }}>
          <div style={{ width: LABEL_W + trackW, position: "relative" }}>
            {/* Saat basligi */}
            <div style={{ display: "flex", height: HEAD_H, borderBottom: `1px solid ${colors.border}`, position: "sticky", top: 0, zIndex: 6, background: colors.bgCard2 }}>
              <div style={{ ...sticky, zIndex: 7, width: LABEL_W, flexShrink: 0, borderRight: `1px solid ${colors.border}` }} />
              <div style={{ position: "relative", width: trackW }}>
                {hours.map((h, i) => (
                  <div key={h} style={{ position: "absolute", left: i * hourW + 4, top: 7, fontSize: 11, color: colors.textSecondary }}>
                    {pad(h)}:00
                  </div>
                ))}
              </div>
            </div>

            {rows.map((row) => {
              const rowAppts = appts.filter((a) => rowOf(rows, a) === row.id);
              const hover = dropHover?.team === row.id ? dropHover : null;
              return (
                <div key={row.id} data-team-row={row.id} style={{ display: "flex", height: ROW_H, borderBottom: `1px solid ${colors.border}` }}>
                  <TeamLabel row={row} sub={workload(rowAppts)} sticky={sticky} width={LABEL_W} />
                  <div
                    style={{ position: "relative", width: trackW, cursor: isAdmin && !row.orphan ? "pointer" : "default", ...grid, backgroundColor: hover ? `${colors.primary}0F` : undefined }}
                    onClick={(e) => onTrackClick(e, row)}
                    onMouseMove={(e) => {
                      if (!isAdmin || row.orphan || drag) return;
                      if (e.target !== e.currentTarget) return setHoverAdd(null);
                      const m = Math.min(Math.floor(minAt(e.clientX, e.currentTarget) / 30) * 30, DAY_MIN - 60);
                      if (!hoverAdd || hoverAdd.team !== row.id || hoverAdd.min !== m) setHoverAdd({ team: row.id, min: m });
                    }}
                    onMouseLeave={() => setHoverAdd(null)}
                    onDragOver={(e) => onTrackDragOver(e, row)}
                    onDragLeave={() => setDropHover(null)}
                    onDrop={(e) => onTrackDrop(e, row)}
                  >
                    {!hover && !drag && hoverAdd?.team === row.id ? (
                      <div style={{ position: "absolute", left: hoverAdd.min * ppm + 1, top: 5, bottom: 5, width: 60 * ppm - 2, borderRadius: 8, border: `1px dashed ${colors.primary}88`, background: `${colors.primary}0D`, pointerEvents: "none", fontSize: 11, color: colors.primary, padding: "4px 6px", fontWeight: 600, overflow: "hidden", whiteSpace: "nowrap" }}>
                        + {minToHHMM(DAY_START_MIN + hoverAdd.min)}
                      </div>
                    ) : null}
                    {hover ? (
                      <div style={{ position: "absolute", left: hover.min * ppm, top: 5, bottom: 5, width: 60 * ppm, borderRadius: 6, border: `2px dashed ${colors.primary}`, background: `${colors.primary}14`, pointerEvents: "none", fontSize: 11, color: colors.primary, padding: "2px 6px", fontWeight: 600 }}>
                        {minToHHMM(DAY_START_MIN + hover.min)}
                      </div>
                    ) : null}
                    {rowAppts.map((a) => (
                      <Block
                        key={a.id}
                        a={a}
                        left={(startMinOf(a) - DAY_START_MIN) * ppm}
                        width={durMinOf(a) * ppm}
                        color={row.color}
                        todayStr={todayStr}
                        editable={isAdmin && a.status !== "DONE"}
                        faded={drag?.active && drag.id === a.id}
                        onDown={(e, kind) => onBlockDown(e, a, kind)}
                        onMove={(e) => onBlockMove(e, a)}
                        onUp={() => onBlockUp(a)}
                        onCancel={() => setD(null)}
                      />
                    ))}
                  </div>
                </div>
              );
            })}

            {/* Suruklenen blogun hayaleti: hedef ekip satirinda ve yeni saatte */}
            {drag?.active && dragged ? (() => {
              const idx = rows.findIndex((r) => r.id === (drag.kind === "move" ? drag.targetTeam : drag.team));
              const start = drag.kind === "move" ? Math.max(DAY_START_MIN, Math.min(DAY_END_MIN - drag.dur, drag.start + drag.dMin)) : drag.start;
              const dur = drag.kind === "resize" ? Math.max(30, Math.min(DAY_END_MIN - drag.start, drag.dur + drag.dMin)) : drag.dur;
              const color = rows[idx]?.color || colors.primary;
              return (
                <div style={{ position: "absolute", top: HEAD_H + 1 + idx * (ROW_H + 1) + 5, left: LABEL_W + (start - DAY_START_MIN) * ppm, width: dur * ppm, height: ROW_H - 10, borderRadius: 8, background: `${color}40`, border: `2px solid ${color}`, pointerEvents: "none", zIndex: 5, padding: "3px 7px", fontSize: 11, fontWeight: 700, color: colors.text, boxShadow: "0 6px 16px rgba(0,0,0,0.18)" }}>
                  {minToHHMM(start)} – {minToHHMM(start + dur)}
                  <div style={{ fontWeight: 600, fontSize: 12, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{dragged.customerName}</div>
                </div>
              );
            })() : null}

            {showNow ? (
              <div style={{ position: "absolute", top: HEAD_H, bottom: 0, left: LABEL_W + (nowMin - DAY_START_MIN) * ppm, width: 2, background: colors.danger, zIndex: 2, pointerEvents: "none" }} />
            ) : null}
          </div>
        </div>
      </View>
      {isAdmin ? <Hint text={t("sch.boardHintDay")} /> : null}
    </View>
  );
}

function Block(props: {
  a: Appointment;
  left: number;
  width: number;
  color: string;
  todayStr: string;
  editable: boolean;
  faded?: boolean;
  onDown: (e: RPointerEvent<HTMLDivElement>, kind: "move" | "resize") => void;
  onMove: (e: RPointerEvent<HTMLDivElement>) => void;
  onUp: () => void;
  onCancel: () => void;
}) {
  const { colors } = useTheme();
  const { a, left, width, color, todayStr, editable, faded } = props;
  const done = a.status === "DONE";
  const overdue = !done && a.tarih < todayStr;
  const start = startMinOf(a);
  const end = start + durMinOf(a);
  const narrow = width < 80;
  return (
    <div
      title={`${a.startTime}–${minToHHMM(end)} · ${a.customerName} · ${a.tur}`}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => props.onDown(e, "move")}
      onPointerMove={props.onMove}
      onPointerUp={props.onUp}
      onPointerCancel={props.onCancel}
      style={{
        position: "absolute", left: left + 1, top: 5, width: Math.max(width - 2, 18), height: 50,
        borderRadius: 8, background: `${color}24`, borderLeft: `3px solid ${overdue ? colors.danger : color}`,
        padding: "4px 8px", boxSizing: "border-box", overflow: "hidden",
        cursor: editable ? "grab" : "pointer", opacity: faded ? 0.35 : done ? 0.55 : 1,
        touchAction: editable ? "none" : "auto", zIndex: 1,
      }}
    >
      {narrow ? (
        <div style={{ fontSize: 11, fontWeight: 700, color: colors.textSecondary, whiteSpace: "nowrap" }}>{a.startTime}</div>
      ) : null}
      <div style={{ fontSize: 12, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", color: overdue ? colors.danger : colors.text }}>
        {done ? "✓ " : overdue ? "⚠ " : ""}{a.customerName}
      </div>
      {!narrow ? (
        <div style={{ fontSize: 11, color: colors.textSecondary, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", marginTop: 1 }}>
          {a.startTime}–{minToHHMM(end)} · {a.tur}
        </div>
      ) : null}
      {editable ? (
        <div
          onPointerDown={(e) => props.onDown(e, "resize")}
          onPointerMove={props.onMove}
          onPointerUp={props.onUp}
          style={{ position: "absolute", right: 0, top: 0, bottom: 0, width: 8, cursor: "ew-resize" }}
        />
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------- Hafta / 3 gun

function WeekBoard() {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const {
    filteredAppointments, visibleRange, isAdmin, isPhone, todayStr,
    openNewAppointment, openDetail, openAssignJob, handleDragEnd, openDay,
  } = useSchedule();
  const days: string[] = [];
  for (let d = strToDate(visibleRange.from); dateToStr(d) <= visibleRange.to; d.setDate(d.getDate() + 1)) days.push(dateToStr(d));
  const appts = filteredAppointments.filter((a) => a.tarih >= visibleRange.from && a.tarih <= visibleRange.to);
  const rows = useRows(appts);
  const [hoverCell, setHoverCell] = useState<string | null>(null);
  const [hoverAddCell, setHoverAddCell] = useState<string | null>(null);
  const workload = useWorkload();

  if (rows.length === 0) return <EmptyTeams />;

  const LABEL_W = isPhone ? 100 : 156;
  const MAX_CHIPS = isPhone ? 2 : 3;
  const dayShort = [t("dayShort.sun"), t("dayShort.mon"), t("dayShort.tue"), t("dayShort.wed"), t("dayShort.thu"), t("dayShort.fri"), t("dayShort.sat")];
  const cols = `${LABEL_W}px repeat(${days.length}, minmax(${isPhone ? 96 : 110}px, 1fr))`;

  const accepts = () => isAdmin && (dragState.kind === "awaiting" || dragState.kind === "planned");
  const onDrop = (e: DragEvent<HTMLDivElement>, row: Row, day: string) => {
    e.preventDefault();
    const { job, kind } = dragState;
    setHoverCell(null);
    endDrag();
    if (!job || row.orphan) return;
    if (kind === "awaiting") openAssignJob(job, { date: strToDate(day), teamId: row.id });
    else handleDragEnd(job.id, job.startTime, day, { teamId: row.id !== job.ekipId ? row.id : undefined });
  };

  const cellBase: CSSProperties = { borderRight: `1px solid ${colors.border}`, borderBottom: `1px solid ${colors.border}` };

  return (
    <View>
      <View className="rounded-2xl border overflow-hidden" style={{ backgroundColor: colors.bgCard2, borderColor: colors.borderAlt }}>
        <div style={{ overflow: "auto", maxHeight: isPhone ? 460 : 600, fontFamily: FONT, color: colors.text }}>
          <div style={{ display: "grid", gridTemplateColumns: cols, minWidth: "100%" }}>
            {/* Baslik: gunler */}
            <div style={{ ...cellBase, position: "sticky", left: 0, top: 0, zIndex: 4, background: colors.bgCard2 }} />
            {days.map((day) => {
              const d = strToDate(day);
              const isToday = day === todayStr;
              return (
                <div
                  key={day}
                  onClick={() => openDay(d)}
                  title={t("sch.openDay")}
                  style={{ ...cellBase, position: "sticky", top: 0, zIndex: 3, padding: "8px 6px", textAlign: "center", cursor: "pointer", fontSize: 12, fontWeight: 600, color: isToday ? colors.primary : colors.textSecondary, background: isToday ? `color-mix(in srgb, ${colors.primary} 10%, ${colors.bgCard2})` : colors.bgCard2 }}
                >
                  {dayShort[d.getDay()]} {d.getDate()}
                </div>
              );
            })}

            {rows.map((row) => (
              <RowCells key={row.id}>
                <TeamLabel
                  row={row}
                  sub={workload(appts.filter((a) => rowOf(rows, a) === row.id))}
                  sticky={{ ...cellBase, position: "sticky", left: 0, zIndex: 2, background: colors.bgCard2 }}
                  width={LABEL_W}
                />
                {days.map((day) => {
                  const key = `${row.id}|${day}`;
                  const list = appts
                    .filter((a) => a.tarih === day && rowOf(rows, a) === row.id)
                    .sort((a, b) => a.startTime.localeCompare(b.startTime));
                  const hover = hoverCell === key;
                  return (
                    <div
                      key={key}
                      onClick={() => !row.orphan && openNewAppointment(strToDate(day), undefined, row.id)}
                      onMouseEnter={() => isAdmin && !row.orphan && setHoverAddCell(key)}
                      onMouseLeave={() => setHoverAddCell((k) => (k === key ? null : k))}
                      onDragOver={(e) => {
                        if (!accepts() || row.orphan) return;
                        e.preventDefault();
                        if (hoverCell !== key) setHoverCell(key);
                      }}
                      onDragLeave={() => hover && setHoverCell(null)}
                      onDrop={(e) => onDrop(e, row, day)}
                      style={{
                        ...cellBase, minHeight: 64, padding: 4, display: "flex", flexDirection: "column", gap: 3,
                        cursor: isAdmin && !row.orphan ? "pointer" : "default",
                        background: hover ? `${colors.primary}14` : day === todayStr ? `${colors.primary}08` : undefined,
                        outline: hover ? `2px dashed ${colors.primary}` : undefined, outlineOffset: -3,
                      }}
                    >
                      {list.slice(0, MAX_CHIPS).map((a) => {
                        const done = a.status === "DONE";
                        const overdue = !done && a.tarih < todayStr;
                        const editable = isAdmin && !done;
                        return (
                          <div
                            key={a.id}
                            draggable={editable}
                            onDragStart={(e) => {
                              startDrag(a, "planned");
                              e.dataTransfer.effectAllowed = "move";
                              e.dataTransfer.setData("text/plain", String(a.id));
                            }}
                            onDragEnd={() => {
                              endDrag();
                              setHoverCell(null);
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                              openDetail(a);
                            }}
                            title={`${a.startTime} · ${a.customerName} · ${a.tur}`}
                            style={{
                              borderRadius: 6, background: `${row.color}22`, borderLeft: `3px solid ${overdue ? colors.danger : row.color}`,
                              padding: "3px 6px", fontSize: 11.5, lineHeight: "15px", cursor: editable ? "grab" : "pointer",
                              opacity: done ? 0.55 : 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
                            }}
                          >
                            <span style={{ fontWeight: 700, color: colors.textSecondary }}>{a.startTime}</span>{" "}
                            <span style={{ fontWeight: 600, color: overdue ? colors.danger : colors.text }}>{done ? "✓ " : ""}{a.customerName}</span>
                          </div>
                        );
                      })}
                      {hoverAddCell === key && !hover && list.length < MAX_CHIPS ? (
                        <div style={{ fontSize: 11, fontWeight: 600, color: colors.primary, border: `1px dashed ${colors.primary}88`, borderRadius: 6, padding: "3px 6px", pointerEvents: "none" }}>
                          + {t("sch.addHere")}
                        </div>
                      ) : null}
                      {list.length > MAX_CHIPS ? (
                        <div
                          onClick={(e) => {
                            e.stopPropagation();
                            openDay(strToDate(day));
                          }}
                          style={{ fontSize: 11, fontWeight: 600, color: colors.primary, padding: "0 4px", cursor: "pointer" }}
                        >
                          +{list.length - MAX_CHIPS} {t("sch.more")}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </RowCells>
            ))}
          </div>
        </div>
      </View>
      {isAdmin ? <Hint text={t("sch.boardHintWeek")} /> : null}
    </View>
  );
}

/** Grid icinde satir hucrelerini gruplamak icin (display: contents) */
function RowCells({ children }: { children: ReactNode }) {
  return <div style={{ display: "contents" }}>{children}</div>;
}
