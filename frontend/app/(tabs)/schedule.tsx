import { useState } from "react";
import { View, Text, ActivityIndicator, ScrollView, useWindowDimensions, TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../contexts/ThemeContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { ScheduleProvider, useSchedule } from "../../components/schedule/ScheduleContext";
import ScreenHeader from "../../components/ScreenHeader";
import TeamsManagerModal from "../../components/schedule/modals/TeamsManagerModal";
import DaySummary from "../../components/schedule/DaySummary";
import CalendarToolbar from "../../components/schedule/CalendarToolbar";
import CalendarNavigator from "../../components/schedule/CalendarNavigator";
import CalendarView from "../../components/schedule/CalendarView";
import PlanList from "../../components/schedule/PlanList";
import PlanTable from "../../components/schedule/PlanTable";
import AwaitingJobsSection from "../../components/schedule/AwaitingJobsSection";
import ManualJobModal from "../../components/schedule/modals/ManualJobModal";
import ConfirmModal from "../../components/schedule/ConfirmModal";
import TeamModal from "../../components/schedule/modals/TeamModal";
import TeamFilterModal from "../../components/schedule/modals/TeamFilterModal";
import AppointmentModal from "../../components/schedule/modals/AppointmentModal";
import CustomerSelectModal from "../../components/schedule/modals/CustomerSelectModal";
import ServiceSelectModal from "../../components/schedule/modals/ServiceSelectModal";
import TeamDetailModal from "../../components/schedule/modals/TeamDetailModal";
import AppointmentDetailModal from "../../components/schedule/modals/AppointmentDetailModal";
import CustomAlert from "../../components/CustomAlert";
import { formatIsoDate, formatDuration } from "../../utils/date";

function ScheduleScreenInner() {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const {
    loading,
    isPhone,
    alert,
    setAlertVisible,
    deleteTeamConfirmVisible,
    closeDeleteTeamConfirm,
    confirmDeleteTeam,
    appointmentDeleteConfirmVisible,
    closeAppointmentDeleteConfirm,
    confirmDeleteAppointment,
    deleteLoading,
    cancelJobTarget,
    closeCancelJob,
    confirmCancelJob,
    unassignTarget,
    closeUnassign,
    confirmUnassign,
    noTeamsPromptVisible,
    closeNoTeamsPrompt,
    confirmNoTeamsPrompt,
    pendingMove,
    cancelMove,
    confirmMove,
    moveSaving,
  } = useSchedule();
  const { width } = useWindowDimensions();
  // Genis ekranda planlanacak isler takvimin yaninda: isi surukleyip ekibin satirina birakmak icin
  const wide = width >= 1200;
  // Liste | Cizelge: telefonda varsayilan liste, genis ekranda cizelge. Ust uste binen
  // yakin saatli isler cizelgede zor okundugu icin her boyutta listeye gecilebilir.
  const [view, setView] = useState<"list" | "board">(isPhone ? "list" : "board");

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={{ color: colors.textSecondary, marginTop: 12 }}>{t("sch.loading")}</Text>
      </View>
    );
  }

  const dur = (d: string) => formatDuration(d, { h: t("dur.h"), m: t("dur.m") });
  const moveTo = pendingMove
    ? `${formatIsoDate(pendingMove.tarih)} ${pendingMove.startTime}${pendingMove.duration ? ` (${dur(pendingMove.duration)})` : ""}${pendingMove.teamName ? ` · ${pendingMove.teamName}` : ""}`
    : "";
  const moveFrom = pendingMove
    ? `${formatIsoDate(pendingMove.job.tarih)} ${pendingMove.job.startTime}${pendingMove.duration ? ` (${dur(pendingMove.job.duration)})` : ""}${pendingMove.teamName ? ` · ${pendingMove.job.ekip}` : ""}`
    : "";

  const viewToggle = (
    <View className="flex-row rounded-lg p-0.5" style={{ backgroundColor: colors.bgInput }}>
      {(["list", "board"] as const).map((v) => {
        const active = view === v;
        return (
          <TouchableOpacity
            key={v}
            className="flex-row items-center px-4 h-8 rounded-md"
            style={{ backgroundColor: active ? colors.bgCard : "transparent" }}
            onPress={() => setView(v)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
          >
            <Ionicons name={v === "list" ? "list-outline" : "grid-outline"} size={14} color={active ? colors.text : colors.textSecondary} />
            <Text className="text-xs font-semibold ml-1.5" style={{ color: active ? colors.text : colors.textSecondary }}>
              {v === "list" ? t("sch.viewList") : t("sch.viewBoard")}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );

  // Masaustu/tablette liste: saat sirali tablo (tum ekipler); telefonda ekip ekip kartlar
  const desktopContent = view === "list" ? <View className="mb-6"><PlanTable /></View> : null;

  const calendar = (
    <View className="mb-6">
      <CalendarView />
    </View>
  );

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} indicatorStyle={colors.indicatorBg as any}>
      <View className={`w-full ${wide ? "max-w-[1440px]" : "max-w-6xl"} mx-auto px-4 pt-4 pb-8`}>
        <ScreenHeader title={t("sch.title")} subtitle={t("sch.subtitle")} />
        {/* Telefonda kuyruk satiri ayni bilgiyi veriyor; tekrar etmesin */}
        {isPhone ? null : <DaySummary />}
        {wide ? (
          // Genis ekran: solda is kuyrugu (takvime surukle), sagda takvim. Liste yok: takvim ayni bilgiyi gosteriyor.
          <View className="flex-row gap-4 items-start">
            <View style={{ width: 320 }}>
              <AwaitingJobsSection sidebar />
            </View>
            <View className="flex-1" style={{ minWidth: 0 }}>
              <View className="flex-row items-center gap-3 mb-3">
                <View className="flex-1" style={{ minWidth: 0 }}>
                  <CalendarNavigator inline />
                </View>
                {viewToggle}
                <CalendarToolbar inline />
              </View>
              {desktopContent || calendar}
            </View>
          </View>
        ) : !isPhone ? (
          <>
            <AwaitingJobsSection />
            <CalendarToolbar />
            <View className="flex-row items-center gap-3 mb-3">
              <View className="flex-1" style={{ minWidth: 0 }}>
                <CalendarNavigator inline />
              </View>
              {viewToggle}
            </View>
            {desktopContent || calendar}
          </>
        ) : (
          <>
            <AwaitingJobsSection collapsible />
            <CalendarToolbar />
            <CalendarNavigator />
            <View className="mb-3 self-start">{viewToggle}</View>
            {view === "list" ? <PlanList /> : calendar}
          </>
        )}

        <TeamsManagerModal />
        <TeamModal />
        <TeamFilterModal />
        <AppointmentModal />
        <CustomerSelectModal />
        <ServiceSelectModal />
        <TeamDetailModal />
        <AppointmentDetailModal />
        <ManualJobModal />
        <ConfirmModal
          visible={!!pendingMove}
          title={t("sch.moveConfirmTitle")}
          message={pendingMove ? t("sch.moveConfirmMsg", {
            name: `${pendingMove.job.customerName} · ${pendingMove.job.tur}`,
            from: moveFrom,
            to: moveTo,
          }) : ""}
          confirmLabel={t("sch.moveConfirmYes")}
          cancelLabel={t("sch.cancel")}
          loading={moveSaving}
          icon="move-outline"
          tone="primary"
          onCancel={cancelMove}
          onConfirm={confirmMove}
        />
        <ConfirmModal
          visible={noTeamsPromptVisible}
          title={t("sch.noTeamsTitle")}
          message={t("sch.noTeamsAdmin")}
          confirmLabel={t("sch.createTeam")}
          cancelLabel={t("sch.cancel")}
          loading={false}
          icon="people-outline"
          tone="primary"
          onCancel={closeNoTeamsPrompt}
          onConfirm={confirmNoTeamsPrompt}
        />
        <ConfirmModal
          visible={!!unassignTarget}
          title={t("sch.unassignTitle")}
          message={t("sch.unassignMsg", { name: unassignTarget?.customerName || "" })}
          confirmLabel={t("sch.unassignConfirm")}
          cancelLabel={t("sch.cancel")}
          loading={false}
          icon="arrow-undo-outline"
          tone="primary"
          onCancel={closeUnassign}
          onConfirm={confirmUnassign}
        />
        <ConfirmModal
          visible={!!cancelJobTarget}
          title={t("sch.cancelJobTitle")}
          message={t("sch.cancelJobMsg", { name: cancelJobTarget?.customerName || "" })}
          confirmLabel={t("sch.cancelJobConfirm")}
          cancelLabel={t("sch.cancel")}
          loading={false}
          icon="close-circle-outline"
          onCancel={closeCancelJob}
          onConfirm={confirmCancelJob}
        />

        <ConfirmModal
          visible={deleteTeamConfirmVisible}
          title={t("sch.teamDelete")}
          message={t("sch.teamDeleteMsg")}
          confirmLabel={t("sch.yesDelete")}
          cancelLabel={t("sch.cancel")}
          loading={deleteLoading}
          onCancel={closeDeleteTeamConfirm}
          onConfirm={confirmDeleteTeam}
        />
        <ConfirmModal
          visible={appointmentDeleteConfirmVisible}
          title={t("sch.planDelete")}
          message={t("sch.planDeleteMsg")}
          confirmLabel={t("sch.yesDelete")}
          cancelLabel={t("sch.cancel")}
          loading={deleteLoading}
          onCancel={closeAppointmentDeleteConfirm}
          onConfirm={confirmDeleteAppointment}
        />

        <CustomAlert
          visible={alert.visible}
          type={alert.type}
          title={alert.title}
          message={alert.message}
          onClose={() => setAlertVisible(false)}
        />
      </View>
    </ScrollView>
  );
}

export default function ScheduleScreen() {
  return (
    <ScheduleProvider>
      <ScheduleScreenInner />
    </ScheduleProvider>
  );
}
