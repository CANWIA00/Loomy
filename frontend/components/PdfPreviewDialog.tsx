import { useRef } from "react";
import { View, Text, TouchableOpacity, Modal, Platform, ActivityIndicator, useWindowDimensions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { WebView } from "react-native-webview";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../contexts/ThemeContext";
import { useLanguage } from "../contexts/LanguageContext";
import PdfPreviewWeb from "./PdfPreviewWeb";

interface PdfPreviewDialogProps {
  visible: boolean;
  title: string;
  html: string;
  zoom: number;
  onZoomChange: (z: number) => void;
  onClose: () => void;
  onDownload: () => void;
  downloadLabel: string;
  /** Verilirse indirmenin yaninda "Paylas" (WhatsApp, e-posta vb. sistem paylasim menusu) */
  onShare?: () => void;
  shareLabel?: string;
  /** Belge hazirlanirken (finanstan acilirken veri cekiliyor) */
  loading?: boolean;
  /** Belge yuklenemediyse onizleme yerine gosterilir */
  error?: string;
}

/** Servis formu / teklif PDF onizlemesi (servis, teklif ve finans ekranlarinda ortak) */
export default function PdfPreviewDialog({ visible, title, html, zoom: pdfZoom, onZoomChange: setPdfZoom, onClose, onDownload, downloadLabel, onShare, shareLabel, loading, error }: PdfPreviewDialogProps) {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const insets = useSafeAreaInsets();
  const webViewRef = useRef<WebView>(null);
  const zoomRef = useRef(50);
  const close = onClose;
  const busy = !!loading || !!error;
  // Genis ekranda aksiyonlar baslik satirinda; telefonda basparmak hizasinda alt cubukta
  const { width } = useWindowDimensions();
  const wide = width >= 768;
  const noOutline = Platform.OS === "web" ? ({ outlineStyle: "none" } as any) : null;

  /** Indir (paylas varsa ikincil) ve Paylas (ana aksiyon) */
  const actionButtons = (fill: boolean) => {
    const h = fill ? "h-11" : "h-9";
    const primaryStyle = { backgroundColor: colors.primary, opacity: busy ? 0.5 : 1 };
    const secondaryStyle = { backgroundColor: colors.bgInput, borderColor: colors.border, borderWidth: 1, opacity: busy ? 0.5 : 1 };
    const btn = (key: string, icon: keyof typeof Ionicons.glyphMap, label: string, onPress: () => void, primary: boolean) => (
      <TouchableOpacity
        key={key}
        className={`${h} px-4 rounded-lg flex-row items-center justify-center ${fill ? "flex-1" : ""}`}
        style={[primary ? primaryStyle : secondaryStyle, noOutline]}
        onPress={onPress}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel={label}
      >
        <Ionicons name={icon} size={16} color={primary ? "white" : colors.text} />
        <Text className="text-sm font-semibold ml-2" style={{ color: primary ? "white" : colors.text }} numberOfLines={1}>{label}</Text>
      </TouchableOpacity>
    );
    return [
      btn("download", "download-outline", downloadLabel, onDownload, !onShare),
      onShare ? btn("share", "share-social-outline", shareLabel || "", onShare, true) : null,
    ];
  };

  const applyZoom = (next: number) => {
    const z = Math.max(20, Math.min(400, next));
    zoomRef.current = z;
    setPdfZoom(z);
    webViewRef.current?.injectJavaScript(`
      (function(){
        var scale=${(z / 100).toFixed(2)};
        var m=document.querySelector('meta[name="viewport"]');
        if(m) m.content='width=device-width, initial-scale='+scale+', minimum-scale=0.2, maximum-scale=5.0, user-scalable=yes';
      })(); true;
    `);
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={close}>
      <View className="flex-1" style={{ backgroundColor: colors.bg }}>
        <View style={{ backgroundColor: colors.bgCard, paddingTop: insets.top }}>
          <View className="flex-row items-center px-4 py-3 border-b gap-2" style={{ borderColor: colors.border }}>
            <Text className="flex-1 text-lg font-bold" style={{ color: colors.text }} numberOfLines={1}>{title}</Text>
            {wide && actionButtons(false)}
            {wide && <View style={{ width: 1, height: 24, backgroundColor: colors.border, marginHorizontal: 4 }} />}
            <TouchableOpacity
              className="w-9 h-9 rounded-lg items-center justify-center"
              style={[{ backgroundColor: colors.bgInput }, noOutline]}
              onPress={close}
              accessibilityRole="button"
              accessibilityLabel={t("common.close")}
            >
              <Ionicons name="close" size={20} color={colors.text} />
            </TouchableOpacity>
          </View>
        </View>
        <View className="flex-1">
          {error ? (
            <View className="flex-1 items-center justify-center px-6">
              <Ionicons name="alert-circle-outline" size={36} color={colors.danger} />
              <Text className="text-sm text-center mt-2" style={{ color: colors.textSecondary }}>{error}</Text>
            </View>
          ) : loading ? (
            <View className="flex-1 items-center justify-center">
              <ActivityIndicator size="large" color={colors.primary} />
            </View>
          ) : Platform.OS === "web" ? (
            <PdfPreviewWeb pdfZoom={pdfZoom} html={html} onZoomChange={setPdfZoom} />
          ) : (
            <View style={{ flex: 1, backgroundColor: "#e5e5e5" }}>
              <WebView
                ref={webViewRef}
                source={{ html: html }}
                style={{ flex: 1, backgroundColor: "white" }}
                originWhitelist={["*"]}
                scalesPageToFit={true}
                setBuiltInZoomControls={true}
                setDisplayZoomControls={false}
                nestedScrollEnabled={true}
                scrollEnabled={true}
                bounces={false}
                overScrollMode="never"
                showsHorizontalScrollIndicator={true}
                showsVerticalScrollIndicator={true}
                javaScriptEnabled
                domStorageEnabled
                injectedJavaScriptBeforeContentLoaded={`
                  (function() {
                    var meta = document.querySelector('meta[name="viewport"]');
                    if (!meta) { meta = document.createElement('meta'); meta.name = 'viewport'; document.head.appendChild(meta); }
                    meta.content = 'width=device-width, initial-scale=0.5, minimum-scale=0.2, maximum-scale=5.0, user-scalable=yes';
                    document.documentElement.style.webkitTextSizeAdjust = '100%';
                  })();
                  true;
                `}
              />
            </View>
          )}
          {!busy && (
            // Yakinlastirma: onizlemenin uzerinde, altta ortada yuzen kucuk hap
            <View
              pointerEvents="box-none"
              style={{ position: "absolute", left: 0, right: 0, bottom: 16, alignItems: "center", zIndex: 10 }}
            >
              <View
                className="flex-row items-center h-9 rounded-full px-1"
                style={{ backgroundColor: colors.bgCard, borderColor: colors.border, borderWidth: 1, shadowColor: "#000", shadowOpacity: 0.18, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 4 }}
              >
                <TouchableOpacity onPress={() => applyZoom(pdfZoom - 20)} className="w-8 h-8 items-center justify-center rounded-full" style={noOutline} accessibilityRole="button" accessibilityLabel={t("common.zoomOut")}>
                  <Ionicons name="remove" size={16} color={colors.textSecondary} />
                </TouchableOpacity>
                <Text className="text-xs font-semibold text-center" style={{ color: colors.text, minWidth: 44 }}>%{pdfZoom}</Text>
                <TouchableOpacity onPress={() => applyZoom(pdfZoom + 20)} className="w-8 h-8 items-center justify-center rounded-full" style={noOutline} accessibilityRole="button" accessibilityLabel={t("common.zoomIn")}>
                  <Ionicons name="add" size={16} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>
        {!wide && (
          <View style={{ backgroundColor: colors.bgCard, paddingBottom: Platform.OS === "web" ? 0 : insets.bottom }}>
            <View className="flex-row gap-3 px-4 py-3 border-t" style={{ borderColor: colors.border }}>
              {actionButtons(true)}
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
}
