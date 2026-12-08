using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Nakliye.Infrastructure.Persistence.Migrations
{
    /// <summary>
    /// documents tablosuna iyimser kilit: aktif hesabın belge güncellemesine iki yönetici aynı anda karar verirse
    /// ikincisi kaydedilmez (UC-01 4a). xmin PostgreSQL'in sistem kolonu olduğu için SQL gerekmez.
    /// </summary>
    public partial class DocumentConcurrencyToken : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
        }
    }
}
