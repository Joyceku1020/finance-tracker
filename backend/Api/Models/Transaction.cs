namespace FinanceTracker.Api.Models;

public class Transaction
{
    public int Id { get; set; }
    public required string UserId { get; set; }
    public required DateOnly Date { get; set; }
    public required string Description { get; set; }
    public required decimal Amount { get; set; }
    public required TransactionType Type { get; set; }
    public required TransactionSource Source { get; set; }
    public int? CategoryId { get; set; }
    public int? ImportBatchId { get; set; }
    public int? SourceRowNumber { get; set; }
    public string? DedupHash { get; set; }
}