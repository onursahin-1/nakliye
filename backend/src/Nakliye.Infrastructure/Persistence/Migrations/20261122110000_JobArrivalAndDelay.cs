using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Nakliye.Infrastructure.Persistence.Migrations
{
    /// <summary>
    /// UC-12: şoförün yükleme noktasına varışı (adım 1) ve bildirdiği gecikme (3a: tahmini varış ve neden).
    /// Üç kolon da boş olabilir; mevcut işler etkilenmez.
    /// </summary>
    public partial class JobArrivalAndDelay : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "arrived_at_pickup_at",
                table: "jobs",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "delay_reason",
                table: "jobs",
                type: "character varying(300)",
                maxLength: 300,
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "estimated_arrival_at",
                table: "jobs",
                type: "timestamp with time zone",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "arrived_at_pickup_at",
                table: "jobs");

            migrationBuilder.DropColumn(
                name: "delay_reason",
                table: "jobs");

            migrationBuilder.DropColumn(
                name: "estimated_arrival_at",
                table: "jobs");
        }
    }
}
