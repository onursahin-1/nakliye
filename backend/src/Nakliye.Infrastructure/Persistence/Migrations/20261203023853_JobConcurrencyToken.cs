using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Nakliye.Infrastructure.Persistence.Migrations
{
    /// <summary>
    /// jobs tablosuna iyimser kilit: aynı işi aynı anda değiştiren iki istekten (teslim onayı ile itiraz, iki yöneticinin
    /// kararı, 48 saat otomatik onayı ile işverenin onayı) yalnızca ilki kaydedilir (NFR-04). xmin PostgreSQL'in sistem
    /// kolonu olduğu için SQL gerekmez; EF'in önerdiği AddColumn("xmin") PostgreSQL'de hata verirdi.
    /// </summary>
    public partial class JobConcurrencyToken : Migration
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
