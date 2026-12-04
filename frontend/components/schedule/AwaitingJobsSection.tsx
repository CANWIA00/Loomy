import { useState } from "react";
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

/**
 * Is kuyrugu: dagitilmayi bekleyen her sey tek yerde.
 * 1) Planlanacak isler: kabul edilen teklifler + elle eklenenler. Ana islem "Planla" (veya
 *    web'de takvime surukle); seyrek islemler (servis formu, iptal) "..." altinda.
 * 2) Servis formu bekleyenler: tarihi gecmis ama servis formu girilmemis isler. Takvimde
 *    geri gitmeden gorunsun diye burada.
 * sidebar: genis ekranda takvimin yaninda dar sutun. collapsible: telefonda tek satira kapanir.
 */
export default function AwaitingJobsSection({ sidebar = false, collapsible = false }: { sidebar?: boolean; collapsible?: boolean }) {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";
  const router = useRouter();
  const { awaitingJobs, overdueJobs, openAssignJob, requestCancelJob, openManualJob, openDetail } = useSchedule();
  const [expanded, setExpanded] = useState(!collapsible);
  const [moreOpen, setMoreOpen] = useState<number | null>(null);
  const canDrag = Platform.OS === "web" && isAdmin;
  const total = awaitingJobs.length + overdueJobs.length;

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

  // --- Telefonda kapali: tek satir ozet
  if (collapsible && !expanded) {
    return (
      <TouchableOpacity
        className="rounded-2xl border px-4 h-12 mb-4 flex-row items-center"
        style={{ backgroundColor: colors.bgCard2, borderColor: total ? colors.warning + "66" : colors.borderAlt }}
        onPress={() => setExpanded(true)}
        accessibilityRole="button"
        accessibilityState={{ expanded: false }}
      >
        <Ionicons name="hourglass-outline" size={16} color={awaitingJobs.length ? colors.warning : colors.textMuted} />
        <Text className="text-sm font-semibold ml-2 flex-1" style={{ color: colors.text }} numberOfLines={1}>
          {awaitingJobs.length ? t("sch.sumAwaiting", { n: String(awaitingJobs.length) }) : t("sch.queueEmpty")}
          {overdueJobs.length ? (
            <Text style={{ color: colors.danger }}>{`  ·  ${t("sch.sumOverdue", { n: String(overdueJobs.length) })}`}</Text>
          ) : null}
        </Text>
        <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
      </TouchableOpacity>
    );
  }

  const awaitingCard = (job: Appointment) => {
    const notes = (job.notes || "").split("\n").filter(Boolean);
    const note = notes.slice(job.quoteId ? 1 : 0).join("  ") || notes[0];
    const amount = totalOf(job);
    const days = daysSince(job.createdAt);
    const more = moreOpen === job.id;
    const card = (
      <View className="rounded-xl border p-3" style={{ backgroundColor: colors.bg, borderColor: colors.border }}>
        <View className="flex-row items-start">
          {canDrag ? (
            <View className="mr-2 mt-0.5" accessibilityLabel={t("sch.dragToPlan")}>
              <Ionicons name="reorder-three" size={18} color={colors.textMuted} />
            </View>
          ) : null}
          <TouchableOpacity className="flex-1" onPress={() => openDetail(job)} accessibilityRole="button" activeOpacity={0.7}>
            <View className="flex-row items-center flex-wrap gap-x-2">
              <Text className="text-sm font-semibold" style={{ color: colors.text }} numberOfLines={1}>{job.customerName}</Text>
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
        ) : null}
        {isAdmin && more ? (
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
      </View>
    );
    if (!canDrag) return <View key={job.id}>{card}</View>;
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
        style={{ cursor: "grab" }}
      >
        {card}
      </div>
    );
  };

  const overdueCard = (job: Appointment) => {
    const d = strToDate(job.tarih);
    return (
      <View key={job.id} className="rounded-xl border p-3" style={{ backgroundColor: colors.bg, borderColor: colors.danger + "55" }}>
        <TouchableOpacity onPress={() => openDetail(job)} accessibilityRole="button" activeOpacity={0.7}>
          <Text className="text-sm font-semibold" style={{ color: colors.text }} numberOfLines={1}>{job.customerName}</Text>
          <Text className="text-xs mt-0.5" style={{ color: colors.textSecondary }} numberOfLines={1}>{job.tur} · {job.ekip}</Text>
          <View className="flex-row items-center mt-1">
            <Ionicons name="alert-circle" size={12} color={colors.danger} />
            <Text className="text-xs ml-1" style={{ color: colors.danger }}>
              {dayShort[d.getDay()]} {formatIsoDate(job.tarih)} · {job.startTime}
            </Text>
          </View>
        </TouchableOpacity>
        <TouchableOpacity
          className="h-9 mt-3 rounded-lg flex-row items-center justify-center"
          style={{ backgroundColor: colors.success }}
          onPress={() => openServiceForm(job.id)}
          accessibilityRole="button"
        >
          <Ionicons name="construct-outline" size={14} color="white" />
          <Text className="text-xs font-semibold ml-1.5" style={{ color: "white" }}>{t("sch.createServiceForm")}</Text>
        </TouchableOpacity>
      </View>
    );
  };

  const twoCol = !sidebar && !collapsible;

  return (
    <View className={`rounded-2xl border p-4 ${sidebar ? "" : "mb-4"}`} style={{ backgroundColor: colors.bgCard2, borderColor: awaitingJobs.length ? colors.warning + "66" : colors.borderAlt }}>
      {/* Planlanacak isler */}
      <View className="flex-row items-center justify-between mb-2">
        <TouchableOpacity
          className="flex-row items-center flex-1"
          onPress={() => collapsible && setExpanded(false)}
          disabled={!collapsible}
          accessibilityRole="button"
        >
          <Ionicons name="hourglass-outline" size={18} color={awaitingJobs.length ? colors.warning : colors.textMuted} />
          <Text className="font-semibold text-base ml-2" style={{ color: colors.text }}>{t("sch.awaitingTitle")}</Text>
          <View className="ml-2 px-2 py-0.5 rounded-full" style={{ backgroundColor: (awaitingJobs.length ? colors.warning : colors.textMuted) + "22" }}>
            <Text className="text-xs font-semibold" style={{ color: awaitingJobs.length ? colors.warning : colors.textMuted }}>{awaitingJobs.length}</Text>
          </View>
          {collapsible ? <Ionicons name="chevron-up" size={16} color={colors.textMuted} style={{ marginLeft: 6 }} /> : null}
        </TouchableOpacity>
        {isAdmin && (
          <TouchableOpacity
            className="flex-row items-center h-8 px-3 rounded-lg border border-dashed"
            style={{ borderColor: colors.primary, backgroundColor: colors.primary + "0A" }}
            onPress={openManualJob}
            accessibilityRole="button"
          >
            <Ionicons name="add" size={14} color={colors.primary} />
            <Text className="text-xs font-medium ml-1" style={{ color: colors.primary }}>{t("sch.addJob")}</Text>
          </TouchableOpacity>
        )}
      </View>

      {awaitingJobs.length === 0 ? (
        <Text className="text-xs" style={{ color: colors.textSecondary }}>{t("sch.awaitingEmpty")}</Text>
      ) : (
        <ScrollView className="mt-1" style={{ maxHeight: sidebar ? 520 : 400 }} nestedScrollEnabled showsVerticalScrollIndicator indicatorStyle={colors.indicatorBg as any}>
          <View className={twoCol ? "flex-row flex-wrap gap-2" : "gap-2"}>
            {awaitingJobs.map((job) => (twoCol ? <View key={job.id} style={{ flexBasis: 280, flexGrow: 1 }}>{awaitingCard(job)}</View> : awaitingCard(job)))}
          </View>
        </ScrollView>
      )}

      {/* Servis formu bekleyenler (gecikmis) */}
      {overdueJobs.length > 0 ? (
        <View className="mt-4 pt-4" style={{ borderTopWidth: 1, borderTopColor: colors.border }}>
          <View className="flex-row items-center mb-2">
            <Ionicons name="alert-circle-outline" size={18} color={colors.danger} />
            <Text className="font-semibold text-base ml-2" style={{ color: colors.text }}>{t("sch.overdueTitle")}</Text>
            <View className="ml-2 px-2 py-0.5 rounded-full" style={{ backgroundColor: colors.danger + "22" }}>
              <Text className="text-xs font-semibold" style={{ color: colors.danger }}>{overdueJobs.length}</Text>
            </View>
          </View>
          <Text className="text-xs mb-2" style={{ color: colors.textSecondary }}>{t("sch.overdueHint")}</Text>
          <ScrollView style={{ maxHeight: sidebar ? 360 : 300 }} nestedScrollEnabled showsVerticalScrollIndicator indicatorStyle={colors.indicatorBg as any}>
            <View className={twoCol ? "flex-row flex-wrap gap-2" : "gap-2"}>
              {overdueJobs.map((job) => (twoCol ? <View key={job.id} style={{ flexBasis: 280, flexGrow: 1 }}>{overdueCard(job)}</View> : overdueCard(job)))}
            </View>
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}
