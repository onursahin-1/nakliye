namespace Nakliye.Domain.Common;

/// <summary>Kimliği olan tüm alan nesnelerinin tabanı.</summary>
public abstract class Entity
{
    protected Entity(Guid id)
    {
        if (id == Guid.Empty)
        {
            throw new DomainException("Kimlik boş olamaz.");
        }

        Id = id;
    }

    // EF Core'un nesneyi veritabanından oluşturabilmesi için.
    protected Entity()
    {
    }

    public Guid Id { get; private set; }
}
