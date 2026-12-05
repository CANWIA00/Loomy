import { useRef } from "react";
import { View, Text, ActivityIndicator, ScrollView, useWindowDimensions } from "react-native";
import { useTheme } from "../../contexts/ThemeContext";
import { useLanguage } from "../../contexts/LanguageContext";
import ScreenHeader from "../../components/ScreenHeader";
import { PaymentsProvider, usePayments } from "../../components/payments/PaymentsContext";
import PeriodBar from "../../components/payments/PeriodBar";
import FinanceKpis from "../../components/payments/FinanceKpis";
import CashflowChart from "../../components/payments/CashflowChart";
import ReceivablesCard from "../../components/payments/ReceivablesCard";
import PaymentsListSection from "../../components/payments/PaymentsListSection";
import { useFinanceData } from "../../components/payments/useFinanceData";
import CustomAlert from "../../components/CustomAlert";

/**
 * Finans sayfasi, yukaridan asagi:
 * 1) Tek donem secimi (her sey ona gore)
 * 2) Dort ozet kart: Tahsilat · Alacak · Gider · Net nakit
 * 3) Nakit akisi grafigi + alacak takibi (yas kutulari, en cok borclular, stok degeri)
 * 4) Odemeler listesi (ayni donem; alacak kutusundan gelince o alacaklar)
 */
function FinansScreenInner() {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const {
    loading, period, setPeriod, dataVersion, registerFocusList,
    toggleAlert, setToggleAlert, handleTogglePaid,
    invoiceAlert, setInvoiceAlert, handleToggleInvoiced,
  } = usePayments();
  const { width } = useWindowDimensions();
  const isPhone = width < 768;
  const wide = width >= 1100;
  const data = useFinanceData(period, dataVersion);

  const scrollRef = useRef<ScrollView>(null);
  const listY = useRef(0);
  registerFocusList(() => scrollRef.current?.scrollTo({ y: Math.max(0, listY.current - 12), animated: true }));

  if (loading) {
    return (
      <View style={{ backgroundColor: colors.bg }} className="flex-1 items-center justify-center">
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={{ color: colors.textSecondary }} className="text-sm mt-3">{t("pay.loading")}</Text>
      </View>
    );
  }

  return (
    <>
      <ScrollView ref={scrollRef} style={{ backgroundColor: colors.bg }} className="flex-1" indicatorStyle={colors.indicatorBg as any}>
        <View className="w-full max-w-6xl mx-auto px-4 pt-4 pb-8">
          <ScreenHeader title={t("pay.title")} subtitle={t("pay.subtitle")} />
          <PeriodBar period={period} onChange={setPeriod} availablePeriods={data.overview?.availablePeriods || []} compact={isPhone} />
          <FinanceKpis data={data} columns={isPhone ? 2 : 4} />

          {wide ? (
            <View className="flex-row gap-4 mb-6 items-start">
              <View style={{ flex: 3, minWidth: 0 }}>
                <CashflowChart data={data} />
              </View>
              <View style={{ flex: 2, minWidth: 0 }}>
                <ReceivablesCard data={data} />
              </View>
            </View>
          ) : (
            <View className="gap-4 mb-6">
              <CashflowChart data={data} />
              <ReceivablesCard data={data} />
            </View>
          )}

          <View onLayout={(e) => (listY.current = e.nativeEvent.layout.y)}>
            <PaymentsListSection />
          </View>
        </View>
      </ScrollView>

      <CustomAlert
        visible={toggleAlert.visible}
        type="confirm"
        title={toggleAlert.record?.paid ? t("dash.confirmRevert") : t("dash.confirmMarkPaid")}
        message={toggleAlert.record?.paid
          ? t("dash.confirmRevertMsg", { name: toggleAlert.record?.customer || "" })
          : t("dash.confirmMarkPaidMsg", { name: toggleAlert.record?.customer || "" })}
        onClose={() => setToggleAlert({ visible: false, record: null })}
        onConfirm={() => {
          if (toggleAlert.record) handleTogglePaid(toggleAlert.record);
        }}
        confirmText={t("common.confirm")}
      />

      <CustomAlert
        visible={invoiceAlert.visible}
        type="confirm"
        title={invoiceAlert.record?.invoiced ? t("pay.confirmRevertInvoice") : t("pay.confirmMarkInvoiced")}
        message={invoiceAlert.record?.invoiced
          ? t("pay.confirmRevertInvoiceMsg", { name: invoiceAlert.record?.customer || "" })
          : t("pay.confirmMarkInvoicedMsg", { name: invoiceAlert.record?.customer || "" })}
        onClose={() => setInvoiceAlert({ visible: false, record: null })}
        onConfirm={() => {
          if (invoiceAlert.record) handleToggleInvoiced(invoiceAlert.record);
        }}
        confirmText={t("common.confirm")}
      />
    </>
  );
}

export default function FinansScreen() {
  return (
    <PaymentsProvider>
      <FinansScreenInner />
    </PaymentsProvider>
  );
}
