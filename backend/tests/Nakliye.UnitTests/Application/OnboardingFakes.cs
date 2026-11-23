using Nakliye.Application.Abstractions;
using Nakliye.Application.Onboarding;
using Nakliye.Domain.Users;

namespace Nakliye.UnitTests.Application;

/// <summary>OnboardingService'i veritabanı ve dosya deposu olmadan test etmek için sahte nesneler.</summary>
internal sealed class OnboardingTestContext
{
    public static readonly byte[] JpegBytes = [0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3];
    public static readonly byte[] PdfBytes = "%PDF-1.7 test"u8.ToArray();

    public OnboardingTestContext(UserRole role = UserRole.Driver)
    {
        User = User.Register("+905321234567", role, Clock.UtcNow);
        Users.Add(User);
        Service = new OnboardingService(Users, Companies, Documents, Storage, UnitOfWork, Clock);
    }

    public static DateOnly NextYear => DateOnly.FromDateTime(TestData.Now.UtcDateTime).AddYears(1);

    public User User { get; }

    public FakeClock Clock { get; } = new();

    public FakeUserRepository Users { get; } = new();

    public FakeCompanyRepository Companies { get; } = new();

    public FakeDocumentRepository Documents { get; } = new();

    public FakeFileStorage Storage { get; } = new();

    public CountingUnitOfWork UnitOfWork { get; } = new();

    public OnboardingService Service { get; }

    public static UploadedFile File(byte[] bytes) => new(new MemoryStream(bytes), bytes.Length);

    public static List<UploadedFile> Jpegs(int count) => Enumerable.Range(0, count).Select(_ => File(JpegBytes)).ToList();

    public Task<DocumentInfo> UploadAsync(DocumentType type, int files = 1, DateOnly? validUntil = null) =>
        Service.UploadDocumentAsync(User.Id, type, validUntil ?? NextYear, Jpegs(files), CancellationToken.None);

    /// <summary>Şoförün göndermeye hazır hâli: ad soyad, ehliyet ve SRC.</summary>
    public async Task PrepareDriverAsync()
    {
        await Service.UpdateProfileAsync(User.Id, new ProfileInput("Mehmet Kaya", null, null), CancellationToken.None);
        await UploadAsync(DocumentType.DriverLicense, files: 2);
        await UploadAsync(DocumentType.Src);
    }
}

internal sealed class FakeCompanyRepository : ICompanyRepository
{
    public List<Company> Items { get; } = [];

    public Task<Company?> FindAsync(Guid userId, CancellationToken cancellationToken) =>
        Task.FromResult(Items.SingleOrDefault(c => c.UserId == userId));

    public Task<IReadOnlyList<Company>> ListAsync(IReadOnlyCollection<Guid> userIds, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<Company>>(Items.Where(c => userIds.Contains(c.UserId)).ToList());

    public Task<bool> IsTaxNumberTakenAsync(string taxNumber, Guid exceptUserId, CancellationToken cancellationToken) =>
        Task.FromResult(Items.Any(c => c.TaxNumber == taxNumber && c.UserId != exceptUserId));

    public void Add(Company company) => Items.Add(company);
}

internal sealed class FakeDocumentRepository : IDocumentRepository
{
    public List<Document> Items { get; } = [];

    public Task<IReadOnlyList<Document>> ListForUserAsync(Guid userId, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<Document>>(Items.Where(d => d.UserId == userId).ToList());

    public Task<IReadOnlyList<Document>> ListForUsersAsync(IReadOnlyCollection<Guid> userIds, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<Document>>(Items.Where(d => userIds.Contains(d.UserId)).ToList());

    public Task<Document?> FindAsync(Guid id, CancellationToken cancellationToken) =>
        Task.FromResult(Items.SingleOrDefault(d => d.Id == id));

    public void Add(Document document) => Items.Add(document);

    public void Remove(Document document) => Items.Remove(document);
}

internal sealed class FakeFileStorage : IFileStorage
{
    public Dictionary<string, (byte[] Content, string ContentType)> Files { get; } = [];

    /// <summary>true ise bir sonraki yazma başarısız olur (depo kesintisi).</summary>
    public bool FailNextSave { get; set; }

    public Task SaveAsync(string key, byte[] content, string contentType, CancellationToken cancellationToken)
    {
        if (FailNextSave)
        {
            FailNextSave = false;
            throw new IOException("Depoya ulaşılamadı.");
        }

        Files[key] = (content, contentType);
        return Task.CompletedTask;
    }

    public Task<byte[]> ReadAsync(string key, CancellationToken cancellationToken) =>
        Files.TryGetValue(key, out var file) ? Task.FromResult(file.Content) : throw new FileNotFoundException(key);

    /// <summary>true ise silme başarısız olur (depo kesintisi); dosya yerinde kalır.</summary>
    public bool FailDeletes { get; set; }

    public Task DeleteAsync(string key, CancellationToken cancellationToken)
    {
        if (FailDeletes)
        {
            throw new IOException("Depoya ulaşılamadı.");
        }

        Files.Remove(key);
        return Task.CompletedTask;
    }
}
