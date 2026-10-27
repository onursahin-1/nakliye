using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Nakliye.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class ListingPlaces : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_listings_shipper_id",
                table: "listings");

            migrationBuilder.AddColumn<string>(
                name: "delivery_district",
                table: "listings",
                type: "character varying(60)",
                maxLength: 60,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "delivery_province",
                table: "listings",
                type: "character varying(40)",
                maxLength: 40,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "delivery_region",
                table: "listings",
                type: "character varying(30)",
                maxLength: 30,
                nullable: false,
                defaultValue: "Marmara");

            migrationBuilder.AddColumn<string>(
                name: "pickup_district",
                table: "listings",
                type: "character varying(60)",
                maxLength: 60,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "pickup_province",
                table: "listings",
                type: "character varying(40)",
                maxLength: 40,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "pickup_region",
                table: "listings",
                type: "character varying(30)",
                maxLength: 30,
                nullable: false,
                defaultValue: "Marmara");

            migrationBuilder.CreateIndex(
                name: "IX_listings_shipper_id_created_at",
                table: "listings",
                columns: new[] { "shipper_id", "created_at" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_listings_shipper_id_created_at",
                table: "listings");

            migrationBuilder.DropColumn(
                name: "delivery_district",
                table: "listings");

            migrationBuilder.DropColumn(
                name: "delivery_province",
                table: "listings");

            migrationBuilder.DropColumn(
                name: "delivery_region",
                table: "listings");

            migrationBuilder.DropColumn(
                name: "pickup_district",
                table: "listings");

            migrationBuilder.DropColumn(
                name: "pickup_province",
                table: "listings");

            migrationBuilder.DropColumn(
                name: "pickup_region",
                table: "listings");

            migrationBuilder.CreateIndex(
                name: "IX_listings_shipper_id",
                table: "listings",
                column: "shipper_id");
        }
    }
}
