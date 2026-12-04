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

type Filter = "all" | "unassigned" | "form";
type Item = { kind: "unassigned" | "form"; job: Appointment };

/**
 * Bekleyen servisler: tek liste, her kartta durum etiketi.
 * - Atanmamis: ekip/gun bekliyor -> "Ekibe ata" (web'de takvime surukle); seyrek islemler "..." altinda
 * - Form bekliyor: tarihi gecmis, servis formu girilmemis -> "Servis formu olustur"
 * En acil ustte: once form bekleyenler (en eski tarih), sonra en uzun suredir atanmamis olanlar.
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
  const [filter, setFilter] = useState<Filter>("all");
  const [moreOpen, setMoreOpen] = useState<number | null>(null);
  const canDrag = Platform.OS === "web" && isAdmin;

  const formItems: Item[] = [...overdueJobs]
    .sort((a, b) => (a.tarih !== b.tarih ? a.tarih.localeCompare(b.tarih) : a.startTime.localeCompare(b.startTime)))
    .map((job) => ({ kind: "form", job }));
  const unassignedItems: Item[] = [...awaitingJobs]
    .sort((a, b) => (a.createdAt || "").localeCompare(b.createdAt || ""))
    .map((job) => ({ kind: "unassigned", job }));
  const total = formItems.length + unassignedItems.length;
  // Suzgec yalnizca iki tur birlikte varken gorunur; biri bitince secili suzgec bos liste gostermesin
  const showFilters = unassignedItems.length > 0 && formItems.length > 0;
  const active: Filter = showFilters ? filter : "all";
  const items = active === "form" ? formItems : active === "unassigned" ? unassignedItems : [...formItems, ...unassignedItems];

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

  const summary = (
    <>
      {unassignedItems.length ? t("sch.sumAwaiting", { n: String(unassignedItems.length) }) : ""}
      {unassignedItems.length && formItems.length ? "  ·  " : ""}
      {formItems.length ? <Text style={{ color: colors.danger }}>{t("sch.sumOverdue", { n: String(formItems.length) })}</Text> : null}
      {total === 0 ? t("sch.queueEmpty") : ""}
    </>
  );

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
        <Ionicons name="hourglass-outline" size={16} color={total ? colors.warning : colors.textMuted} />
        <Text className="text-sm font-semibold ml-2 flex-1" style={{ color: colors.text }} numberOfLines={1}>{summary}</Text>
        <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
      </TouchableOpacity>
    );
  }

  const badge = (kind: Item["kind"]) => {
    const color = kind === "form" ? colors.danger : colors.warning;
    return (
      <View className="flex-row items-center px-2 py-0.5 rounded-full" style={{ backgroundColor: color + "1F" }}>
        <View className="w-1.5 h-1.5 rounded-full mr-1" style={{ backgroundColor: color }} />
        <Text className="text-[11px] font-semibold" style={{ color }}>{kind === "form" ? t("sch.badgeFormPending") : t("sch.awaitingBadge")}</Text>
      </View>
    );
  };

  const card = ({ kind, job }: Item) => {
    const form = kind === "form";
    const notes = (job.notes || "").split("\n").filter(Boolean);
    const note = form ? "" : notes.slice(job.quoteId ? 1 : 0).join("  ") || notes[0];
    const amount = form ? "" : totalOf(job);
    const days = daysSince(job.createdAt);
    const more = moreOpen === job.id;
    const draggable = canDrag && !form;
    const d = form ? strToDate(job.tarih) : null;

    const body = (
      <View className="rounded-xl border p-3" style={{ backgroundColor: colors.bg, borderColor: form ? colors.danger + "55" : colors.border }}>
        <View className="flex-row items-start">
          {draggable ? (
            <View className="mr-2 mt-0.5" accessibilityLabel={t("sch.dragToPlan")}>
              <Ionicons name="reorder-three" size={18} color={colors.textMuted} />
            </View>
          ) : null}
          <TouchableOpacity className="flex-1" onPress={() => openDetail(job)} accessibilityRole="button" activeOpacity={0.7}>
            <View className="flex-row items-center justify-between gap-2">
              <Text className="text-sm font-semibold flex-1" style={{ color: colors.text }} numberOfLines={1}>{job.customerName}</Text>
              {badge(kind)}
            </View>
            <Text className="text-xs mt-0.5" style={{ color: colors.textSecondary }} numberOfLines={1}>
              {form ? `${job.tur} · ${job.ekip}` : job.tur}
              {!form && job.quoteId ? `  ·  ${t("sch.fromQuote")}` : ""}
            </Text>
            {note ? <Text className="text-xs mt-1" style={{ color: colors.textSecondary }} numberOfLines={2}>{note}</Text> : null}
            <View className="flex-row items-center flex-wrap gap-x-3 mt-1.5">
              {form && d ? (
                <View className="flex-row items-center">
                  <Ionicons name="calendar-outline" size={12} color={colors.danger} />
                  <Text className="text-xs ml-1" style={{ color: colors.danger }}>{dayShort[d.getDay()]} {formatIsoDate(job.tarih)} · {job.startTime}</Text>
                </View>
              ) : (
                <View className="flex-row items-center">
                  <Ionicons name="time-outline" size={12} color={days >= 3 ? colors.danger : colors.textSecondary} />
                  <Text className="text-xs ml-1" style={{ color: days >= 3 ? colors.danger : colors.textSecondary }}>
                    {days === 0 ? t("sch.waitingToday") : t("sch.waitingDays", { n: String(days) })}
                  </Text>
                </View>
              )}
              {amount ? <Text className="text-xs font-semibold" style={{ color: colors.text }}>{amount}</Text> : null}
            </View>
          </TouchableOpacity>
        </View>

        {form ? (
          <TouchableOpacity
            className="h-9 mt-3 rounded-lg flex-row items-center justify-center"
            style={{ backgroundColor: colors.success }}
            onPress={() => openServiceForm(job.id)}
            accessibilityRole="button"
          >
            <Ionicons name="construct-outline" size={14} color="white" />
            <Text className="text-xs font-semibold ml-1.5" style={{ color: "white" }}>{t("sch.createServiceForm")}</Text>
          </TouchableOpacity>
        ) : isAdmin ? (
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

    const key = `${kind}-${job.id}`;
    if (!draggable) return <View key={key}>{body}</View>;
    return (
      <div
        key={key}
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
        {body}
      </div>
    );
  };

  const twoCol = !sidebar && !collapsible;
  const filters: { key: Filter; label: string; n: number }[] = [
    { key: "all", label: t("sch.filterAll"), n: total },
    { key: "unassigned", label: t("sch.awaitingBadge"), n: unassignedItems.length },
    { key: "form", label: t("sch.filterFormPending"), n: formItems.length },
  ];

  return (
    <View className={`rounded-2xl border p-4 ${sidebar ? "" : "mb-4"}`} style={{ backgroundColor: colors.bgCard2, borderColor: total ? colors.warning + "66" : colors.borderAlt }}>
      <View className="flex-row items-center justify-between mb-3">
        <TouchableOpacity
          className="flex-row items-center flex-1"
          onPress={() => collapsible && setExpanded(false)}
          disabled={!collapsible}
          accessibilityRole="button"
        >
          <Ionicons name="hourglass-outline" size={18} color={total ? colors.warning : colors.textMuted} />
          <Text className="font-semibold text-base ml-2" style={{ color: colors.text }} numberOfLines={1}>{t("sch.pendingTitle")}</Text>
          <View className="ml-2 px-2 py-0.5 rounded-full" style={{ backgroundColor: (total ? colors.warning : colors.textMuted) + "22" }}>
            <Text className="text-xs font-semibold" style={{ color: total ? colors.warning : colors.textMuted }}>{total}</Text>
          </View>
          {collapsible ? <Ionicons name="chevron-up" size={16} color={colors.textMuted} style={{ marginLeft: 6 }} /> : null}
        </TouchableOpacity>
        {isAdmin && (
          // Dar sutunda baslik ikiye bolunmesin: yalnizca "+" (aciklama ekran okuyucu ve fare ipucunda)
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
        )}
      </View>

      {/* Iki tur birlikte varsa suzgec; tek tur varken gereksiz kalabalik */}
      {showFilters ? (
        <View className="flex-row flex-wrap gap-1.5 mb-3">
          {filters.map((f) => {
            const on = active === f.key;
            return (
              <TouchableOpacity
                key={f.key}
                className="flex-row items-center h-7 px-2.5 rounded-full border"
                style={{ backgroundColor: on ? colors.primary + "1F" : "transparent", borderColor: on ? colors.primary : colors.border }}
                onPress={() => setFilter(f.key)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
              >
                <Text className="text-xs font-medium" style={{ color: on ? colors.primary : colors.textSecondary }}>{f.label}</Text>
                <Text className="text-xs font-semibold ml-1" style={{ color: on ? colors.primary : colors.textMuted }}>{f.n}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      ) : null}

      {total === 0 ? (
        <Text className="text-xs" style={{ color: colors.textSecondary }}>{t("sch.awaitingEmpty")}</Text>
      ) : (
        <ScrollView style={{ maxHeight: sidebar ? 640 : 420 }} nestedScrollEnabled showsVerticalScrollIndicator indicatorStyle={colors.indicatorBg as any}>
          <View className={twoCol ? "flex-row flex-wrap gap-2" : "gap-2"}>
            {items.map((it) => (twoCol ? <View key={`${it.kind}-${it.job.id}`} style={{ flexBasis: 280, flexGrow: 1 }}>{card(it)}</View> : card(it)))}
          </View>
        </ScrollView>
      )}
    </View>
  );
}
