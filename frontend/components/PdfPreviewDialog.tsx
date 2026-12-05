import { useRef } from "react";
import { View, Text, TouchableOpacity, Modal, Platform, ActivityIndicator } from "react-native";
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
          <View className="flex-row items-center justify-between px-4 py-3 border-b" style={{ borderColor: colors.border }}>
            <Text className="text-lg font-bold" style={{ color: colors.text }}>{title}</Text>
            <TouchableOpacity
              className="h-9 px-4 rounded-lg items-center justify-center"
              style={{ backgroundColor: colors.bgInput }}
              onPress={close}
            >
              <Text className="text-sm font-medium" style={{ color: colors.text }}>{t("common.close")}</Text>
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
        </View>
        <View style={{ backgroundColor: colors.bgCard, paddingBottom: Platform.OS === "web" ? 0 : insets.bottom }}>
          <View className="px-4 py-3 border-t" style={{ borderColor: colors.border }}>
            <View className="flex-row items-center justify-center gap-4 mb-3">
            <TouchableOpacity
              onPress={() => applyZoom(pdfZoom - 20)}
              className="w-9 h-9 rounded-lg items-center justify-center"
              style={{ backgroundColor: colors.bgInput }}
            >
              <Ionicons name="remove" size={20} color={colors.text} />
            </TouchableOpacity>
            <Text className="text-sm font-semibold min-w-[70px] text-center" style={{ color: colors.text }}>
              %{pdfZoom}
            </Text>
            <TouchableOpacity
              onPress={() => applyZoom(pdfZoom + 20)}
              className="w-9 h-9 rounded-lg items-center justify-center"
              style={{ backgroundColor: colors.bgInput }}
            >
              <Ionicons name="add" size={20} color={colors.text} />
            </TouchableOpacity>
          </View>
          <View className="flex-row gap-3">
            {onShare && (
              <TouchableOpacity
                className="flex-1 h-12 rounded-xl items-center justify-center flex-row gap-2"
                style={{ backgroundColor: colors.success }}
                onPress={onShare}
                disabled={loading || !!error}
                accessibilityRole="button"
                accessibilityLabel={shareLabel}
              >
                <Ionicons name="share-social-outline" size={20} color="white" />
                <Text className="font-semibold" style={{ color: "white" }}>{shareLabel}</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              className="flex-1 h-12 rounded-xl items-center justify-center flex-row gap-2"
              style={{ backgroundColor: colors.primary }}
              onPress={onDownload}
              disabled={loading || !!error}
              accessibilityRole="button"
              accessibilityLabel={downloadLabel}
            >
              <Ionicons name="download-outline" size={20} color="white" />
              <Text className="font-semibold" style={{ color: "white" }}>{downloadLabel}</Text>
            </TouchableOpacity>
          </View>
        </View>
        </View>
      </View>
    </Modal>
  );
}
