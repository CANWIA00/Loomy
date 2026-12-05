# Satış faturası: yol haritası ve notlar

_Son güncelleme: 06/12/2026_

Loomy fatura **kesmez**. Yasal e-Fatura/e-Arşiv'i yalnızca GİB'in kendi portalı ya da GİB'den izinli
özel entegratörler kesebilir. Bu not, hangi yolun neden seçildiğini ve ileride neyin yapılabileceğini kaydeder.

## Şu an yapılan (1. yol: GİB portalına yönlendirme, ücretsiz)

- **Fatura takibi:** servis başına `invoiced`, `invoiceNo`, `invoiceDate`. Tek tek ya da toplu işaretleme
  (`PUT /payments/invoice`), finans sayfasında "Faturası kesilmemiş servisler".
- **Müşteri vergi bilgisi:** `Customer.taxNo` (VKN 10 hane / TCKN 11 hane), `Customer.taxOffice`.
- **"GİB portalı için bilgileri hazırla":** `POST /payments/invoice-draft { ids }`
  (`backend/src/services/invoiceDraft.ts`). Alıcı, kalemler (KDV hariç birim fiyat), KDV ve toplamlar
  kopyala düğmeleriyle gelir. Kullanıcı faturayı GİB e-Arşiv portalında **kendisi** keser ve
  numarayı uygulamaya girer.
  - Portal adresi tek yerde: `GIB_EARSIV_PORTAL_URL` (`frontend/components/payments/modals/InvoiceDraftView.tsx`).
  - Tutar kuralı: servis tutarı (`fee`) KDV **dahil**. Ürünlü serviste kalemler ürünler ve işçilik;
    dövizli üründe kayıt anındaki kur, KDV hariç toplamdan geri hesaplanır (kur kayıtta saklanmıyor).
    Birden çok döviz varsa tek özet satır verilir.

## Bilerek yapılmayanlar

- **GİB portalını yazılımla otomatik kullanmak** (resmi olmayan kütüphaneler): her firmanın GİB şifresini
  saklamayı gerektirir, portal değişince çalışmaz ve izin durumu belirsizdir. **Yapılmayacak.**
- **GİB'e doğrudan entegrasyon:** firmanın kendi faturaları için tek yazılıma izin veriliyor; başka firmalar
  adına fatura kesen çok firmalı bir uygulamaya uygun değil.
- **Özel entegratör olmak:** lisans, denetim ve güvenlik sertifikası yükü gerçekçi değil.

## İleride (2. yol: özel entegratör API'si ile otomatik kesim)

Fatura sayısı artınca ya da kullanıcılar isteyince:

1. Entegratör seç. Not alınan seçenekler (koşullar satıcı beyanı; seçimde güncel haliyle doğrulanmalı):
   - BirFatura: "Birlikte Büyüyelim" ücretsiz paketi, ayda yaklaşık 20 kontör (devretmez), API var.
   - Faturaentegrator: API erişimi paketlerde ücretsiz olduğunu söylüyor; kontör ayrıca.
   - GEM: yeni üyeye 100 kontör.
   - Diğerleri: Paraşüt, Logo İşbaşı, Nilvera, Uyumsoft, QNB eFinans.
2. **Her firma kendi entegratör hesabını** Ayarlar'dan bağlar (API anahtarı şifreli saklanır). Fatura o
   firmanın adına kesilir, kotası/ücreti o firmanın olur.
3. Önce entegratörün **test ortamı (sandbox)**. `invoice-draft` zaten alıcı + kalem + KDV verisini üretiyor;
   aynı veri entegratörün JSON API'sine gönderilir, dönen fatura no + PDF servise yazılır.
4. Alıcı e-Fatura mükellefi mi kontrolü (entegratör yapar) → e-Fatura ya da e-Arşiv.
5. İptal ve iade faturası akışı.
6. Mali müşavir kontrolü: KDV oranları (kalem bazında; ürünlerde `vatRate` alanı var ama toplam hesabı
   şu an tek oran kullanıyor), istisna, tevkifat, fatura serisi.

## Açık konular

- Kalem bazında farklı KDV oranı (ürün `vatRate`) toplam hesabına yansıtılmıyor; entegratör aşamasında ele alınmalı.
- 1 Ocak 2027'den itibaren e-Arşiv'e kayıtlı olmayanların bazı ödeme sistemleri üzerinden e-Arşiv kesebileceği
  basında yer aldı (598 sıra no. tebliğ); resmi kaynaktan takip edilmeli.
