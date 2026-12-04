import { View, Text, TextInput, TouchableOpacity, ScrollView, useWindowDimensions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { PaymentRecord } from "../../apiclient/payments";
import { formatIsoDate } from "../../utils/date";
import PdfPreviewDialog from "../PdfPreviewDialog";
import { useDocPreview } from "./useDocPreview";
import { useTheme } from "../../contexts/ThemeContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { usePayments } from "./PaymentsContext";
import { TIME_FILTERS, type TimeFilter, type InvoiceFilter, type SourceFilter } from "./types";
import StatusDropdownModal from "./modals/StatusDropdownModal";
import OptionDropdownModal from "./modals/OptionDropdownModal";

const INVOICE_COL_WIDTH = 40;
const PAYMENT_COL_WIDTH = 90;
const ROW_BTN_HEIGHT = 32;

export default function PaymentsListSection() {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const {
    timeFilter,
    setTimeFilter,
    statusFilter,
    setStatusFilter,
    statusDropdownOpen,
    setStatusDropdownOpen,
    searchQuery,
    setSearchQuery,
    statusOptions,
    invoiceFilter,
    setInvoiceFilter,
    invoiceDropdownOpen,
    setInvoiceDropdownOpen,
    invoiceOptions,
    sourceFilter,
    setSourceFilter,
    sourceDropdownOpen,
    setSourceDropdownOpen,
    sourceOptions,
    filteredServices,
    listPage,
    setListPage,
    listTotalPages,
    pagedServices,
    hasMore,
    loadMore,
    fetchData,
    formatAmount,
    setToggleAlert,
    setInvoiceAlert,
  } = usePayments();

  // Servis formu / teklif onizlemesi bu sayfanin ustunde acilir (servis/teklif ekranina gitmeden)
  const doc = useDocPreview();
  // Telefonda satir alt alta: musteri + tutar, kaynak, butonlar (yan yana sikisinca ad ve tarih kiriliyordu)
  const { width } = useWindowDimensions();
  const isPhone = width < 768;
  const openQuote = (id: number) => doc.openQuote(id);
  const openService = (id: number) => doc.openService(id);

  // Kaynak zinciri: [Teklif #12 ›] [Plan · Ekip · tarih] [Servis #34 ›]; teklif ve servis tiklaninca acilir
  const chip = (icon: any, label: string, onPress?: () => void, key?: string) => (
    <TouchableOpacity
      key={key || label}
      className="flex-row items-center h-6 px-2 rounded-md max-w-[260px]"
      style={{ backgroundColor: onPress ? colors.primary + "14" : colors.bgInput }}
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "link" : undefined}
    >
      <Ionicons name={icon} size={11} color={onPress ? colors.primary : colors.textSecondary} />
      <Text className="text-[11px] font-medium ml-1 flex-shrink" style={{ color: onPress ? colors.primary : colors.textSecondary }} numberOfLines={1}>{label}</Text>
      {onPress ? <Ionicons name="chevron-forward" size={10} color={colors.primary} style={{ marginLeft: 2 }} /> : null}
    </TouchableOpacity>
  );
  const sourceLine = (s: PaymentRecord) => {
    const src = s.source;
    const parts = [];
    if (!src || src.kind === "direct") {
      parts.push(chip("construct-outline", t("pay.srcDirect", { id: String(s.id) }), () => openService(s.id), "svc"));
    } else {
      if (src.kind === "quote" && src.quoteId) {
        // Teklif basligi numaradan daha ayirt edici; basliksiz eski tekliflerde numara
        parts.push(chip("document-text-outline", src.quoteTitle?.trim() || t("pay.srcQuote", { id: String(src.quoteId) }), () => openQuote(src.quoteId!), "q"));
      }
      const planBits = [t("pay.srcPlan"), src.team, src.jobDate ? formatIsoDate(src.jobDate) : null].filter(Boolean).join(" · ");
      parts.push(chip("calendar-outline", planBits, undefined, "p"));
      parts.push(chip("construct-outline", t("pay.srcService", { id: String(s.id) }), () => openService(s.id), "svc"));
    }
    return <View className="flex-row flex-wrap items-center gap-1 mt-1.5">{parts}</View>;
  };
  // Tekliften gelen odemede servis tutari teklif toplamindan farkliysa (ek is, indirim) not dusulur
  const quoteNote = (s: PaymentRecord) => {
    const qt = s.source?.quoteTotal;
    if (s.source?.kind !== "quote" || qt == null || Math.abs(s.amount - qt) < 1) return null;
    const diff = s.amount - qt;
    return (
      <Text className="text-[10px] mt-0.5 text-right" style={{ color: colors.textSecondary }} numberOfLines={1}>
        {t("pay.quoteTotal", { amount: formatAmount(qt) })}
        <Text style={{ color: diff > 0 ? colors.warning : colors.danger }}>{`  ${t("pay.quoteDiff", { diff: `${diff > 0 ? "+" : "−"}${formatAmount(Math.abs(diff))}` })}`}</Text>
      </Text>
    );
  };

  const timeFilterLabel = (f: TimeFilter) =>
    f === "all" ? t("pay.all") : f === "gun" ? t("pay.today") : f === "hafta" ? t("pay.thisWeek") : t("pay.thisMonth");

  return (
    <View style={{ backgroundColor: colors.bgCard2, borderColor: colors.border }} className="rounded-xl border p-3 flex-1 min-h-[500px]">
      <Text style={{ color: colors.text }} className="text-xs font-bold mb-3">{t("pay.list")}</Text>

      <View className="flex-row flex-wrap gap-2 mb-3 items-center">
        <View style={{ backgroundColor: colors.bgCard, borderColor: colors.border }} className="flex-row items-center h-8 rounded-lg px-2">
          <Ionicons name="search-outline" size={14} color={colors.textMuted} />
          <TextInput
            style={{ color: colors.text }}
            className="w-28 text-xs ml-1.5"
            placeholder={t("pay.search")}
            placeholderTextColor={colors.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery("")}>
              <Ionicons name="close-circle" size={14} color={colors.textMuted} />
            </TouchableOpacity>
          )}
        </View>

        {TIME_FILTERS.map((f) => (
          <TouchableOpacity
            key={f}
            className={`px-3 h-8 rounded-lg items-center justify-center ${
              timeFilter === f ? "" : "border"
            }`}
            style={timeFilter === f ? { backgroundColor: colors.primary } : { backgroundColor: colors.bgCard, borderColor: colors.border }}
            onPress={() => setTimeFilter(f)}
          >
            <Text className="text-xs font-medium" style={{ color: timeFilter === f ? "white" : colors.textSecondary }}>
              {timeFilterLabel(f)}
            </Text>
          </TouchableOpacity>
        ))}

        <View className="relative">
          <TouchableOpacity
            style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
            className="flex-row items-center h-8 px-3 rounded-lg"
            onPress={() => setStatusDropdownOpen(true)}
          >
            <Ionicons name="wallet-outline" size={13} color={colors.textMuted} />
            <Text style={{ color: colors.text }} className="text-xs ml-1.5 mr-2">
              {statusOptions.find((s) => s.value === statusFilter)?.label}
            </Text>
            <Ionicons name="chevron-down" size={14} color={colors.textMuted} />
          </TouchableOpacity>
        </View>

        <View className="relative">
          <TouchableOpacity
            style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
            className="flex-row items-center h-8 px-3 rounded-lg"
            onPress={() => setInvoiceDropdownOpen(true)}
          >
            <Ionicons name="receipt-outline" size={13} color={colors.textMuted} />
            <Text style={{ color: colors.text }} className="text-xs ml-1.5 mr-2">
              {invoiceOptions.find((s) => s.value === invoiceFilter)?.label}
            </Text>
            <Ionicons name="chevron-down" size={14} color={colors.textMuted} />
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={{ backgroundColor: sourceFilter !== "all" ? colors.primary + "15" : colors.bgCard, borderColor: sourceFilter !== "all" ? colors.primary : colors.border, borderWidth: 1 }}
          className="flex-row items-center h-8 px-3 rounded-lg"
          onPress={() => setSourceDropdownOpen(true)}
        >
          <Ionicons name="git-branch-outline" size={13} color={colors.textMuted} />
          <Text style={{ color: colors.text }} className="text-xs ml-1.5 mr-2">
            {sourceOptions.find((s) => s.value === sourceFilter)?.label}
          </Text>
          <Ionicons name="chevron-down" size={14} color={colors.textMuted} />
        </TouchableOpacity>

        <TouchableOpacity
          style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
          className="h-8 w-8 rounded-lg items-center justify-center"
          onPress={() => {
            setTimeFilter("all");
            setStatusFilter("all");
            setSourceFilter("all");
            setInvoiceFilter("all");
            setSearchQuery("");
            fetchData();
          }}
        >
          <Ionicons name="refresh-outline" size={18} color={colors.textMuted} />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={{ maxHeight: 500 }}
        indicatorStyle={colors.indicatorBg as any}
        stickyHeaderIndices={filteredServices.length > 0 && !isPhone ? [0] : []}
      >
        {filteredServices.length > 0 && !isPhone && (
          <View
            style={{ backgroundColor: colors.bgCard2 }}
            className="flex-row items-center px-1 pb-1.5"
          >
            <View className="flex-1">
              <Text
                className="text-[10px] font-semibold"
                style={{ color: colors.textMuted }}
                numberOfLines={1}
              >
                {t("pay.servicesColumn")}
              </Text>
            </View>
            <View className="mr-1.5 items-center justify-center" style={{ width: INVOICE_COL_WIDTH }}>
              <Text
                className="text-[10px] font-semibold"
                style={{ color: colors.textMuted }}
                numberOfLines={1}
              >
                {t("pay.invoiceColumn")}
              </Text>
            </View>
            <View className="items-center justify-center" style={{ width: PAYMENT_COL_WIDTH }}>
              <Text
                className="text-[10px] font-semibold"
                style={{ color: colors.textMuted }}
                numberOfLines={1}
              >
                {t("pay.paymentColumn")}
              </Text>
            </View>
          </View>
        )}

        {filteredServices.length === 0 ? (
          <View className="items-center py-10">
            <Ionicons name="wallet-outline" size={40} color={colors.textMuted} />
            <Text style={{ color: colors.textMuted }} className="text-sm mt-3">{t("pay.noRecords")}</Text>
          </View>
        ) : (
          pagedServices.map((s) => {
            const buttons = (
              <View className="flex-row items-center">
                <TouchableOpacity
                  className="items-center justify-center rounded-lg mr-1.5"
                  style={{ width: INVOICE_COL_WIDTH, height: ROW_BTN_HEIGHT, borderWidth: 1, borderColor: colors.border, backgroundColor: s.invoiced ? colors.primary + '15' : colors.bgCard }}
                  onPress={() => setInvoiceAlert({ visible: true, record: s })}
                  accessibilityRole="button"
                  accessibilityLabel={s.invoiced ? t("pay.invoiced") : t("pay.notInvoiced")}
                >
                  <Ionicons name={s.invoiced ? "receipt" : "receipt-outline"} size={14} color={s.invoiced ? colors.primary : colors.textMuted} />
                </TouchableOpacity>

                <TouchableOpacity
                  className="flex-row items-center justify-center rounded-lg"
                  style={{ width: PAYMENT_COL_WIDTH, height: ROW_BTN_HEIGHT, borderWidth: 1, borderColor: colors.border, backgroundColor: s.paid ? colors.success + '15' : colors.warning + '15' }}
                  onPress={() => setToggleAlert({ visible: true, record: s })}
                >
                  <Ionicons name={s.paid ? "checkmark-circle" : "time"} size={14} color={s.paid ? colors.success : colors.warning} />
                  <Text className="text-xs font-medium ml-1" style={{ color: s.paid ? colors.success : colors.warning }}>
                    {s.paid ? t("pay.paid") : t("pay.pending")}
                  </Text>
                </TouchableOpacity>
              </View>
            );
            const info = (
              <>
                <Text style={{ color: colors.text }} className="text-sm font-medium">{s.customer}</Text>
                <Text style={{ color: colors.textSecondary }} className="text-xs mt-0.5">{s.serviceType || t("pay.serviceReport")} · {s.tarih}</Text>
              </>
            );
            const amount = (
              <View className="items-end">
                <Text style={{ color: colors.text }} className="text-sm font-semibold">{formatAmount(s.amount)}</Text>
                {quoteNote(s)}
              </View>
            );
            if (isPhone) {
              return (
                <View key={s.id} style={{ borderColor: colors.border }} className="px-1 py-3 border-b">
                  <View className="flex-row items-start">
                    <View className="flex-1 pr-3">{info}</View>
                    {amount}
                  </View>
                  {sourceLine(s)}
                  <View className="flex-row justify-end mt-2.5">{buttons}</View>
                </View>
              );
            }
            return (
              <View
                key={s.id}
                style={{ borderColor: colors.border }}
                className="flex-row items-center justify-between px-1 py-2.5 border-b"
              >
                <View className="flex-1 pr-2">
                  {info}
                  {sourceLine(s)}
                </View>
                <View className="mr-3">{amount}</View>
                {buttons}
              </View>
            );
          })
        )}
      </ScrollView>

      {listTotalPages > 1 && (
        <View className="flex-row items-center justify-center gap-3 mt-3 pt-3" style={{ borderColor: colors.border, borderTopWidth: 1 }}>
          <TouchableOpacity
            disabled={listPage === 0}
            onPress={() => setListPage(listPage - 1)}
            className="px-4 py-2 rounded-lg"
            style={{ backgroundColor: listPage === 0 ? colors.bgInput : colors.primary, opacity: listPage === 0 ? 0.5 : 1 }}
          >
            <Text className="text-sm" style={{ color: "white" }}>{t("pay.previous")}</Text>
          </TouchableOpacity>
          <Text className="text-sm" style={{ color: colors.textSecondary }}>
            {listPage + 1} / {listTotalPages}
          </Text>
          <TouchableOpacity
            disabled={listPage >= listTotalPages - 1}
            onPress={() => setListPage(listPage + 1)}
            className="px-4 py-2 rounded-lg"
            style={{ backgroundColor: listPage >= listTotalPages - 1 ? colors.bgInput : colors.primary, opacity: listPage >= listTotalPages - 1 ? 0.5 : 1 }}
          >
            <Text className="text-sm" style={{ color: "white" }}>{t("pay.next")}</Text>
          </TouchableOpacity>
        </View>
      )}

      {hasMore && (
        <TouchableOpacity
          className="h-10 rounded-lg items-center justify-center mt-1"
          style={{ backgroundColor: colors.bgCard, borderColor: colors.border, borderWidth: 1 }}
          onPress={loadMore}
        >
          <Text style={{ color: colors.primary }} className="font-semibold text-sm">{t("pay.loadMore")}</Text>
        </TouchableOpacity>
      )}

      <StatusDropdownModal />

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

      <OptionDropdownModal
        visible={sourceDropdownOpen}
        title={t("pay.selectSource")}
        options={sourceOptions}
        value={sourceFilter}
        onSelect={(v) => setSourceFilter(v as SourceFilter)}
        onClose={() => setSourceDropdownOpen(false)}
      />

      <OptionDropdownModal
        visible={invoiceDropdownOpen}
        title={t("pay.selectInvoiceStatus")}
        options={invoiceOptions}
        value={invoiceFilter}
        onSelect={(v) => setInvoiceFilter(v as InvoiceFilter)}
        onClose={() => setInvoiceDropdownOpen(false)}
      />
    </View>
  );
}
