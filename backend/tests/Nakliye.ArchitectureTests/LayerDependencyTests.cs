using System.Reflection;
using NetArchTest.Rules;
using Nakliye.Application.Abstractions;
using Nakliye.Domain.Common;
using Nakliye.Infrastructure;

namespace Nakliye.ArchitectureTests;

/// <summary>
/// Clean Architecture bağımlılık kuralı: bağımlılıklar yalnızca içe doğru akar.
/// Bu testlerden biri kırılırsa CI kırmızıya döner; takım kuralı gereği PR birleştirilmez.
/// </summary>
public sealed class LayerDependencyTests
{
    private const string DomainNs = "Nakliye.Domain";
    private const string ApplicationNs = "Nakliye.Application";
    private const string InfrastructureNs = "Nakliye.Infrastructure";
    private const string ApiNs = "Nakliye.Api";

    private static readonly Assembly DomainAssembly = typeof(Entity).Assembly;
    private static readonly Assembly ApplicationAssembly = typeof(IClock).Assembly;
    private static readonly Assembly InfrastructureAssembly = typeof(DependencyInjection).Assembly;

    [Fact]
    public void Domain_DependsOnNoOtherLayerOrFramework()
    {
        var result = Types.InAssembly(DomainAssembly)
            .ShouldNot()
            .HaveDependencyOnAny(ApplicationNs, InfrastructureNs, ApiNs, "Microsoft.EntityFrameworkCore", "Microsoft.AspNetCore")
            .GetResult();

        AssertSuccessful(result);
    }

    [Fact]
    public void Application_DoesNotDependOnInfrastructureOrApi()
    {
        var result = Types.InAssembly(ApplicationAssembly)
            .ShouldNot()
            .HaveDependencyOnAny(InfrastructureNs, ApiNs, "Microsoft.EntityFrameworkCore", "Npgsql")
            .GetResult();

        AssertSuccessful(result);
    }

    [Fact]
    public void Infrastructure_DoesNotDependOnApi()
    {
        var result = Types.InAssembly(InfrastructureAssembly)
            .ShouldNot()
            .HaveDependencyOn(ApiNs)
            .GetResult();

        AssertSuccessful(result);
    }

    [Fact]
    public void DomainExceptionsAndEntities_AreInDomainNamespace()
    {
        // Derleyicinin ürettiği yardımcı tipler (<PrivateImplementationDetails>, koleksiyon ifadesi dizileri)
        // ad alanı taşımaz; bunlar bizim yazdığımız tipler olmadığı için kural dışında tutulur.
        var result = Types.InAssembly(DomainAssembly)
            .That()
            .DoNotHaveNameStartingWith("<")
            .And()
            .DoNotHaveNameStartingWith("__StaticArrayInitTypeSize")
            .Should()
            .ResideInNamespaceStartingWith(DomainNs)
            .GetResult();

        AssertSuccessful(result);
    }

    private static void AssertSuccessful(TestResult result)
    {
        var offenders = string.Join(", ", result.FailingTypeNames ?? []);
        Assert.True(result.IsSuccessful, $"Katman kuralını bozan tipler: {offenders}");
    }
}
