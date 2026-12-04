import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from "react";
import { useWindowDimensions } from "react-native";
import type { Mode } from "react-native-big-calendar";
import { teamApi, type Team, type CompanyUser } from "../../apiclient/teams";
import { appointmentApi, type Appointment } from "../../apiclient/appointments";
import { customerApi } from "../../apiclient/customers";
import { useLanguage } from "../../contexts/LanguageContext";
import { useAuth } from "../../contexts/AuthContext";
import { useFocusedPolling } from "../../hooks/useFocusedPolling";
import { durationToMs, parseSaat, dateToStr, strToDate, formatDuration } from "../../utils/date";
import { TEAM_COLORS, type CustomerOption, type ScheduleEvent } from "./types";

interface AlertState {
  visible: boolean;
  title: string;
  message: string;
  type: "success" | "error" | "confirm";
}

export interface SaveTeamData {
  name?: string;
  leader?: string;
  members?: string[];
}

interface ScheduleContextValue {
  loading: boolean;
  teams: Team[];
  appointments: Appointment[];
  customers: CustomerOption[];
  companyUsers: CompanyUser[];
  events: ScheduleEvent[];
  filteredAppointments: Appointment[];
  containerWidth: number;
  setContainerWidth: (w: number) => void;

  mode: Mode;
  setMode: (m: Mode) => void;
  calendarDate: Date;
  setCalendarDate: (d: Date) => void;
  /** Takvim ve plan listesinin ortak ekip filtresi; "" = tum ekipler */
  selectedTeamFilter: string;
  setSelectedTeamFilter: (v: string) => void;
  /** Takvimin o an gosterdigi aralik (YYYY-MM-DD, iki uc dahil); plan listesi de bunu gosterir */
  visibleRange: { from: string; to: string };
  /** Plan ekleme/duzenleme/tasima yalnizca yoneticide (sunucu da boyle) */
  isAdmin: boolean;

  serviceTypes: string[];

  alert: AlertState;
  setAlertVisible: (v: boolean) => void;

  teamModalVisible: boolean;
  openTeamModal: () => void;
  closeTeamModal: () => void;
  addTeam: (name: string, leader: string, members: string[]) => Promise<boolean>;

  teamFilterVisible: boolean;
  showTeamFilter: () => void;
  closeTeamFilter: () => void;

  /** withTime: takvimde bir saate dokunuldu, form o saatle acilir (yoksa 09:00); teamId verilirse ekip secili gelir */
  openNewAppointment: (date?: Date, durationMin?: number, teamId?: number, withTime?: boolean) => void;
  /** Ekip yokken plan yapilmak istendi: "Ekip olustur" butonlu pencere */
  noTeamsPromptVisible: boolean;
  closeNoTeamsPrompt: () => void;
  confirmNoTeamsPrompt: () => void;
  appointmentModalVisible: boolean;
  closeAppointmentModal: () => void;
  saveAppointment: () => Promise<void>;
  requestDeleteEditing: () => void;
  editingAppointmentId: number | null;
  selectedDate: Date;
  setSelectedDate: (d: Date) => void;
  dateInputText: string;
  setDateInputText: (v: string) => void;
  selectedCustomer: CustomerOption | null;
  setSelectedCustomer: (c: CustomerOption | null) => void;
  customerSearch: string;
  setCustomerSearch: (v: string) => void;
  timeInput: string;
  setTimeInput: (v: string) => void;
  selectedDuration: string;
  setSelectedDuration: (v: string) => void;
  customDurationText: string;
  setCustomDurationText: (v: string) => void;
  selectedTeamId: number;
  setSelectedTeamId: (v: number) => void;
  selectedService: string;
  setSelectedService: (v: string) => void;
  notlar: string;
  setNotlar: (v: string) => void;
  appointmentSaving: boolean;
  customerSelectVisible: boolean;
  openCustomerSelect: () => void;
  closeCustomerSelect: () => void;
  serviceSelectVisible: boolean;
  openServiceSelect: () => void;
  closeServiceSelect: () => void;

  detailVisible: boolean;
  detailAppointment: Appointment | null;
  closeDetail: () => void;
  openDetail: (a: Appointment) => void;
  editDetail: () => void;
  requestDeleteDetail: () => void;
  openDetailFromEvent: (event: ScheduleEvent) => void;

  addMemberVisible: boolean;
  addMemberTeamId: number | null;
  openAddMember: (teamId: number) => void;
  closeAddMember: () => void;
  addMember: (teamId: number, userName: string) => Promise<boolean>;

  removeMembersVisible: boolean;
  removeTeamId: number | null;
  openRemoveMembers: (teamId: number) => void;
  closeRemoveMembers: () => void;
  removeMembers: (teamId: number, members: string[]) => Promise<boolean>;

  teamDetailVisible: boolean;
  teamDetailId: number | null;
  openTeamDetail: (teamId: number) => void;
  closeTeamDetail: () => void;
  saveTeam: (teamId: number, data: SaveTeamData) => Promise<boolean>;
  deleteTeamById: (teamId: number) => Promise<void>;

  requestDeleteTeam: (teamId: number) => void;
  deleteTeamConfirmVisible: boolean;
  closeDeleteTeamConfirm: () => void;
  confirmDeleteTeam: () => Promise<void>;

  appointmentDeleteConfirmVisible: boolean;
  closeAppointmentDeleteConfirm: () => void;
  confirmDeleteAppointment: () => Promise<void>;

  deleteLoading: boolean;
  addLoading: boolean;
  removeLoading: boolean;

  /** Ay gorunumunde gune dokununca o gunun gun gorunumu */
  openDay: (date: Date) => void;

  /** Takvimde tasima/boyutlandirma/ekip degistirme: kontrol edilir, onay sorulur; reddedilirse revert cagrilir */
  handleDragEnd: (eventId: number, newStartTime: string, newDate: string, opts?: { duration?: string; teamId?: number; revert?: () => void }) => void;

  // --- Atama bekleyen isler (kabul edilen teklifler + elle eklenenler) ---
  awaitingJobs: Appointment[];
  /** Tarihi gecmis, servis formu girilmemis isler (takvim penceresinden bagimsiz, sunucudan) */
  overdueJobs: Appointment[];
  /** Ekip ekleme/duzenleme penceresi (gunluk sayfada yer kaplamasin diye ayri) */
  teamsManagerVisible: boolean;
  openTeamsManager: () => void;
  closeTeamsManager: () => void;
  /** Ata: randevu penceresini isin bilgileriyle acar; kaydedince takvime gecer.
   *  Takvime surukleyip birakinca birakilan ekip/gun/saat on secili gelir. */
  openAssignJob: (job: Appointment, preset?: { date?: Date; teamId?: number; withTime?: boolean }) => void;
  assigningJob: boolean;
  cancelJobTarget: Appointment | null;
  requestCancelJob: (job: Appointment) => void;
  closeCancelJob: () => void;
  confirmCancelJob: () => Promise<void>;
  manualJobVisible: boolean;
  openManualJob: () => void;
  closeManualJob: () => void;
  saveManualJob: (data: { customerName: string; customerId?: string; tur: string; notes: string; saveCustomer?: boolean }) => Promise<boolean>;
  /** Planli isi bekleyenlere geri alma (onayli) */
  unassignTarget: Appointment | null;
  requestUnassign: (job: Appointment) => void;
  closeUnassign: () => void;
  confirmUnassign: () => Promise<void>;
  /** Atama/duzenleme penceresindeki is tekliften mi (musteri ve tur kilitli) */
  editingQuoteId: number | null;
  todayStr: string;
  /** Takvime verilen gorunum: telefonda 7 sutun okunmadigi icin "Hafta" 3 gun gosterilir */
  calendarMode: Mode;
  isPhone: boolean;
  /** Takvimde suruklenen plan: kaydetmeden once onay sorulur */
  pendingMove: PendingMove | null;
  cancelMove: () => void;
  confirmMove: () => Promise<void>;
  moveSaving: boolean;
}

export interface PendingMove {
  job: Appointment;
  startTime: string;
  tarih: string;
  /** Boyutlandirmada yeni sure */
  duration?: string;
  /** Baska ekibin satirina tasindiysa yeni ekip */
  teamId?: number;
  teamName?: string;
  /** Vazgecilirse takvimdeki karti eski yerine dondurur */
  revert?: () => void;
}

/** Takvim 24 saat: plan 00:00'dan sonra baslar, ayni gun en gec 24:00'te biter (sunucuda sinir yok) */
export const DAY_START_MIN = 0;
export const DAY_END_MIN = 24 * 60;

/** "1,5" / "1.5" / "2" -> saat; gecersizse null */
export const parseHours = (text: string): number | null => {
  const n = parseFloat(text.replace(",", "."));
  return isNaN(n) || n <= 0 ? null : n;
};

/** GG/AA/YYYY -> Date; gecersiz (orn. 31/02) ise null */
export const parseTrDate = (text: string): Date | null => {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text.trim());
  if (!m) return null;
  const day = Number(m[1]), month = Number(m[2]) - 1, year = Number(m[3]);
  const d = new Date(year, month, day);
  return d.getFullYear() === year && d.getMonth() === month && d.getDate() === day ? d : null;
};

const pad = (n: number) => String(n).padStart(2, "0");
export const toTrDate = (d: Date) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;

/** Takvim gorunumune gore gosterilen aralik (hafta pazartesi baslar) */
export const rangeFor = (mode: Mode, date: Date): { from: Date; to: Date } => {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  if (mode === "month") return { from: new Date(d.getFullYear(), d.getMonth(), 1), to: new Date(d.getFullYear(), d.getMonth() + 1, 0) };
  if (mode === "week") {
    const from = new Date(d);
    from.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    const to = new Date(from);
    to.setDate(from.getDate() + 6);
    return { from, to };
  }
  if (mode === "3days") {
    const to = new Date(d);
    to.setDate(d.getDate() + 2);
    return { from: d, to };
  }
  return { from: d, to: d };
};

const ScheduleContext = createContext<ScheduleContextValue | null>(null);

export function useSchedule() {
  const ctx = useContext(ScheduleContext);
  if (!ctx) throw new Error("useSchedule must be used within ScheduleProvider");
  return ctx;
}

export function ScheduleProvider({ children }: { children: ReactNode }) {
  const { t } = useLanguage();
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";

  const [teams, setTeams] = useState<Team[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [awaitingJobs, setAwaitingJobs] = useState<Appointment[]>([]);
  const [overdueJobs, setOverdueJobs] = useState<Appointment[]>([]);
  const [teamsManagerVisible, setTeamsManagerVisible] = useState(false);
  const [assigningJob, setAssigningJob] = useState(false);
  const [cancelJobTarget, setCancelJobTarget] = useState<Appointment | null>(null);
  const [manualJobVisible, setManualJobVisible] = useState(false);
  const [editingQuoteId, setEditingQuoteId] = useState<number | null>(null);
  const [pendingMove, setPendingMove] = useState<PendingMove | null>(null);
  const [unassignTarget, setUnassignTarget] = useState<Appointment | null>(null);
  const [noTeamsPromptVisible, setNoTeamsPromptVisible] = useState(false);
  const [moveSaving, setMoveSaving] = useState(false);
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [companyUsers, setCompanyUsers] = useState<CompanyUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [containerWidth, setContainerWidth] = useState(350);

  const [mode, setMode] = useState<Mode>("day");
  const { width: windowWidth } = useWindowDimensions();
  const isPhone = windowWidth < 768;
  const calendarMode: Mode = mode === "week" && isPhone ? "3days" : mode;
  const [calendarDate, setCalendarDate] = useState(new Date());
  const [selectedTeamFilter, setSelectedTeamFilter] = useState("");
  const range = rangeFor(calendarMode, calendarDate);
  const visibleRange = { from: dateToStr(range.from), to: dateToStr(range.to) };

  const [alert, setAlert] = useState<AlertState>({ visible: false, title: "", message: "", type: "error" });

  const showAlert = useCallback((type: AlertState["type"], title: string, message: string) => {
    setAlert({ visible: true, title, message, type });
  }, []);

  const [teamModalVisible, setTeamModalVisible] = useState(false);
  const [teamFilterVisible, setTeamFilterVisible] = useState(false);

  const [appointmentModalVisible, setAppointmentModalVisible] = useState(false);
  const [editingAppointmentId, setEditingAppointmentId] = useState<number | null>(null);
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [dateInputText, setDateInputText] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerOption | null>(null);
  const [customerSearch, setCustomerSearch] = useState("");
  const [timeInput, setTimeInput] = useState("09:00");
  const [selectedDuration, setSelectedDuration] = useState("1saat");
  const [customDurationText, setCustomDurationText] = useState("");
  const [selectedTeamId, setSelectedTeamId] = useState(0);
  const [selectedService, setSelectedService] = useState("Alarm");
  const [notlar, setNotlar] = useState("");
  const [appointmentSaving, setAppointmentSaving] = useState(false);
  const [customerSelectVisible, setCustomerSelectVisible] = useState(false);
  const [serviceSelectVisible, setServiceSelectVisible] = useState(false);

  const [detailVisible, setDetailVisible] = useState(false);
  const [detailAppointment, setDetailAppointment] = useState<Appointment | null>(null);

  const [addMemberVisible, setAddMemberVisible] = useState(false);
  const [addMemberTeamId, setAddMemberTeamId] = useState<number | null>(null);
  const [removeMembersVisible, setRemoveMembersVisible] = useState(false);
  const [removeTeamId, setRemoveTeamId] = useState<number | null>(null);

  const [deleteTeamConfirmVisible, setDeleteTeamConfirmVisible] = useState(false);
  const [deleteTeamId, setDeleteTeamId] = useState<number | null>(null);
  const [teamDetailVisible, setTeamDetailVisible] = useState(false);
  const [teamDetailId, setTeamDetailId] = useState<number | null>(null);
  const [appointmentDeleteConfirmVisible, setAppointmentDeleteConfirmVisible] = useState(false);
  const [appointmentDeleteId, setAppointmentDeleteId] = useState<number | null>(null);

  const [addLoading, setAddLoading] = useState(false);
  const [removeLoading, setRemoveLoading] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);


  const serviceTypes = [
    t("sch.serviceTypes.alarm"), t("sch.serviceTypes.fire"), t("sch.serviceTypes.cctv"), t("sch.serviceTypes.assembly"),
    t("sch.serviceTypes.wiring"), t("sch.serviceTypes.commissioning"), t("sch.serviceTypes.maintenance"), t("sch.serviceTypes.repair"),
  ];

  const getWindow = (d: Date) => {
    const from = new Date(d.getFullYear(), d.getMonth() - 1, 1);
    const to = new Date(d.getFullYear(), d.getMonth() + 2, 0);
    return { from: dateToStr(from), to: dateToStr(to) };
  };

  const loadData = useCallback(async (seed?: Date, silent = false) => {
    try {
      if (!silent) setLoading(true);
      const win = getWindow(seed || new Date());
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const [teamsRes, appointmentsRes, customersRes, usersRes, awaitingRes, overdueRes] = await Promise.all([
        teamApi.getAll(),
        appointmentApi.getAll({ from: win.from, to: win.to }),
        customerApi.getAllSimple(),
        teamApi.getCompanyUsers(),
        appointmentApi.getAwaiting().catch(() => ({ data: [] as Appointment[] })),
        appointmentApi.getAll({ status: "SCHEDULED", to: dateToStr(yesterday) }).catch(() => ({ data: [] as Appointment[] })),
      ]);
      setTeams(teamsRes.data);
      setAppointments(appointmentsRes.data);
      setAwaitingJobs(awaitingRes.data);
      setOverdueJobs(overdueRes.data);
      setCustomers(customersRes.data);
      setCompanyUsers(usersRes.data);
    } catch (error: any) {
      console.error("Veri yükleme hatası:", error);
      if (!silent) showAlert("error", t("common.error"), t("sch.errorLoad"));
    } finally {
      if (!silent) setLoading(false);
    }
  }, [showAlert, t]);

  const calendarMonth = calendarDate.getFullYear() * 12 + calendarDate.getMonth();
  useEffect(() => {
    loadData(calendarDate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calendarMonth, loadData]);

  useFocusedPolling(() => loadData(calendarDate, true), 30000, { refetchOnFocus: true });

  // Plan tasindi/silindi/geri alindi: gecikmis listesi bayatlamasin
  const refreshOverdue = () => {
    const y = new Date();
    y.setDate(y.getDate() - 1);
    appointmentApi.getAll({ status: "SCHEDULED", to: dateToStr(y) }).then((r) => setOverdueJobs(r.data)).catch(() => {});
  };

  const filteredAppointments = selectedTeamFilter
    ? appointments.filter((a) => a.ekip === selectedTeamFilter)
    : appointments;

  const todayStr = dateToStr(new Date());
  const events: ScheduleEvent[] = filteredAppointments.map((a) => {
    const tarihDate = strToDate(a.tarih);
    const { h, m } = parseSaat(a.startTime);
    const start = new Date(tarihDate);
    start.setHours(h, m, 0, 0);
    const end = new Date(start.getTime() + durationToMs(a.duration));
    const team = teams.find((t) => t.id === a.ekipId);
    return {
      title: `${a.status === "DONE" ? "✓ " : a.tarih < todayStr ? "⚠ " : ""}${a.customerName} - ${a.tur}`,
      durum: a.status === "DONE" ? "done" : a.tarih < todayStr ? "overdue" : "open",
      customerName: a.customerName,
      tur: a.tur,
      ekipAdi: a.ekip,
      start,
      end,
      renk: team?.color || "#6080FF",
      eventId: a.id,
      notlar: a.notes || "",
    };
  });

  const addTeam = async (name: string, leader: string, members: string[]): Promise<boolean> => {
    if (!name.trim() || !leader.trim()) {
      showAlert("error", t("common.warning"), t("sch.errorTeamRequired"));
      return false;
    }
    try {
      setAddLoading(true);
      const color = TEAM_COLORS[teams.length % TEAM_COLORS.length];
      const res = await teamApi.create({
        name: name.trim(),
        leader: leader.trim(),
        color,
        members,
      });
      setTeams((prev) => [...prev, res.data]);
      setTeamModalVisible(false);
      return true;
    } catch (error: any) {
      showAlert("error", t("common.error"), error.response?.data?.message || t("sch.errorTeamAdd"));
      return false;
    } finally {
      setAddLoading(false);
    }
  };

  const addMember = async (teamId: number, userName: string): Promise<boolean> => {
    if (!userName.trim()) return false;
    try {
      setAddLoading(true);
      const res = await teamApi.addMember(teamId, userName.trim());
      setTeams((prev) => prev.map((t) => t.id === teamId ? res.data : t));
      return true;
    } catch (error: any) {
      showAlert("error", t("common.error"), error.response?.data?.message || t("sch.errorPersonnelAdd"));
      return false;
    } finally {
      setAddLoading(false);
    }
  };

  const removeMembers = async (teamId: number, members: string[]): Promise<boolean> => {
    if (members.length === 0) {
      showAlert("error", t("common.warning"), t("sch.errorSelectPersonnel"));
      return false;
    }
    try {
      setRemoveLoading(true);
      const res = await teamApi.removeMembers(teamId, [...members]);
      setTeams((prev) => prev.map((t) => t.id === teamId ? res.data : t));
      setRemoveMembersVisible(false);
      setRemoveTeamId(null);
      return true;
    } catch (error: any) {
      showAlert("error", t("common.error"), error.response?.data?.message || t("sch.errorPersonnelRemove"));
      return false;
    } finally {
      setRemoveLoading(false);
    }
  };

  const openNewAppointment = useCallback((date?: Date, durationMin?: number, teamId?: number, withTime?: boolean) => {
    if (!isAdmin) return;
    if (teams.length === 0) {
      setNoTeamsPromptVisible(true);
      return;
    }
    const d = date || new Date();
    setSelectedDate(d);
    setDateInputText(toTrDate(d));
    setSelectedCustomer(null);
    setCustomerSearch("");
    // Takvimde bir saate dokunulduysa o saat; aksi halde 09:00
    const minutes = d.getHours() * 60 + d.getMinutes();
    // Gun/hucre tiklamasinda tarih gece yarisi gelir; saat yalnizca saat cizelgesinden secildiyse kullanilir
    const hasTime = !!date && (withTime || minutes > 0) && minutes < DAY_END_MIN;
    setTimeInput(hasTime ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : "09:00");
    const hours = durationMin && durationMin > 0 ? Math.round((durationMin / 60) * 100) / 100 : 1;
    setSelectedDuration(`${hours}saat`);
    setCustomDurationText(String(hours).replace(".", ","));
    setSelectedService(serviceTypes[0] || "Alarm");
    // Ekip satirina tiklandiysa o ekip; tek ekip varsa o; aksi halde kullanici bilerek secsin
    setSelectedTeamId(teamId || (teams.length === 1 ? teams[0].id : 0));
    setNotlar("");
    setEditingAppointmentId(null);
    setAppointmentModalVisible(true);
  }, [serviceTypes, teams, isAdmin, showAlert, t]);

  const closeAppointmentModal = () => {
    setAppointmentModalVisible(false);
    setEditingAppointmentId(null);
    setAssigningJob(false);
    setEditingQuoteId(null);
  };

  const requestUnassign = (job: Appointment) => {
    setDetailVisible(false);
    setUnassignTarget(job);
  };
  const closeUnassign = () => setUnassignTarget(null);
  const confirmUnassign = async () => {
    const job = unassignTarget;
    if (!job) return;
    setUnassignTarget(null);
    try {
      const res = await appointmentApi.unassign(job.id);
      setAppointments((prev) => prev.filter((a) => a.id !== job.id));
      setOverdueJobs((prev) => prev.filter((a) => a.id !== job.id));
      setAwaitingJobs((prev) => [...prev.filter((j) => j.id !== job.id), { ...res.data, quoteLines: undefined }]);
      setDetailVisible(false);
      // Teklif kalemleri (tutar) icin listeyi tazele
      appointmentApi.getAwaiting().then((r) => setAwaitingJobs(r.data)).catch(() => {});
    } catch (error: any) {
      showAlert("error", t("common.error"), error.response?.data?.message || t("sch.errorUnassign"));
    }
  };

  // Atama bekleyen isi randevu penceresiyle atar (ekip, tarih, saat secilir).
  const openAssignJob = (job: Appointment, preset?: { date?: Date; teamId?: number; withTime?: boolean }) => {
    if (teams.length === 0) {
      setNoTeamsPromptVisible(true);
      return;
    }
    const d = preset?.date || new Date();
    setSelectedDate(d);
    setDateInputText(toTrDate(d));
    const found = customers.find((c) => (job.customerId && c.id === job.customerId) || c.companyName === job.customerName);
    setSelectedCustomer(found || (job.customerId ? { id: job.customerId, companyName: job.customerName, contactPerson: "" } : null));
    setCustomerSearch(found ? "" : job.customerName);
    setTimeInput(preset?.withTime ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : "09:00");
    setSelectedDuration("1saat");
    setCustomDurationText("1");
    setSelectedService(job.tur);
    setSelectedTeamId(preset?.teamId || (teams.length === 1 ? teams[0].id : 0));
    setNotlar(job.notes || "");
    setEditingAppointmentId(job.id);
    setEditingQuoteId(job.quoteId ?? null);
    setAssigningJob(true);
    setDetailVisible(false);
    setAppointmentModalVisible(true);
  };

  const requestCancelJob = (job: Appointment) => setCancelJobTarget(job);
  const closeCancelJob = () => setCancelJobTarget(null);
  const confirmCancelJob = async () => {
    const job = cancelJobTarget;
    if (!job) return;
    try {
      await appointmentApi.cancel(job.id);
      setAwaitingJobs((prev) => prev.filter((j) => j.id !== job.id));
      setAppointments((prev) => prev.filter((a) => a.id !== job.id));
      setOverdueJobs((prev) => prev.filter((a) => a.id !== job.id));
      setCancelJobTarget(null);
      setDetailVisible(false);
    } catch (error: any) {
      setCancelJobTarget(null);
      showAlert("error", t("common.error"), error.response?.data?.message || t("sch.errorJobCancel"));
    }
  };

  const openManualJob = () => setManualJobVisible(true);
  const closeManualJob = () => setManualJobVisible(false);
  const saveManualJob = async (data: { customerName: string; customerId?: string; tur: string; notes: string; saveCustomer?: boolean }): Promise<boolean> => {
    if (!data.customerName.trim() || !data.tur.trim()) {
      showAlert("error", t("common.warning"), t("sch.errorJobRequired"));
      return false;
    }
    try {
      let customerId = data.customerId;
      // Kayitli olmayan musteri: istenirse musteri kayitlarina da eklenir (teklifteki gibi)
      if (!customerId && data.saveCustomer) {
        const existing = customers.find((c) => c.companyName.toLocaleLowerCase("tr-TR") === data.customerName.trim().toLocaleLowerCase("tr-TR"));
        if (existing) customerId = existing.id;
        else {
          const created = await customerApi.create({ companyName: data.customerName.trim() } as any);
          customerId = created.data.id;
          setCustomers((prev) => [...prev, { id: created.data.id, companyName: created.data.companyName, contactPerson: "" }]);
        }
      }
      const res = await appointmentApi.createAwaiting({ customerName: data.customerName, customerId, tur: data.tur, notes: data.notes });
      setAwaitingJobs((prev) => [...prev, res.data]);
      setManualJobVisible(false);
      return true;
    } catch (error: any) {
      showAlert("error", t("common.error"), error.response?.data?.message || t("sch.errorSave"));
      return false;
    }
  };

  const openDetail = (a: Appointment) => {
    setDetailAppointment(a);
    setDetailVisible(true);
  };

  const openDetailFromEvent = (event: ScheduleEvent) => {
    // Ayni musteri/turde birden fazla is olabilir; baslik yerine is numarasiyla eslestir.
    const atama = appointments.find((a) => a.id === event.eventId);
    if (atama) openDetail(atama);
  };

  const editDetail = () => {
    if (!detailAppointment) return;
    const atama = detailAppointment;
    setEditingAppointmentId(atama.id);
    setEditingQuoteId(atama.quoteId ?? null);
    const found = customers.find((c) => c.companyName === atama.customerName);
    setSelectedCustomer(found || (atama.customerId ? { id: atama.customerId, companyName: atama.customerName, contactPerson: "" } : null));
    const d = strToDate(atama.tarih);
    setSelectedDate(d);
    setDateInputText(toTrDate(d));
    setTimeInput(atama.startTime);
    setSelectedDuration(atama.duration);
    setCustomDurationText(String(Math.round((durationToMs(atama.duration) / 3600000) * 100) / 100).replace(".", ","));
    setSelectedService(atama.tur);
    setSelectedTeamId(atama.ekipId);
    setNotlar(atama.notes || "");
    setDetailVisible(false);
    setAppointmentModalVisible(true);
  };

  /** Ayni ekibin ayni gundeki baska bir isiyle cakisma */
  const findConflict = (teamId: number, tarih: string, startMin: number, endMin: number, exceptId: number | null) =>
    appointments.find((a) => {
      if (a.ekipId !== teamId || a.tarih !== tarih || a.id === exceptId) return false;
      const { h: aH, m: aM } = parseSaat(a.startTime);
      const aStart = aH * 60 + aM;
      return startMin < aStart + durationToMs(a.duration) / 60000 && endMin > aStart;
    });

  const saveAppointment = async () => {
    const team = teams.find((t) => t.id === selectedTeamId);
    const customerName = selectedCustomer?.companyName || customerSearch.trim();
    if (!customerName) {
      showAlert("error", t("common.warning"), t("sch.errorCustomerRequired"));
      return;
    }
    if (!team) {
      showAlert("error", t("common.warning"), t("sch.errorTeamSelect"));
      return;
    }
    // Ekranda gorunen tarih esas: gecersizse (orn. 31/02) sessizce eski tarihe kaydetme
    const date = parseTrDate(dateInputText);
    if (!date) {
      showAlert("error", t("common.warning"), t("sch.errorInvalidDate"));
      return;
    }
    const tm = /^(\d{2}):(\d{2})$/.exec(timeInput);
    if (!tm || Number(tm[1]) > 23 || Number(tm[2]) > 59) {
      showAlert("error", t("common.warning"), t("sch.errorInvalidTime"));
      return;
    }
    const hours = parseHours(customDurationText);
    if (hours === null || hours > 15) {
      showAlert("error", t("common.warning"), t("sch.errorInvalidDuration"));
      return;
    }
    const duration = `${hours}saat`;
    const newStartMin = Number(tm[1]) * 60 + Number(tm[2]);
    const newEndMin = newStartMin + Math.round(hours * 60);
    if (newStartMin < DAY_START_MIN || newEndMin > DAY_END_MIN) {
      showAlert("error", t("common.warning"), t("sch.errorTimeRange"));
      return;
    }
    const tarihStr = dateToStr(date);
    const conflict = findConflict(selectedTeamId, tarihStr, newStartMin, newEndMin, editingAppointmentId);
    if (conflict) {
      showAlert("error", t("sch.errorConflict"), t("sch.errorConflictMsg", { name: conflict.customerName, time: conflict.startTime, duration: formatDuration(conflict.duration, { h: t("dur.h"), m: t("dur.m") }) }));
      return;
    }
    try {
      setAppointmentSaving(true);
      const payload = {
        customerName,
        customerId: selectedCustomer?.id,
        ekip: team.name,
        ekipId: selectedTeamId,
        tarih: tarihStr,
        startTime: timeInput,
        duration,
        tur: selectedService,
        notes: notlar,
      };
      if (editingAppointmentId && assigningJob) {
        const res = await appointmentApi.update(editingAppointmentId, payload);
        setAwaitingJobs((prev) => prev.filter((j) => j.id !== editingAppointmentId));
        setAppointments((prev) => [...prev, res.data]);
        setAssigningJob(false);
      } else if (editingAppointmentId) {
        const res = await appointmentApi.update(editingAppointmentId, payload);
        setAppointments((prev) => prev.map((a) => a.id === editingAppointmentId ? res.data : a));
      } else {
        const res = await appointmentApi.create(payload);
        setAppointments((prev) => [...prev, res.data]);
      }
      setAppointmentModalVisible(false);
      setEditingAppointmentId(null);
      refreshOverdue();
    } catch (error: any) {
      showAlert("error", t("common.error"), error.response?.data?.message || t("sch.errorSave"));
    } finally {
      setAppointmentSaving(false);
    }
  };

  const handleDragEnd = (eventId: number, newStartTime: string, newDate: string, opts?: { duration?: string; teamId?: number; revert?: () => void }) => {
    const draggedAppt = appointments.find((a) => a.id === eventId);
    const reject = (title: string, msg: string) => {
      opts?.revert?.();
      showAlert("error", title, msg);
    };
    if (!draggedAppt) return opts?.revert?.();
    if (!isAdmin) return opts?.revert?.();
    // Tamamlanan isin servis kaydi var; tasinamaz (sunucu da reddeder).
    if (draggedAppt.status === "DONE") return reject(t("common.warning"), t("sch.moveDoneBlocked"));
    const duration = opts?.duration || draggedAppt.duration;
    const { h: newH, m: newM } = parseSaat(newStartTime);
    const newStartMin = newH * 60 + newM;
    const newEndMin = newStartMin + durationToMs(duration) / 60000;
    if (newStartMin < DAY_START_MIN || newEndMin > DAY_END_MIN) return reject(t("common.warning"), t("sch.errorTimeRange"));
    const newTeam = opts?.teamId && opts.teamId !== draggedAppt.ekipId ? teams.find((x) => x.id === opts.teamId) : undefined;
    const teamId = newTeam?.id ?? draggedAppt.ekipId;
    const sameSpot = !newTeam && !opts?.duration && newStartTime === draggedAppt.startTime && newDate === draggedAppt.tarih;
    if (sameSpot) return opts?.revert?.();
    const conflict = findConflict(teamId, newDate, newStartMin, newEndMin, eventId);
    if (conflict) {
      return reject(t("sch.errorConflict"), t("sch.errorConflictMsg", { name: conflict.customerName, time: conflict.startTime, duration: formatDuration(conflict.duration, { h: t("dur.h"), m: t("dur.m") }) }));
    }
    // Yanlislikla surukleme olabilir: kaydetmeden once sor.
    setPendingMove({
      job: draggedAppt, startTime: newStartTime, tarih: newDate, duration: opts?.duration,
      teamId: newTeam?.id, teamName: newTeam?.name, revert: opts?.revert,
    });
  };

  const cancelMove = () => {
    pendingMove?.revert?.();
    setPendingMove(null);
  };
  const confirmMove = async () => {
    const move = pendingMove;
    if (!move) return;
    setMoveSaving(true);
    try {
      const patch = {
        startTime: move.startTime,
        tarih: move.tarih,
        ...(move.duration ? { duration: move.duration } : {}),
        ...(move.teamId ? { ekipId: move.teamId, ekip: move.teamName || "" } : {}),
      };
      await appointmentApi.update(move.job.id, patch as any);
      setAppointments((prev) => prev.map((a) => (a.id === move.job.id ? { ...a, ...patch } : a)));
      setPendingMove(null);
      refreshOverdue();
    } catch (error: any) {
      move.revert?.();
      setPendingMove(null);
      showAlert("error", t("common.error"), error.response?.data?.message || t("sch.errorDrag"));
    } finally {
      setMoveSaving(false);
    }
  };

  const requestDeleteEditing = () => {
    if (editingAppointmentId === null) return;
    setAppointmentDeleteId(editingAppointmentId);
    setAppointmentDeleteConfirmVisible(true);
  };

  const requestDeleteDetail = () => {
    if (!detailAppointment) return;
    setAppointmentDeleteId(detailAppointment.id);
    setDetailVisible(false);
    setAppointmentDeleteConfirmVisible(true);
  };

  const confirmDeleteAppointment = async () => {
    if (appointmentDeleteId === null) return;
    try {
      setDeleteLoading(true);
      await appointmentApi.delete(appointmentDeleteId);
      setAppointments((prev) => prev.filter((a) => a.id !== appointmentDeleteId));
      setOverdueJobs((prev) => prev.filter((a) => a.id !== appointmentDeleteId));
      setAppointmentDeleteConfirmVisible(false);
      setAppointmentDeleteId(null);
      setAppointmentModalVisible(false);
      setEditingAppointmentId(null);
    } catch (error: any) {
      showAlert("error", t("common.error"), error.response?.data?.message || t("sch.errorSave"));
    } finally {
      setDeleteLoading(false);
    }
  };

  const requestDeleteTeam = (teamId: number) => {
    setDeleteTeamId(teamId);
    setDeleteTeamConfirmVisible(true);
  };

  const deleteTeamById = async (teamId: number): Promise<void> => {
    try {
      setDeleteLoading(true);
      await teamApi.delete(teamId);
      setTeams((prev) => prev.filter((t) => t.id !== teamId));
      setAppointments((prev) => prev.filter((a) => a.ekipId !== teamId));
    } catch (error: any) {
      showAlert("error", t("common.error"), error.response?.data?.message || t("sch.errorTeamDelete"));
    } finally {
      setDeleteLoading(false);
    }
  };

  const confirmDeleteTeam = async () => {
    if (deleteTeamId === null) return;
    await deleteTeamById(deleteTeamId);
    setDeleteTeamConfirmVisible(false);
    setDeleteTeamId(null);
  };

  const saveTeam = async (teamId: number, data: SaveTeamData): Promise<boolean> => {
    try {
      const res = await teamApi.update(teamId, data);
      setTeams((prev) => prev.map((t) => t.id === teamId ? res.data : t));
      return true;
    } catch (error: any) {
      showAlert("error", t("common.error"), error.response?.data?.message || t("sch.errorTeamAdd"));
      return false;
    }
  };

  const openDay = (date: Date) => {
    setCalendarDate(date);
    setMode("day");
  };

  const value: ScheduleContextValue = {
    pendingMove,
    cancelMove,
    confirmMove,
    moveSaving,
    calendarMode,
    isPhone,
    unassignTarget,
    requestUnassign,
    closeUnassign,
    confirmUnassign,
    isAdmin,
    visibleRange,
    editingQuoteId,
    todayStr,
    awaitingJobs,
    overdueJobs,
    noTeamsPromptVisible,
    closeNoTeamsPrompt: () => setNoTeamsPromptVisible(false),
    confirmNoTeamsPrompt: () => {
      setNoTeamsPromptVisible(false);
      setDetailVisible(false);
      setTeamModalVisible(true);
    },
    teamsManagerVisible,
    openTeamsManager: () => setTeamsManagerVisible(true),
    closeTeamsManager: () => setTeamsManagerVisible(false),
    openAssignJob,
    assigningJob,
    cancelJobTarget,
    requestCancelJob,
    closeCancelJob,
    confirmCancelJob,
    manualJobVisible,
    openManualJob,
    closeManualJob,
    saveManualJob,
    loading,
    teams,
    appointments,
    customers,
    companyUsers,
    events,
    filteredAppointments,
    containerWidth,
    setContainerWidth,
    mode,
    setMode,
    calendarDate,
    setCalendarDate,
    selectedTeamFilter,
    setSelectedTeamFilter,
    serviceTypes,
    alert,
    setAlertVisible: (v: boolean) => setAlert((prev) => ({ ...prev, visible: v })),
    teamModalVisible,
    openTeamModal: () => setTeamModalVisible(true),
    closeTeamModal: () => setTeamModalVisible(false),
    addTeam,
    teamFilterVisible,
    showTeamFilter: () => setTeamFilterVisible(true),
    closeTeamFilter: () => setTeamFilterVisible(false),
    openNewAppointment,
    appointmentModalVisible,
    closeAppointmentModal,
    saveAppointment,
    requestDeleteEditing,
    editingAppointmentId,
    selectedDate,
    setSelectedDate,
    dateInputText,
    setDateInputText,
    selectedCustomer,
    setSelectedCustomer,
    customerSearch,
    setCustomerSearch,
    timeInput,
    setTimeInput,
    selectedDuration,
    setSelectedDuration,
    customDurationText,
    setCustomDurationText,
    selectedTeamId,
    setSelectedTeamId,
    selectedService,
    setSelectedService,
    notlar,
    setNotlar,
    appointmentSaving,
    customerSelectVisible,
    openCustomerSelect: () => setCustomerSelectVisible(true),
    closeCustomerSelect: () => setCustomerSelectVisible(false),
    serviceSelectVisible,
    openServiceSelect: () => setServiceSelectVisible(true),
    closeServiceSelect: () => setServiceSelectVisible(false),
    detailVisible,
    detailAppointment,
    closeDetail: () => setDetailVisible(false),
    openDetail,
    editDetail,
    requestDeleteDetail,
    openDetailFromEvent,
    addMemberVisible,
    addMemberTeamId,
    openAddMember: (teamId) => {
      setAddMemberTeamId(teamId);
      setAddMemberVisible(true);
    },
    closeAddMember: () => {
      setAddMemberVisible(false);
      setAddMemberTeamId(null);
    },
    addMember,
    removeMembersVisible,
    removeTeamId,
    openRemoveMembers: (teamId) => {
      setRemoveTeamId(teamId);
      setRemoveMembersVisible(true);
    },
    closeRemoveMembers: () => {
      setRemoveMembersVisible(false);
      setRemoveTeamId(null);
    },
    removeMembers,
    teamDetailVisible,
    teamDetailId,
    openTeamDetail: (teamId) => {
      setTeamDetailId(teamId);
      setTeamDetailVisible(true);
    },
    closeTeamDetail: () => {
      setTeamDetailVisible(false);
      setTeamDetailId(null);
    },
    saveTeam,
    deleteTeamById,
    requestDeleteTeam,
    deleteTeamConfirmVisible,
    closeDeleteTeamConfirm: () => {
      setDeleteTeamConfirmVisible(false);
      setDeleteTeamId(null);
    },
    confirmDeleteTeam,
    appointmentDeleteConfirmVisible,
    closeAppointmentDeleteConfirm: () => {
      setAppointmentDeleteConfirmVisible(false);
      setAppointmentDeleteId(null);
    },
    confirmDeleteAppointment,
    deleteLoading,
    addLoading,
    removeLoading,
    openDay,
    handleDragEnd,
  };

  return (
    <ScheduleContext.Provider value={value}>
      {children}
    </ScheduleContext.Provider>
  );
}
