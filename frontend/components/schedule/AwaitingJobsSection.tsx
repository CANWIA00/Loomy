import { useState, type ReactNode } from "react";
import { View, Text, TouchableOpacity, ScrollView, Platform } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import type { Appointment } from "../../apiclient/appointments";
import { useTheme } from "../../contexts/ThemeContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { useAuth } from "../../contexts/AuthContext";
import { strToDate, formatIsoDate } from "../../utils/date";
import { useSchedule } from "./ScheduleContext";
import { startDrag, endDrag } from "./dragState";

const FORM_PREVIEW = 3;

/**
 * Bekleyen isler iki ayri kutuda (farkli asamalar, farkli kisiler):
 * 1) Servis formu bekleyenler: planlanmis, tarihi gecmis, formu girilmemis -> isi kapatmak.
 *    Kompakt satirlar (musteri · tarih · ekip + kucuk "Form" butonu); ilk 3, gerisi "Tumunu goster".
 * 2) Atanmamis servisler: ekip/gun bekliyor -> isi dagitmak. "Ekibe ata" (web'de takvime surukle).
 * sidebar: genis ekranda takvimin yaninda. collapsible: telefonda tek satira kapanir.
 */
export default function AwaitingJobsSection({ sidebar = false, collapsible = false }: { sidebar?: boolean; collapsible?: boolean }) {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";
  const router = useRouter();
  const { awaitingJobs, overdueJobs, openAssignJob, requestCancelJob, openManualJob, openDetail } = useSchedule();
  const [expanded, setExpanded] = useState(!collapsible);
  const [showAllForms, setShowAllForms] = useState(false);
  const [moreOpen, setMoreOpen] = useState<number | null>(null);
  const canDrag = Platform.OS === "web" && isAdmin;

  const formJobs = [...overdueJobs].sort((a, b) => (a.tarih !== b.tarih ? a.tarih.localeCompare(b.tarih) : a.startTime.localeCompare(b.startTime)));
  const unassigned = [...awaitingJobs].sort((a, b) => (a.createdAt || "").localeCompare(b.createdAt || ""));
  const total = formJobs.length + unassigned.length;

  const totalOf = (job: Appointment) => {
    const sums: Record<string, number> = {};
    (job.quoteLines || []).forEach((l) => {
      const cur = l.currency || "TRY";
      sums[cur] = (sums[cur] || 0) + (Number(l.quantity) || 0) * (Number(l.unitPrice) || 0);
    });
    const sym: Record<string, string> = { TRY: "₺", USD: "$", EUR: "€", GBP: "£" };
    return Object.entries(sums).filter(([, v]) => v > 0)
      .map(([c, v]) => `${v.toLocaleString("tr-TR", { minimumFractionDigits: 0, maximumFractionDigits: 2 })} ${sym[c] || c}`).join(" + ");
  };
  const daysSince = (iso?: string) => (iso ? Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86400000)) : 0);
  const openServiceForm = (id: number) => router.push({ pathname: "/services", params: { fromJob: String(id) } });
  const dayShort = [t("dayShort.sun"), t("dayShort.mon"), t("dayShort.tue"), t("dayShort.wed"), t("dayShort.thu"), t("dayShort.fri"), t("dayShort.sat")];
  const twoCol = !sidebar && !collapsible;

  // --- Telefonda kapali: tek satir ozet
  if (collapsible && !expanded) {
    return (
      <TouchableOpacity
        className="rounded-2xl border px-4 h-12 mb-4 flex-row items-center"
        style={{ backgroundColor: colors.bgCard2, borderColor: formJobs.length ? colors.danger + "55" : unassigned.length ? colors.warning + "55" : colors.borderAlt }}
        onPress={() => setExpanded(true)}
        accessibilityRole="button"
        accessibilityState={{ expanded: false }}
      >
        <Ionicons name="hourglass-outline" size={16} color={total ? colors.warning : colors.textMuted} />
        <Text className="text-sm font-semibold ml-2 flex-1" style={{ color: colors.text }} numberOfLines={1}>
          {total === 0 ? t("sch.queueEmpty") : null}
          {unassigned.length ? t("sch.sumAwaiting", { n: String(unassigned.length) }) : null}
          {unassigned.length && formJobs.length ? "  ·  " : null}
          {formJobs.length ? <Text style={{ color: colors.danger }}>{t("sch.sumOverdue", { n: String(formJobs.length) })}</Text> : null}
        </Text>
        <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
      </TouchableOpacity>
    );
  }

  const header = (icon: any, color: string, title: string, count: number, right?: ReactNode, onPress?: () => void) => (
    <View className="flex-row items-center justify-between">
      <TouchableOpacity className="flex-row items-center flex-1" onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? "button" : undefined}>
        <Ionicons name={icon} size={17} color={color} />
        <Text className="font-semibold text-[15px] ml-2" style={{ color: colors.text }} numberOfLines={1}>{title}</Text>
        <View className="ml-2 px-2 py-0.5 rounded-full" style={{ backgroundColor: color + "22" }}>
          <Text className="text-xs font-semibold" style={{ color }}>{count}</Text>
        </View>
        {onPress ? <Ionicons name="chevron-up" size={15} color={colors.textMuted} style={{ marginLeft: 6 }} /> : null}
      </TouchableOpacity>
      {right}
    </View>
  );

  // ---------------- 1) Servis formu bekleyenler: kompakt satirlar
  const formRow = (job: Appointment, last: boolean) => {
    const d = strToDate(job.tarih);
    return (
      <View
        key={job.id}
        className="flex-row items-center py-2.5"
        style={[!last && !twoCol ? { borderBottomWidth: 1, borderBottomColor: colors.border } : null, twoCol ? { flexBasis: 300, flexGrow: 1 } : null]}
      >
        <View className="w-1.5 h-1.5 rounded-full mr-2.5" style={{ backgroundColor: colors.danger }} />
        <TouchableOpacity className="flex-1 pr-2" onPress={() => openDetail(job)} accessibilityRole="button" activeOpacity={0.7}>
          <Text className="text-sm font-semibold" style={{ color: colors.text }} numberOfLines={1}>{job.customerName}</Text>
          <Text className="text-xs mt-0.5" style={{ color: colors.textSecondary }} numberOfLines={1}>
            {dayShort[d.getDay()]} {formatIsoDate(job.tarih)} · {job.ekip}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          className="h-8 px-2.5 rounded-lg flex-row items-center"
          style={{ backgroundColor: colors.success + "1A" }}
          onPress={() => openServiceForm(job.id)}
          accessibilityRole="button"
          accessibilityLabel={t("sch.createServiceForm")}
        >
          <Ionicons name="construct-outline" size={13} color={colors.success} />
          <Text className="text-xs font-semibold ml-1" style={{ color: colors.success }}>{t("sch.formShort")}</Text>
        </TouchableOpacity>
      </View>
    );
  };

  const shownForms = showAllForms ? formJobs : formJobs.slice(0, FORM_PREVIEW);
  const formBox = formJobs.length ? (
    <View className="rounded-2xl border px-4 pt-3.5 pb-2" style={{ backgroundColor: colors.bgCard2, borderColor: colors.danger + "40" }}>
      {/* Telefonda kapatma oku en ustteki kutuda */}
      {header("alert-circle-outline", colors.danger, t("sch.overdueTitle"), formJobs.length, undefined, collapsible ? () => setExpanded(false) : undefined)}
      <Text className="text-xs mt-1 mb-1" style={{ color: colors.textSecondary }}>{t("sch.overdueHint")}</Text>
      <ScrollView style={{ maxHeight: showAllForms ? 320 : undefined }} nestedScrollEnabled indicatorStyle={colors.indicatorBg as any}>
        <View className={twoCol ? "flex-row flex-wrap" : ""} style={twoCol ? { columnGap: 24 } : undefined}>
          {shownForms.map((j, i) => formRow(j, i === shownForms.length - 1))}
        </View>
      </ScrollView>
      {formJobs.length > FORM_PREVIEW ? (
        <TouchableOpacity className="py-2 items-center" onPress={() => setShowAllForms((v) => !v)} accessibilityRole="button">
          <Text className="text-xs font-semibold" style={{ color: colors.primary }}>
            {showAllForms ? t("sch.showLess") : t("sch.showAll", { n: String(formJobs.length) })}
          </Text>
        </TouchableOpacity>
      ) : null}
    </View>
  ) : null;

  // ---------------- 2) Atanmamis servisler: kartlar
  const unassignedCard = (job: Appointment) => {
    const notes = (job.notes || "").split("\n").filter(Boolean);
    const note = notes.slice(job.quoteId ? 1 : 0).join("  ") || notes[0];
    const amount = totalOf(job);
    const days = daysSince(job.createdAt);
    const more = moreOpen === job.id;
    const body = (
      <View className="rounded-xl p-3" style={{ backgroundColor: colors.bg }}>
        <View className="flex-row items-start">
          {canDrag ? (
            <View className="mr-2 mt-0.5" accessibilityLabel={t("sch.dragToPlan")}>
              <Ionicons name="reorder-three" size={18} color={colors.textMuted} />
            </View>
          ) : null}
          <TouchableOpacity className="flex-1" onPress={() => openDetail(job)} accessibilityRole="button" activeOpacity={0.7}>
            <View className="flex-row items-center gap-2">
              <Text className="text-sm font-semibold flex-shrink" style={{ color: colors.text }} numberOfLines={1}>{job.customerName}</Text>
              {job.quoteId ? (
                <View className="px-1.5 py-0.5 rounded-md" style={{ backgroundColor: colors.success + "1F" }}>
                  <Text className="text-[10px] font-semibold" style={{ color: colors.success }}>{t("sch.fromQuote")}</Text>
                </View>
              ) : null}
            </View>
            <Text className="text-xs mt-0.5" style={{ color: colors.textSecondary }} numberOfLines={1}>{job.tur}</Text>
            {note ? <Text className="text-xs mt-1" style={{ color: colors.textSecondary }} numberOfLines={2}>{note}</Text> : null}
            <View className="flex-row items-center flex-wrap gap-x-3 mt-1.5">
              <View className="flex-row items-center">
                <Ionicons name="time-outline" size={12} color={days >= 3 ? colors.danger : colors.textSecondary} />
                <Text className="text-xs ml-1" style={{ color: days >= 3 ? colors.danger : colors.textSecondary }}>
                  {days === 0 ? t("sch.waitingToday") : t("sch.waitingDays", { n: String(days) })}
                </Text>
              </View>
              {amount ? <Text className="text-xs font-semibold" style={{ color: colors.text }}>{amount}</Text> : null}
            </View>
          </TouchableOpacity>
        </View>
        {isAdmin ? (
          <>
            <View className="flex-row items-center gap-2 mt-3">
              <TouchableOpacity
                className="flex-1 h-9 rounded-lg flex-row items-center justify-center"
                style={{ backgroundColor: colors.primary }}
                onPress={() => openAssignJob(job)}
                accessibilityRole="button"
              >
                <Ionicons name="calendar-outline" size={14} color="white" />
                <Text className="text-xs font-semibold ml-1.5" style={{ color: "white" }}>{t("sch.assignJob")}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                className="h-9 w-9 rounded-lg items-center justify-center"
                style={{ backgroundColor: more ? colors.primary + "1F" : colors.bgInput }}
                onPress={() => setMoreOpen(more ? null : job.id)}
                accessibilityRole="button"
                accessibilityLabel={t("common.more")}
                accessibilityState={{ expanded: more }}
              >
                <Ionicons name="ellipsis-horizontal" size={16} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            {more ? (
              <View className="flex-row gap-2 mt-2">
                <TouchableOpacity
                  className="flex-1 h-9 rounded-lg flex-row items-center justify-center"
                  style={{ backgroundColor: colors.success + "1A" }}
                  onPress={() => openServiceForm(job.id)}
                  accessibilityRole="button"
                >
                  <Ionicons name="construct-outline" size={14} color={colors.success} />
                  <Text className="text-xs font-medium ml-1.5" style={{ color: colors.success }}>{t("sch.serviceFormShort")}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  className="flex-1 h-9 rounded-lg flex-row items-center justify-center"
                  style={{ backgroundColor: colors.danger + "14" }}
                  onPress={() => requestCancelJob(job)}
                  accessibilityRole="button"
                >
                  <Ionicons name="close" size={14} color={colors.danger} />
                  <Text className="text-xs font-medium ml-1.5" style={{ color: colors.danger }}>{t("sch.cancelJob")}</Text>
                </TouchableOpacity>
              </View>
            ) : null}
          </>
        ) : null}
      </View>
    );
    if (!canDrag) return <View key={job.id} style={twoCol ? { flexBasis: 280, flexGrow: 1 } : undefined}>{body}</View>;
    return (
      <div
        key={job.id}
        draggable
        onDragStart={(e) => {
          startDrag(job, "awaiting");
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", String(job.id));
        }}
        onDragEnd={endDrag}
        title={t("sch.dragToPlan")}
        style={{ cursor: "grab", ...(twoCol ? { flexBasis: 280, flexGrow: 1 } : {}) }}
      >
        {body}
      </div>
    );
  };

  const unassignedBox = (
    <View className="rounded-2xl border p-4" style={{ backgroundColor: colors.bgCard2, borderColor: unassigned.length ? colors.warning + "55" : colors.borderAlt }}>
      {header(
        "hourglass-outline",
        unassigned.length ? colors.warning : colors.textMuted,
        t("sch.awaitingTitle"),
        unassigned.length,
        isAdmin ? (
          <TouchableOpacity
            className={`flex-row items-center justify-center h-8 ${sidebar ? "w-8" : "px-3"} rounded-lg border border-dashed`}
            style={{ borderColor: colors.primary, backgroundColor: colors.primary + "0A" }}
            onPress={openManualJob}
            accessibilityRole="button"
            accessibilityLabel={t("sch.addJob")}
            {...({ title: t("sch.addJob") } as any)}
          >
            <Ionicons name="add" size={sidebar ? 16 : 14} color={colors.primary} />
            {sidebar ? null : <Text className="text-xs font-medium ml-1" style={{ color: colors.primary }}>{t("sch.addJob")}</Text>}
          </TouchableOpacity>
        ) : undefined,
        collapsible && !formJobs.length ? () => setExpanded(false) : undefined
      )}
      {unassigned.length === 0 ? (
        <Text className="text-xs mt-2" style={{ color: colors.textSecondary }}>{t("sch.awaitingEmpty")}</Text>
      ) : (
        <ScrollView className="mt-3" style={{ maxHeight: sidebar ? 560 : 420 }} nestedScrollEnabled showsVerticalScrollIndicator indicatorStyle={colors.indicatorBg as any}>
          <View className={twoCol ? "flex-row flex-wrap gap-2" : "gap-2"}>{unassigned.map(unassignedCard)}</View>
        </ScrollView>
      )}
    </View>
  );

  return (
    <View className={`gap-3 ${sidebar ? "" : "mb-4"}`}>
      {formBox}
      {unassignedBox}
    </View>
  );
}
