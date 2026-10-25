using System.Security.Cryptography;
using Nakliye.Application.Abstractions;
using Nakliye.Infrastructure.Storage;

namespace Nakliye.IntegrationTests;

/// <summary>Belge şifrelemesi (R4). Konteyner gerektirmez; bellek içi depo kullanır.</summary>
public sealed class EncryptedFileStorageTests
{
    private static readonly byte[] Key = RandomNumberGenerator.GetBytes(32);
    private static readonly byte[] Content = "%PDF-1.7 vergi levhası"u8.ToArray();

    [Fact]
    public async Task RoundTrip_ReturnsOriginal_AndStoresCiphertext()
    {
        var inner = new MemoryStorage();
        var storage = new EncryptedFileStorage(inner, Key);

        await storage.SaveAsync("documents/a/1.pdf", Content, "application/pdf", CancellationToken.None);

        Assert.NotEqual(Content, inner.Files["documents/a/1.pdf"]);
        Assert.Equal(Content, await storage.ReadAsync("documents/a/1.pdf", CancellationToken.None));
    }

    [Fact]
    public async Task SameContent_EncryptsDifferentlyEachTime()
    {
        var inner = new MemoryStorage();
        var storage = new EncryptedFileStorage(inner, Key);

        await storage.SaveAsync("a", Content, "application/pdf", CancellationToken.None);
        await storage.SaveAsync("b", Content, "application/pdf", CancellationToken.None);

        Assert.NotEqual(inner.Files["a"], inner.Files["b"]);
    }

    [Fact]
    public async Task TamperedFile_IsRejected()
    {
        var inner = new MemoryStorage();
        var storage = new EncryptedFileStorage(inner, Key);
        await storage.SaveAsync("a", Content, "application/pdf", CancellationToken.None);
        inner.Files["a"][^1] ^= 0xFF;

        await Assert.ThrowsAnyAsync<CryptographicException>(() => storage.ReadAsync("a", CancellationToken.None));
    }

    [Fact]
    public async Task FileMovedUnderAnotherKey_IsRejected()
    {
        var inner = new MemoryStorage();
        var storage = new EncryptedFileStorage(inner, Key);
        await storage.SaveAsync("documents/owner/1.pdf", Content, "application/pdf", CancellationToken.None);
        inner.Files["documents/attacker/1.pdf"] = inner.Files["documents/owner/1.pdf"];

        await Assert.ThrowsAnyAsync<CryptographicException>(() => storage.ReadAsync("documents/attacker/1.pdf", CancellationToken.None));
    }

    [Fact]
    public async Task WrongKey_CannotDecrypt()
    {
        var inner = new MemoryStorage();
        await new EncryptedFileStorage(inner, Key).SaveAsync("a", Content, "application/pdf", CancellationToken.None);

        var other = new EncryptedFileStorage(inner, RandomNumberGenerator.GetBytes(32));

        await Assert.ThrowsAnyAsync<CryptographicException>(() => other.ReadAsync("a", CancellationToken.None));
    }

    [Theory]
    [InlineData("")]
    [InlineData("dG9vLXNob3J0")]
    [InlineData("not base64!")]
    public void InvalidEncryptionKey_FailsAtStartup(string key)
    {
        var options = new StorageOptions { EncryptionKey = key };

        Assert.Throws<InvalidOperationException>(options.ReadEncryptionKey);
    }

    private sealed class MemoryStorage : IFileStorage
    {
        public Dictionary<string, byte[]> Files { get; } = [];

        public Task SaveAsync(string key, byte[] content, string contentType, CancellationToken cancellationToken)
        {
            Files[key] = content;
            return Task.CompletedTask;
        }

        public Task<byte[]> ReadAsync(string key, CancellationToken cancellationToken) => Task.FromResult(Files[key]);

        public Task DeleteAsync(string key, CancellationToken cancellationToken)
        {
            Files.Remove(key);
            return Task.CompletedTask;
        }
    }
}
