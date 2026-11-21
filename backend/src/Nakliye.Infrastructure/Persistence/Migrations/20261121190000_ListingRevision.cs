using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Nakliye.Infrastructure.Persistence.Migrations
{
    /// <summary>
    /// UC-09: ilanın son düzenlenme anı ve iptal gerekçesi. İki kolon da boş olabilir; mevcut kayıtlar etkilenmez.
    /// </summary>
    public partial class ListingRevision : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "cancel_reason",
                table: "listings",
                type: "character varying(300)",
                maxLength: 300,
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "revised_at",
                table: "listings",
                type: "timestamp with time zone",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "cancel_reason",
                table: "listings");

            migrationBuilder.DropColumn(
                name: "revised_at",
                table: "listings");
        }
    }
}
