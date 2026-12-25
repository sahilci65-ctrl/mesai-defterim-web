# Tanıtım sitesi yenilemesi — kısa tasarım (26 Ara 2026)

## Niyet
mesaidefterim.com çok sade görünüyordu. Ana sayfa, uygulamayı anlatan hareketli ve videolu bir
tanıtım sayfasına dönüşür; hesaplayıcılar ve gizlilik sayfası aynı görsel dile geçer.
Amaç değişmez: Google'dan gelen işçiyi uygulamaya taşımak (CLAUDE.md §1).

## Hedefler / hedef dışı
- Hedef: video arka planlı kahraman bölümü + telefon çerçevesinde gerçek uygulama ekranı,
  kaydırınca beliren bölümler, "Nasıl çalışır", özellikler, SSS, Google Play çağrısı.
- Hedef: mobilde hızlı açılış. Video yalnız masaüstü/tablette ve sayfa yüklendikten SONRA
  iner; telefonda ve "veri tasarrufu"nda yalnız poster görseli. `prefers-reduced-motion`
  açıksa video ve animasyon yok.
- Hedef dışı: hesap koduna (calc-web.ts, parameters.ts) ve gizlilik METNİNE dokunmak,
  App Store rozeti (iPhone sürümü henüz yayında değil; yalnız "yakında iPhone'da" yazısı).
- Kaçınılacak: karanlık desen, pop-up, abartılı pazarlama dili, kesin hukuki hüküm.

## Yaklaşımlar
1. **Mevcut Astro sitesini yeniden giydirmek (seçilen).** Bileşenler, SEO şemaları, adresler
   korunur; tasarım token'ları ve ana sayfa yeniden yazılır. Ek bağımlılık yok.
2. Ayrı bir tanıtım sayfası (ör. /uygulama/) — ana sayfa yine sade kalırdı, istenen bu değil.
3. Animasyon kütüphanesi (GSAP vb.) — JS bütçesini (< 50 KB) zorlar; IntersectionObserver +
   CSS yeterli.

## Görsel dil
- Renkler: gece laciverti #0D1D40, mürekkep laciverti #242B7D (uygulama), vardiya turuncusu
  #EE8A00 (ek kazanç), kağıt #F4F5FB, para yeşili #1E7B34 (sonuçlar), metin #1A1F36.
- Yazı: başlık ve büyük rakamlar için tek harici aile (Bricolage Grotesque, kendi
  sunucumuzdan woff2, latin + latin-ext); gövde sistem fontu.
- İmza öğesi: uygulamanın takvimindeki mesai rozetleri ("+2s", "+1:30") ve "eline geçmesi
  gereken" kartı. Tek büyük hareketli an: bordro karşılaştırması görününce rakamların sayması.
- Video: Higgsfield ile üretilmiş, insansız, alacakaranlıkta ışıkları yanan sanayi bölgesi
  (vardiya bitişi). Lacivert örtüyle koyulaştırılır; metin her zaman okunur kalır.

## Builder'a kalanlar
Bölüm metinlerinin son hali, kırpılmış ekran görüntüleri, hesaplayıcı sayfalarındaki satır içi
stillerin sınıflara taşınması (yalnız görünüm).
