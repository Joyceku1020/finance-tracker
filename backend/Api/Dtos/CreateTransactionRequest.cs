using FinanceTracker.Api.Models;

namespace FinanceTracker.Api.Dtos;

public class CreateTransactionRequest
{
    public DateOnly? Date { get; set; }
    public string? Description { get; set; }
    public decimal? Amount { get; set; }
    public TransactionType? Type { get; set; }
    public int? CategoryId { get; set; }
}