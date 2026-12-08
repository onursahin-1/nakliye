# Faz 2 · Paket 5 risk değerlendirmesi inceleme eki

**İş paketi sahibi:** Berat Kaan Tunalı  
**İnceleyen:** Meryem Can  
**Ek kayıt tarihi:** 8 Aralık 2026

11 Kasım tarihli *YZ Kullanım Beyanı — Nakliye Faz 2* taslağının 3. sayfasında başkasına ait kayda erişim riski için TC-19’a atıf yapılıyor. Meryem Can risk belgesini test raporuyla karşılaştırdı. TC-19, bir ilanın şoföre uygun olup olmadığını sınar. Yetkisiz kullanıcının başkasına ait iş talebini görmesini veya yanıtlamasını sınayan entegrasyon testi ise `Strangers_CannotSeeOrAnswerTheRequests_OrTheJob` adını taşır. Bu risk için düzeltilmiş test referansı budur. [Test raporunda TC-19](https://github.com/onursahin-1/nakliye/blob/ce30e7d6b68f81c8f6f699fa3ee001b88063f159/docs/kalite/test-raporu.md#L51) · [Yetkisiz erişim testi](https://github.com/onursahin-1/nakliye/blob/ce30e7d6b68f81c8f6f699fa3ee001b88063f159/backend/tests/Nakliye.IntegrationTests/MatchingEndpointsTests.cs#L175)

| Değerlendirme | D | I | R | DIR | Bant |
| --- | ---: | ---: | ---: | ---: | --- |
| 11 Kasım taslağındaki öneri | 3 | 3 | 3 | 21 | 2 |
| Meryem’in kaynak karşılaştırmasından sonraki değerlendirme | 3 | 3 | 4 | 28 | 2 |

R puanındaki artışın dayanağı, risk ile test arasındaki hatalı eşleştirmenin bağımsız kaynak karşılaştırmasıyla bulunması ve doğru testin belirlenmesidir. Güncel skor 0,8 × 3 × 3 × 4 = 28,8 değerinin aşağı yuvarlanmasıyla 28 olur.
