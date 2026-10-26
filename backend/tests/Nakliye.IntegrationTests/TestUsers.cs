using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;

namespace Nakliye.IntegrationTests;

/// <summary>Testlerde UC-07 akışıyla gerçek kullanıcı açıp oturumlu istemci döner.</summary>
internal static class TestUsers
{
    public static async Task<HttpClient> SignUpAsync(ApiFactory factory, string role)
    {
        var client = factory.CreateClient();
        var phone = Seed.RandomPhone();
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync(Url("/auth/otp"), new { phone })).StatusCode);

        var verify = await ReadAsync(await client.PostAsJsonAsync(Url("/auth/otp/verify"), new { phone, code = factory.Sms.LastCodeFor(phone) }));
        var register = await client.PostAsJsonAsync(Url("/auth/register"), new
        {
            registrationToken = verify.GetProperty("registrationToken").GetString(),
            role,
        });
        var session = await ReadAsync(register);

        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", session.GetProperty("accessToken").GetString());
        return client;
    }

    /// <summary>Yönetici paneline giriş: kod /auth/otp ile istenir, /admin/auth/otp/verify ile doğrulanır.</summary>
    public static async Task<HttpClient> SignInAdminAsync(ApiFactory factory)
    {
        var client = factory.CreateClient();
        var phone = ApiFactory.AdminPhone;
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync(Url("/auth/otp"), new { phone })).StatusCode);
        var session = await ReadAsync(await client.PostAsJsonAsync(Url("/admin/auth/otp/verify"), new { phone, code = factory.Sms.LastCodeFor(phone) }));

        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", session.GetProperty("accessToken").GetString());
        return client;
    }

    public static async Task<HttpResponseMessage> UploadAsync(HttpClient client, string type, string? validUntil, params (string Name, byte[] Bytes)[] files)
    {
        using var form = new MultipartFormDataContent();
        if (validUntil is not null)
        {
            form.Add(new StringContent(validUntil), "validUntil");
        }

        foreach (var (name, bytes) in files)
        {
            var content = new ByteArrayContent(bytes);
            content.Headers.ContentType = new MediaTypeHeaderValue("application/octet-stream");
            form.Add(content, "files", name);
        }

        return await client.PostAsync(Url($"/me/documents/{type}"), form);
    }

    public static Uri Url(string path) => new(path, UriKind.Relative);

    public static async Task<JsonElement> ReadAsync(HttpResponseMessage response)
    {
        var text = await response.Content.ReadAsStringAsync();
        Assert.True(response.IsSuccessStatusCode, $"{(int)response.StatusCode}: {text}");
        using var document = JsonDocument.Parse(text);
        return document.RootElement.Clone();
    }
}
