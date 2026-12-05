import { useEffect, useState } from "react";
import { View, Text, TextInput, TouchableOpacity, ScrollView, useWindowDimensions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { PaymentRecord } from "../../apiclient/payments";
import { useTheme } from "../../contexts/ThemeContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { formatIsoDate } from "../../utils/date";
import { serviceNo, quoteNo } from "../../utils/docNo";
import PdfPreviewDialog from "../PdfPreviewDialog";
import { useDocPreview } from "./useDocPreview";
import { usePayments } from "./PaymentsContext";
import { parseDate, type InvoiceFilter, type SourceFilter, type StatusFilter } from "./types";
import { periodLabel } from "./PeriodBar";
import OptionDropdownModal from "./modals/OptionDropdownModal";
import InvoiceModal from "./modals/InvoiceModal";

const PAGE = 20;

/**
 * Odeme listesi. Tasarim kararlari:
 * - En sik soru "kim odemedi, ne kadar?": durum sekmeleri sayi ve tutarla en ustte.
 * - Suzgecler tek satir: arama + Donem / Fatura / Kaynak (secili olan vurgulu) + Temizle.
 * - Satirda tek vurgu musteri ve tutar; servis/teklif bilgisi sade, tiklaninca onizleme.
 * - Bekleyen odemenin yasi ("12 gun") alacak takibi icin.
 * - Fatura ve odeme durumlari yazili rozet (ikon tek basina anlasilmiyordu).
 * - Tek sayfalama: "Daha fazla goster".
 */
export default function PaymentsListSection() {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const {
    period, ageFilter, setAgeFilter,
    statusFilter, setStatusFilter,
    searchQuery, setSearchQuery,
    invoiceFilter, setInvoiceFilter, invoiceDropdownOpen, setInvoiceDropdownOpen, invoiceOptions,
    sourceFilter, setSourceFilter, sourceDropdownOpen, setSourceDropdownOpen, sourceOptions,
    filteredServices, statusTotals,
    hasMore, loadMore,
    fetchData, formatAmount,
    setToggleAlert, openInvoice,
    selectMode, setSelectMode, selectedIds, toggleSelected,
  } = usePayments();
  const { width } = useWindowDimensions();
  const isPhone = width < 768;
  const doc = useDocPreview();
  const [visible, setVisible] = useState(PAGE);

  // Suzgec degisince bastan goster
  useEffect(() => setVisible(PAGE), [searchQuery, period, ageFilter, statusFilter, invoiceFilter, sourceFilter]);

  const shown = filteredServices.slice(0, visible);
  const remaining = filteredServices.length - shown.length;
  const anyFilter = !!searchQuery || !!ageFilter || invoiceFilter !== "all" || sourceFilter !== "all";

  const clearFilters = () => {
    setSearchQuery("");
    setAgeFilter(null);
    setInvoiceFilter("all");
    setSourceFilter("all");
  };
  // Liste sayfanin donemini izler; alacak kutusundan gelindiyse donem yerine alacak yasi
  const scopeLabel = ageFilter
    ? ageFilter === "any" ? t("pay.scopeAllReceivables") : t("pay.scopeAge", { age: ageFilter === "0-30" ? t("pay.age0") : ageFilter === "31-60" ? t("pay.age31") : t("pay.age60") })
    : periodLabel(period, t);

  const daysWaiting = (s: PaymentRecord) => {
    const d = parseDate(s.tarih);
    if (!d.getTime()) return null;
    return Math.max(0, Math.floor((Date.now() - d.getTime()) / 86400000));
  };

  // ---------------- Ust: durum sekmeleri
  const tabs: { key: StatusFilter; label: string; count: number; amount: number; color: string }[] = [
    { key: "bekliyor", label: t("pay.tabPending"), count: statusTotals.pending.count, amount: statusTotals.pending.amount, color: colors.warning },
    { key: "odendi", label: t("pay.tabPaid"), count: statusTotals.paid.count, amount: statusTotals.paid.amount, color: colors.success },
    { key: "all", label: t("pay.tabAll"), count: statusTotals.all.count, amount: statusTotals.all.amount, color: colors.primary },
  ];

  // ---------------- Suzgec dugmesi
  const filterBtn = (icon: any, label: string, active: boolean, onPress: () => void) => (
    <TouchableOpacity
      key={label}
      className="flex-row items-center h-9 px-3 rounded-lg border"
      style={{ backgroundColor: active ? colors.primary + "14" : colors.bgCard, borderColor: active ? colors.primary : colors.border }}
      onPress={onPress}
      accessibilityRole="button"
    >
      <Ionicons name={icon} size={13} color={active ? colors.primary : colors.textSecondary} />
      <Text className="text-xs font-medium ml-1.5 mr-1" style={{ color: active ? colors.primary : colors.text }} numberOfLines={1}>{label}</Text>
      <Ionicons name="chevron-down" size={13} color={colors.textMuted} />
    </TouchableOpacity>
  );

  // ---------------- Satir parcalari
  const docLink = (icon: any, title: string, meta: string, onPress?: () => void, key?: string) => (
    <TouchableOpacity
      key={key}
      className="flex-row items-center self-start mt-1"
      style={{ maxWidth: "100%" }}
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "link" : undefined}
      activeOpacity={0.6}
    >
      <Ionicons name={icon} size={12} color={colors.textMuted} />
      <Text className="text-xs ml-1.5 flex-shrink" numberOfLines={1} style={{ color: colors.textSecondary }}>
        <Text style={{ color: onPress ? colors.text : colors.textSecondary, fontWeight: onPress ? "500" : "400" }}>{title}</Text>
        {meta ? <Text style={{ color: colors.textMuted }}>{`  ·  ${meta}`}</Text> : null}
      </Text>
      {onPress ? <Ionicons name="open-outline" size={11} color={colors.primary} style={{ marginLeft: 5 }} /> : null}
    </TouchableOpacity>
  );

  // Servis formu: servis listesinde gorundugu gibi (sablon · aciklama); tarih ayri gosteriliyor
  const serviceLink = (s: PaymentRecord) =>
    docLink(
      "construct-outline",
      [s.docNo != null ? serviceNo(s.docNo, t) : null, s.templateName, s.serviceType || t("pay.serviceReport")].filter(Boolean).join(" · "),
      "",
      () => doc.openService(s.id),
      "svc"
    );

  // Kaynak: teklif (baslik · tarih · plan) ya da teklifsiz plan; hicbiri yoksa sade not
  const sourceLink = (s: PaymentRecord) => {
    const src = s.source;
    if (!src || src.kind === "direct") return docLink("remove-circle-outline", t("pay.lblDirect"), "", undefined, "src");
    const plan = [src.team, src.jobDate ? formatIsoDate(src.jobDate) : null].filter(Boolean).join(" ");
    if (src.kind === "quote" && src.quoteId) {
      return docLink(
        "document-text-outline",
        [src.quoteDocNo != null ? quoteNo(src.quoteDocNo, t) : null, src.quoteTitle?.trim() || (src.quoteDocNo == null ? t("pay.lblQuote") : null)].filter(Boolean).join(" · "),
        [src.quoteDate, plan ? `${t("pay.lblPlan")}: ${plan}` : ""].filter(Boolean).join("  ·  "),
        () => doc.openQuote(src.quoteId!),
        "src"
      );
    }
    return docLink("calendar-outline", t("pay.lblPlanNoQuote"), plan, undefined, "src");
  };

  // Teklif toplamindan farkliysa (ek is, indirim)
  const quoteNote = (s: PaymentRecord) => {
    const qt = s.source?.quoteTotal;
    if (s.source?.kind !== "quote" || qt == null || Math.abs(s.amount - qt) < 1) return null;
    const diff = s.amount - qt;
    return (
      <Text className="text-[11px] mt-0.5 text-right" style={{ color: colors.textMuted }} numberOfLines={1}>
        {t("pay.quoteTotal", { amount: formatAmount(qt) })}
        <Text style={{ color: diff > 0 ? colors.warning : colors.danger }}>{`  ${diff > 0 ? "+" : "−"}${formatAmount(Math.abs(diff))}`}</Text>
      </Text>
    );
  };

  const invoiceBadge = (s: PaymentRecord, full: boolean) => (
    <TouchableOpacity
      className="flex-row items-center justify-center h-8 px-2.5 rounded-lg border"
      style={{
        minWidth: full ? 112 : undefined,
        maxWidth: full ? 152 : undefined,
        backgroundColor: s.invoiced ? colors.primary + "14" : "transparent",
        borderColor: s.invoiced ? colors.primary + "55" : colors.border,
      }}
      onPress={() => openInvoice([s])}
      accessibilityRole="button"
      accessibilityLabel={s.invoiced ? `${t("pay.invoiced")} ${s.invoiceNo || ""} ${s.invoiceDate || ""}` : t("pay.notInvoiced")}
      {...({ title: s.invoiced ? [s.invoiceNo, s.invoiceDate].filter(Boolean).join(" · ") : t("pay.invAddHint") } as any)}
    >
      <Ionicons name={s.invoiced ? "receipt" : "add-circle-outline"} size={13} color={s.invoiced ? colors.primary : colors.textMuted} />
      <Text className="text-xs font-medium ml-1.5 flex-shrink" numberOfLines={1} style={{ color: s.invoiced ? colors.primary : colors.textSecondary, maxWidth: full ? 120 : 110 }}>
        {s.invoiced ? s.invoiceNo || t("pay.invoicedShort") : t("pay.notInvoicedShort")}
      </Text>
    </TouchableOpacity>
  );

  const payBadge = (s: PaymentRecord, full: boolean) => {
    const days = !s.paid ? daysWaiting(s) : null;
    const late = days != null && days >= 30;
    const color = s.paid ? colors.success : late ? colors.danger : colors.warning;
    return (
      <TouchableOpacity
        className="flex-row items-center justify-center h-8 px-2.5 rounded-lg"
        style={{ minWidth: full ? 112 : undefined, backgroundColor: color + "1A" }}
        onPress={() => setToggleAlert({ visible: true, record: s })}
        accessibilityRole="button"
      >
        <Ionicons name={s.paid ? "checkmark-circle" : "time-outline"} size={13} color={color} />
        <Text className="text-xs font-semibold ml-1.5" style={{ color }} numberOfLines={1}>
          {s.paid ? t("pay.paid") : days ? t("pay.pendingDays", { n: String(days) }) : t("pay.pending")}
        </Text>
      </TouchableOpacity>
    );
  };

  // ---------------- Toplu faturalandirma secimi
  const checkbox = (s: PaymentRecord) => {
    const on = selectedIds.includes(s.id);
    return (
      <TouchableOpacity className="mr-3" onPress={() => toggleSelected(s.id)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} hitSlop={8}>
        <Ionicons name={on ? "checkbox" : "square-outline"} size={20} color={on ? colors.primary : colors.textMuted} />
      </TouchableOpacity>
    );
  };
  const selectedRecords = filteredServices.filter((r) => selectedIds.includes(r.id));
  const selectedTotal = selectedRecords.reduce((a, r) => a + (r.amount || 0), 0);
  const unbilledVisible = shown.filter((r) => !r.invoiced);

  // ---------------- Satirlar
  const desktopRow = (s: PaymentRecord) => (
    <View key={s.id} className="flex-row items-center px-4 py-3" style={{ borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: selectMode && selectedIds.includes(s.id) ? colors.primary + "0D" : undefined }}>
      {selectMode ? checkbox(s) : null}
      <Text className="w-24 text-xs" style={{ color: colors.textSecondary }}>{s.tarih}</Text>
      <View className="flex-1 pr-4" style={{ minWidth: 0 }}>
        <Text className="text-sm font-semibold" style={{ color: colors.text }} numberOfLines={1}>{s.customer}</Text>
        {serviceLink(s)}
        {sourceLink(s)}
      </View>
      <View className="w-36 items-end pr-4">
        <Text className="text-sm font-semibold" style={{ color: colors.text }}>{formatAmount(s.amount)}</Text>
        {quoteNote(s)}
      </View>
      <View className="w-40 items-start pr-2">{invoiceBadge(s, true)}</View>
      <View className="w-32 items-start">{payBadge(s, true)}</View>
    </View>
  );

  const phoneRow = (s: PaymentRecord) => (
    <View key={s.id} className="px-4 py-3.5" style={{ borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: selectMode && selectedIds.includes(s.id) ? colors.primary + "0D" : undefined }}>
      <View className="flex-row items-start">
        {selectMode ? checkbox(s) : null}
        <Text className="flex-1 pr-3 text-sm font-semibold" style={{ color: colors.text }} numberOfLines={2}>{s.customer}</Text>
        <View className="items-end">
          <Text className="text-sm font-semibold" style={{ color: colors.text }}>{formatAmount(s.amount)}</Text>
          {quoteNote(s)}
        </View>
      </View>
      {serviceLink(s)}
      {sourceLink(s)}
      <View className="flex-row items-center mt-3">
        <Text className="text-xs flex-1" style={{ color: colors.textSecondary }}>{s.tarih}</Text>
        <View className="flex-row gap-2">
          {invoiceBadge(s, false)}
          {payBadge(s, false)}
        </View>
      </View>
    </View>
  );

  return (
    <View className="rounded-2xl border mb-6 overflow-hidden" style={{ backgroundColor: colors.bgCard2, borderColor: colors.borderAlt }}>
      {/* Baslik */}
      <View className="flex-row items-center px-4 pt-4 pb-3">
        <Ionicons name="wallet-outline" size={18} color={colors.primary} />
        <Text className="text-base font-semibold ml-2" style={{ color: colors.text }}>{t("pay.listTitle")}</Text>
        {/* Hangi kayitlar listeleniyor: donem ya da alacak suzgeci (kaldirilabilir) */}
        <View
          className="flex-row items-center ml-2 px-2.5 h-7 rounded-full"
          style={{ backgroundColor: ageFilter ? colors.warning + "1F" : colors.bgInput }}
        >
          <Text className="text-xs font-medium" style={{ color: ageFilter ? colors.warning : colors.textSecondary }} numberOfLines={1}>{scopeLabel}</Text>
          {ageFilter ? (
            <TouchableOpacity className="ml-1.5" onPress={() => { setAgeFilter(null); setStatusFilter("all"); setSearchQuery(""); }} accessibilityLabel={t("pay.clearFilters")}>
              <Ionicons name="close" size={14} color={colors.warning} />
            </TouchableOpacity>
          ) : null}
        </View>
        <View className="flex-1" />
        <TouchableOpacity
          className="h-8 px-3 rounded-lg flex-row items-center justify-center mr-2"
          style={{ backgroundColor: selectMode ? colors.primary + "1F" : colors.bgInput }}
          onPress={() => setSelectMode(!selectMode)}
          accessibilityRole="button"
        >
          <Ionicons name={selectMode ? "close" : "receipt-outline"} size={14} color={selectMode ? colors.primary : colors.textSecondary} />
          {isPhone && !selectMode ? null : (
            <Text className="text-xs font-semibold ml-1.5" style={{ color: selectMode ? colors.primary : colors.textSecondary }}>
              {selectMode ? t("common.cancel") : t("pay.bulkInvoice")}
            </Text>
          )}
        </TouchableOpacity>
        <TouchableOpacity
          className="h-8 w-8 rounded-lg items-center justify-center"
          style={{ backgroundColor: colors.bgInput }}
          onPress={() => fetchData()}
          accessibilityRole="button"
          accessibilityLabel={t("pay.refresh")}
        >
          <Ionicons name="refresh-outline" size={16} color={colors.textSecondary} />
        </TouchableOpacity>
      </View>

      {/* Durum sekmeleri: sayi ve tutar */}
      <View className="flex-row gap-2 px-4">
        {tabs.map((tab) => {
          const on = statusFilter === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              className="flex-1 rounded-xl px-3 py-2.5 border"
              style={{ backgroundColor: on ? tab.color + "14" : colors.bgCard, borderColor: on ? tab.color : colors.border }}
              onPress={() => setStatusFilter(tab.key)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
            >
              <View className="flex-row items-center">
                <Text className="text-xs font-semibold" style={{ color: on ? tab.color : colors.textSecondary }} numberOfLines={1}>{tab.label}</Text>
                <Text className="text-xs ml-1.5" style={{ color: colors.textMuted }}>{tab.count}</Text>
              </View>
              <Text className={`${isPhone ? "text-sm" : "text-base"} font-bold mt-0.5`} style={{ color: on ? colors.text : colors.textSecondary }} numberOfLines={1}>
                {formatAmount(tab.amount)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Suzgecler: telefonda arama ustte, dugmeler yatay kayar */}
      <View className={isPhone ? "px-4 pt-3 pb-3" : "flex-row items-center gap-2 px-4 pt-3 pb-3"}>
        <View
          className="flex-row items-center h-9 rounded-lg px-3 border"
          style={[{ backgroundColor: colors.bgCard, borderColor: colors.border }, isPhone ? { marginBottom: 8 } : { flex: 1, minWidth: 180 }]}
        >
          <Ionicons name="search-outline" size={15} color={colors.textMuted} />
          <TextInput
            style={{ color: colors.text, flex: 1, marginLeft: 8, fontSize: 13 }}
            placeholder={t("pay.searchHint")}
            placeholderTextColor={colors.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery ? (
            <TouchableOpacity onPress={() => setSearchQuery("")} accessibilityLabel={t("pay.clearFilters")}>
              <Ionicons name="close-circle" size={15} color={colors.textMuted} />
            </TouchableOpacity>
          ) : null}
        </View>
        <ScrollView horizontal={isPhone} showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, alignItems: "center" }} style={isPhone ? undefined : { flexGrow: 0 }}>
          <View className="flex-row gap-2 items-center">
            {filterBtn("receipt-outline", invoiceOptions.find((o) => o.value === invoiceFilter)?.label || "", invoiceFilter !== "all", () => setInvoiceDropdownOpen(true))}
            {filterBtn("git-branch-outline", sourceOptions.find((o) => o.value === sourceFilter)?.label || "", sourceFilter !== "all", () => setSourceDropdownOpen(true))}
            {anyFilter ? (
              <TouchableOpacity className="h-9 px-2 justify-center" onPress={clearFilters} accessibilityRole="button">
                <Text className="text-xs font-semibold" style={{ color: colors.primary }}>{t("pay.clearFilters")}</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </ScrollView>
      </View>

      {/* Toplu faturalandirma cubugu */}
      {selectMode ? (
        <View className="flex-row flex-wrap items-center gap-2 px-4 py-3" style={{ backgroundColor: colors.primary + "12", borderTopWidth: 1, borderTopColor: colors.border }}>
          <Text className="text-sm font-semibold" style={{ color: colors.text }}>
            {t("pay.nSelected", { n: String(selectedRecords.length) })}
            {selectedRecords.length ? <Text style={{ color: colors.textSecondary, fontWeight: "400" }}>{`  ·  ${formatAmount(selectedTotal)}`}</Text> : null}
          </Text>
          <View className="flex-1" />
          {unbilledVisible.length ? (
            <TouchableOpacity
              className="h-9 px-3 justify-center"
              onPress={() => unbilledVisible.forEach((r) => !selectedIds.includes(r.id) && toggleSelected(r.id))}
              accessibilityRole="button"
            >
              <Text className="text-xs font-semibold" style={{ color: colors.primary }}>{t("pay.selectUnbilled", { n: String(unbilledVisible.length) })}</Text>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity
            className="h-9 px-4 rounded-lg flex-row items-center"
            style={{ backgroundColor: colors.primary, opacity: selectedRecords.length ? 1 : 0.5 }}
            disabled={!selectedRecords.length}
            onPress={() => openInvoice(selectedRecords)}
            accessibilityRole="button"
          >
            <Ionicons name="checkmark" size={14} color="white" />
            <Text className="text-xs font-semibold ml-1.5" style={{ color: "white" }}>{t("pay.invSave")}</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {/* Liste */}
      {!isPhone && filteredServices.length > 0 ? (
        <View className="flex-row items-center px-4 py-2" style={{ backgroundColor: colors.bgCard, borderTopWidth: 1, borderTopColor: colors.border }}>
          <Text className="w-24 text-xs font-semibold" style={{ color: colors.textSecondary }}>{t("pay.colDate")}</Text>
          <Text className="flex-1 text-xs font-semibold" style={{ color: colors.textSecondary }}>{t("pay.colCustomer")}</Text>
          <Text className="w-36 text-xs font-semibold text-right pr-4" style={{ color: colors.textSecondary }}>{t("pay.colAmount")}</Text>
          <Text className="w-40 text-xs font-semibold" style={{ color: colors.textSecondary }}>{t("pay.invoiceColumn")}</Text>
          <Text className="w-32 text-xs font-semibold" style={{ color: colors.textSecondary }}>{t("pay.paymentColumn")}</Text>
        </View>
      ) : null}

      {filteredServices.length === 0 ? (
        <View className="items-center py-12 px-6" style={{ borderTopWidth: 1, borderTopColor: colors.border }}>
          <Ionicons name={anyFilter || statusFilter !== "all" ? "search-outline" : "wallet-outline"} size={34} color={colors.textMuted} />
          <Text className="text-sm text-center mt-3" style={{ color: colors.textSecondary }}>
            {anyFilter || statusFilter !== "all" ? t("pay.noMatch") : t("pay.noRecords")}
          </Text>
          {anyFilter ? (
            <TouchableOpacity className="mt-3" onPress={clearFilters}>
              <Text className="text-sm font-semibold" style={{ color: colors.primary }}>{t("pay.clearFilters")}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : (
        <View>{shown.map((s) => (isPhone ? phoneRow(s) : desktopRow(s)))}</View>
      )}

      {remaining > 0 || hasMore ? (
        <TouchableOpacity
          className="h-11 items-center justify-center flex-row"
          style={{ borderTopWidth: 1, borderTopColor: colors.border }}
          onPress={() => (remaining > 0 ? setVisible((v) => v + PAGE) : loadMore())}
          accessibilityRole="button"
        >
          <Text className="text-sm font-semibold" style={{ color: colors.primary }}>
            {remaining > 0 ? t("pay.showMore", { n: String(Math.min(PAGE, remaining)) }) : t("pay.loadMore")}
          </Text>
          <Ionicons name="chevron-down" size={15} color={colors.primary} style={{ marginLeft: 4 }} />
        </TouchableOpacity>
      ) : null}

      <OptionDropdownModal
        visible={invoiceDropdownOpen}
        title={t("pay.selectInvoiceStatus")}
        options={invoiceOptions}
        value={invoiceFilter}
        onSelect={(v) => setInvoiceFilter(v as InvoiceFilter)}
        onClose={() => setInvoiceDropdownOpen(false)}
      />
      <OptionDropdownModal
        visible={sourceDropdownOpen}
        title={t("pay.selectSource")}
        options={sourceOptions}
        value={sourceFilter}
        onSelect={(v) => setSourceFilter(v as SourceFilter)}
        onClose={() => setSourceDropdownOpen(false)}
      />
      <InvoiceModal />
      <PdfPreviewDialog
        visible={doc.preview.visible}
        title={doc.preview.title}
        html={doc.preview.html}
        zoom={doc.zoom}
        onZoomChange={doc.setZoom}
        onClose={doc.close}
        onDownload={doc.download}
        downloadLabel={doc.preview.downloadLabel}
        loading={doc.preview.loading}
        error={doc.preview.error}
      />
    </View>
  );
}
