# SonarCloud statik analiz ve kalite kapısı

Faz 1 bitti tanımında "Yeni kodun birim testi var ve SonarCloud kalite kapısı geçti" maddesi vardı, ama repoda SonarCloud
kurulu değildi. 8 Aralık 2026'da [iş akışı](../../.github/workflows/sonar.yml) eklendi; çalışması için repo sahibinin
aşağıdaki kurulumu bir kez yapması gerekiyor. Kurulum yapılana kadar iş akışı adımları atlar ve CI'ı kırmaz.

## Neden mümkün?

SonarQube Cloud'un ücretsiz planı özel repolarda 50 bin satıra kadar analiz yapıyor. Repodaki C# ve TypeScript kodu
(boş satır ve yorumlar hariç, migration dosyaları hariç) yaklaşık 37 bin satır.

## Ne analiz ediliyor?

| SonarCloud projesi | Kapsam | Kapsam raporu |
| --- | --- | --- |
| `<org>_nakliye-backend` | `backend/` (C#, .NET tarayıcısı) | Birim testlerinden OpenCover; yalnızca Domain + Application (K7 ile aynı) |
| `<org>_nakliye-web` | `mobile/src`, `admin/src` (TypeScript) | Mobil Jest lcov; panel kapsamdan muaf (kapsam aracı kurulu değil) |

## Kurulum (repo sahibi: Onur)

1. [sonarcloud.io](https://sonarcloud.io)'ya GitHub hesabıyla gir, `onursahin-1` için organizasyon oluştur (Free plan).
2. **Analyze new project** ile iki proje aç: anahtarları `<org>_nakliye-backend` ve `<org>_nakliye-web` olsun.
   Her iki projede **Administration → Analysis Method** altında *Automatic Analysis*'i kapat (analizi GitHub Actions yapar).
3. **My Account → Security** altında bir token üret.
4. GitHub'da repo **Settings → Secrets and variables → Actions**:
   - *Secrets* sekmesine `SONAR_TOKEN` = üretilen token
   - *Variables* sekmesine `SONAR_ORGANIZATION` = SonarCloud organizasyon anahtarı
5. Bir PR aç ya da `main`'e gönder; **SonarCloud** iş akışı iki işi çalıştırır, sonuç PR'a yorum olarak düşer.

## Kalite kapısı

Varsayılan "Sonar way" kapısı yeni kodda %80 kapsam ister. Projenin kendi eşiği (K7) %70 olduğu için iki seçenek var:
kapıyı olduğu gibi bırakmak ya da SonarCloud'da %70 kapsamlı özel bir kapı tanımlamak. Bu karar ekibindir.

Kalite kapısını birleştirme için zorunlu yapmak isterseniz, branch protection'da **SonarCloud** kontrollerini
"required" olarak işaretleyin.
