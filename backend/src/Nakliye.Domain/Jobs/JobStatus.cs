namespace Nakliye.Domain.Jobs;

/// <summary>Eşleşmiş bir işin yaşam döngüsü (UC-04, UC-05, UC-12, UC-14).</summary>
public enum JobStatus
{
    /// <summary>İşveren şoförü onayladı, navlun emanette.</summary>
    Matched = 0,

    /// <summary>Yük araca yüklendi.</summary>
    Loaded = 1,

    /// <summary>Şoför yolda.</summary>
    InTransit = 2,

    /// <summary>Şoför teslim etti, işverenin onayı bekleniyor.</summary>
    Delivered = 3,

    /// <summary>Teslimde anlaşmazlık var, ödeme bekletiliyor.</summary>
    Disputed = 4,

    /// <summary>Teslim onaylandı, ödeme şoföre aktarıldı.</summary>
    Completed = 5,

    /// <summary>Yükleme yapılmadan iptal edildi.</summary>
    Cancelled = 6,
}
