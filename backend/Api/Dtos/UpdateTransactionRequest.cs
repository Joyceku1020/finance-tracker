using FinanceTracker.Api.Models;
using System.Text.Json;

namespace FinanceTracker.Api.Dtos;

public class UpdateTransactionRequest
{
    public DateOnly? Date { get; set; }
    public string? Description { get; set; }
    public decimal? Amount { get; set; }
    public TransactionType? Type { get; set; }
    public JsonElement CategoryId { get; set; }
}