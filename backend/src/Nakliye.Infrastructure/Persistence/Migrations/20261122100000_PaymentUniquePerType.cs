using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Nakliye.Infrastructure.Persistence.Migrations
{
    /// <summary>
    /// NFR-04: bir işe her türden (emanet, aktarım, iade) en fazla bir ödeme kaydı. Eşzamanlı iki teslim onayında ikinci
    /// aktarım veritabanında reddedilir. Mevcut veride aynı işe iki aktarım varsa migration durur (bu durum hatanın kendisidir).
    /// </summary>
    public partial class PaymentUniquePerType : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_payments_job_id",
                table: "payments");

            migrationBuilder.CreateIndex(
                name: "IX_payments_job_id_type",
                table: "payments",
                columns: new[] { "job_id", "type" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_payments_job_id_type",
                table: "payments");

            migrationBuilder.CreateIndex(
                name: "IX_payments_job_id",
                table: "payments",
                column: "job_id");
        }
    }
}
