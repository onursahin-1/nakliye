using Nakliye.Domain.Users;

namespace Nakliye.Application.Accounts;

/// <param name="Note">Durumu açıklayan kısa not, ör. askıya alma gerekçesi.</param>
public sealed record UserListItem(
    Guid Id,
    UserRole Role,
    UserStatus Status,
    string Phone,
    string? FullName,
    string? CompanyName,
    string? TaxNumber,
    DateTimeOffset CreatedAt,
    string? Note,
    DateTimeOffset? LastLoginAt,
    double? RatingAverage,
    int RatingCount);

public sealed record UserListResult(IReadOnlyList<UserListItem> Items, int Total, int Page, int PageSize);

public sealed record VehicleInfo(string Plate, Domain.Freight.TrailerType TrailerType, decimal CapacityTons);

public sealed record DocumentSummary(DocumentType Type, DocumentStatus Status, DateOnly? ValidUntil);

public enum HistoryKind
{
    Registered = 0,
    Submitted = 1,
    DocumentApproved = 2,
    DocumentRejected = 3,
    AdminAdded = 4,
    Suspended = 5,
    Reactivated = 6,
}

/// <param name="ActorPhone">İşlemi yapan yönetici; kullanıcının kendi işlemlerinde boş.</param>
public sealed record AccountHistoryItem(DateTimeOffset At, HistoryKind Kind, DocumentType? DocumentType, string? Reason, string? ActorPhone);

/// <param name="CanDelete">Devam eden işi yok ve kendisi/son yönetici değil.</param>
/// <param name="BlockReason">Askıya alma veya silme yapılamıyorsa nedeni.</param>
public sealed record UserDetail(
    Guid Id,
    UserRole Role,
    UserStatus Status,
    string Phone,
    string? FullName,
    DateTimeOffset CreatedAt,
    string? SuspensionReason,
    string? CompanyName,
    string? TaxNumber,
    IReadOnlyList<VehicleInfo> Vehicles,
    IReadOnlyList<DocumentSummary> Documents,
    IReadOnlyList<AccountHistoryItem> History,
    bool CanSuspend,
    bool CanDelete,
    string? BlockReason,
    DateTimeOffset? LastLoginAt,
    decimal HeldInEscrow,
    double? RatingAverage,
    int RatingCount);
