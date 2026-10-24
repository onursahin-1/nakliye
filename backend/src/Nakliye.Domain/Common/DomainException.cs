namespace Nakliye.Domain.Common;

/// <summary>Bir iş kuralı ihlal edildiğinde fırlatılır. API katmanı bunu 400/409 yanıtına çevirir.</summary>
public sealed class DomainException : Exception
{
    public DomainException(string message)
        : base(message)
    {
    }

    public DomainException()
    {
    }

    public DomainException(string message, Exception innerException)
        : base(message, innerException)
    {
    }
}
