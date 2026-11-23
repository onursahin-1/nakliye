using Nakliye.Domain.Jobs;

namespace Nakliye.Application.Disputes;

/// <summary>UC-14 adım 6: yönetici kararı. Kısmi ödemede şoföre geçecek tutar girilir; gerekçe iki tarafa gösterilir.</summary>
public sealed record DisputeDecisionInput(DisputeDecision Decision, decimal? DriverAmount, string Reason);

/// <summary>Yönetici kuyruğunda bir itiraz. <see cref="CanDecide"/>: karşı taraf yanıt verdi ya da süresi doldu.</summary>
public sealed record DisputeQueueItem(
    Guid JobId,
    string PickupProvince,
    string DeliveryProvince,
    decimal Freight,
    string ShipperName,
    string DriverName,
    DisputeReason Reason,
    string OpenedBy,
    DateTimeOffset OpenedAt,
    DateTimeOffset ResponseDueAt,
    bool Responded,
    bool CanDecide);
