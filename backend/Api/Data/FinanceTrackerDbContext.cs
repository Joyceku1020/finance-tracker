// This is how the FinanceTracker application communicates with the database (eg. read, change data)

using FinanceTracker.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace FinanceTracker.Api.Data;

public class FinanceTrackerDbContext : DbContext
{
    public FinanceTrackerDbContext(DbContextOptions<FinanceTrackerDbContext> options) : base(options)
    {
    }

    public DbSet<Category> Categories => Set<Category>();

    public DbSet<Transaction> Transactions => Set<Transaction>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Category>()
            .Property(category => category.UserId)
            .HasMaxLength(128);

        modelBuilder.Entity<Category>()
            .Property(category => category.Name)
            .HasMaxLength(100);

        modelBuilder.Entity<Category>()
            .Property<string>("NormalizedName")
            .HasMaxLength(100)
            .HasComputedColumnSql(
                "UPPER(LTRIM(RTRIM([Name])) COLLATE Latin1_General_100_CI_AS_SC)",
                stored: true)
            .IsRequired();

        modelBuilder.Entity<Category>()
            .HasIndex("UserId", "NormalizedName")
            .IsUnique();

        modelBuilder.Entity<Transaction>()
            .Property(transaction => transaction.UserId)
            .HasMaxLength(128);

        modelBuilder.Entity<Transaction>()
            .Property(transaction => transaction.Amount)
            .HasPrecision(17, 2);

        modelBuilder.Entity<Transaction>()
            .ToTable(table => table.HasCheckConstraint(
                "CK_Transaction_Amount_Positive",
                "[Amount] > 0"
            ));

        modelBuilder.Entity<Transaction>()
            .HasOne<Category>()
            .WithMany()
            .HasForeignKey(transaction => new { transaction.UserId, transaction.CategoryId })
            .HasPrincipalKey(category => new { category.UserId, category.Id })
            .OnDelete(DeleteBehavior.Restrict);
    }
}