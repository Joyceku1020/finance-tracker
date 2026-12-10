using FinanceTracker.Api.Data;
using FinanceTracker.Api.Dtos;
using FinanceTracker.Api.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Text.Json;
using System.Globalization;

namespace FinanceTracker.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class TransactionsController : ControllerBase
{
    private readonly FinanceTrackerDbContext _dbContext;
    private readonly ILogger<TransactionsController> _logger;
    private readonly string _localUserId;

    public TransactionsController(FinanceTrackerDbContext dbContext, IConfiguration configuration, ILogger<TransactionsController> logger)
    {
        _dbContext = dbContext;
        _logger = logger;

        var localUserId = configuration["LocalUser:Id"];

        if (string.IsNullOrWhiteSpace(localUserId) || localUserId.Length > 128)
        {
            throw new InvalidOperationException("LocalUser:Id configuration must be present and no longer than 128 characters.");
        }

        _localUserId = localUserId;
    }

    [HttpGet]
    public async Task<IActionResult> GetTransactions(int page = 1, int pageSize = 30, string? month = null, int? categoryId = null, string? search = null)
    {
        if (page < 1 || pageSize < 1 || pageSize > 100)
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Invalid paging",
                Detail = "Page must be at least 1 and page size must be between 1 and 100."
            });
        }

        long offset = ((long)page - 1) * pageSize;

        if (offset > int.MaxValue)
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Invalid paging",
                Detail = "The requested page is too large."
            });
        }

        var query = _dbContext.Transactions
            .Where(transaction => transaction.UserId == _localUserId);

        if (month is not null)
        {
            if (!DateOnly.TryParseExact(
                month + "-01", "yyyy-MM-dd",
                CultureInfo.InvariantCulture,
                DateTimeStyles.None,
                out var firstDay
            ))
            {
                return BadRequest(new ProblemDetails
                {
                    Title = "Invalid month",
                    Detail = "Month must be in the yyyy-MM format."
                });
            }

            var lastDay = new DateOnly(
                firstDay.Year,
                firstDay.Month,
                DateTime.DaysInMonth(firstDay.Year, firstDay.Month)
            );

            query = query.Where(transaction => transaction.Date >= firstDay && transaction.Date <= lastDay);
        }

        if (categoryId.HasValue)
        {
            if (categoryId.Value <= 0) {
                return BadRequest(new ProblemDetails
                {
                    Title = "Invalid Category",
                    Detail = "Category ID must be positive."
                });
            }

            query = query.Where(transaction => transaction.CategoryId == categoryId.Value);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            query = query.Where(transaction => transaction.Description.Contains(term));
        }

        var transactions = await query
            .OrderByDescending(transaction => transaction.Date)
            .ThenByDescending(transaction => transaction.Id)
            .Skip((int)offset)
            .Take(pageSize)
            .Select(transaction => new
            {
                transaction.Id,
                transaction.Date,
                transaction.Description,
                transaction.Amount,
                transaction.Type,
                transaction.CategoryId,
                transaction.Source
            })
            .ToListAsync();

        return Ok(transactions);
    }

    [HttpPost]
    public async Task<IActionResult> CreateTransaction(CreateTransactionRequest request)
    {
        var description = request.Description?.Trim();

        if (request.Date is null || string.IsNullOrWhiteSpace(description) || request.Amount is null || request.Type is null)
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Invalid transaction",
                Detail = "Date, description, amount, and type are required."
            });
        }

        if (!IsValidAmount(request.Amount.Value)) {
            return BadRequest(new ProblemDetails
            {
                Title = "Invalid amount",
                Detail = "Amount must be positive and fit within 17 decimal digits (2 decimal places)."
            });
        }

        if (!Enum.IsDefined(typeof(TransactionType), request.Type.Value))
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Invalid type",
                Detail = "Type must be Income or Expense."
            });
        }

        // Check: Does the specified category exist?
        if (request.CategoryId.HasValue)
        {
            var categoryExists = await _dbContext.Categories.AnyAsync(category =>
                category.Id == request.CategoryId.Value && category.UserId == _localUserId);

            if (!categoryExists)
            {
                return BadRequest(new ProblemDetails
                {
                    Title = "Invalid category",
                    Detail = "The selected category does not exist."
                });
            }
        }

        var transaction = new Transaction
        {
            UserId = _localUserId,
            Date = request.Date.Value,
            Description = description,
            Amount = request.Amount.Value,
            Type = request.Type.Value,
            CategoryId = request.CategoryId,
            Source = TransactionSource.Manual
        };

        _dbContext.Transactions.Add(transaction);
        await _dbContext.SaveChangesAsync();

        _logger.LogInformation("Created transaction {transaction.Id}", transaction.Id);

        return StatusCode(StatusCodes.Status201Created, new
        {
            transaction.Id,
            transaction.Date,
            transaction.Description,
            transaction.Amount,
            transaction.Type,
            transaction.CategoryId,
            transaction.Source
        });
    }

    [HttpPut("{id}")]
    public async Task<IActionResult> UpdateTransaction(int id, UpdateTransactionRequest request)
    {
        var transaction = await _dbContext.Transactions.SingleOrDefaultAsync(transaction => transaction.Id == id && transaction.UserId == _localUserId);

        if (transaction is null) {
            return NotFound();
        }

        var description = request.Description?.Trim();

        if (description is not null && string.IsNullOrWhiteSpace(description))
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Invalid description",
                Detail = "The description cannot be empty."
            });
        }

        if (request.Amount.HasValue && !IsValidAmount(request.Amount.Value))
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Invalid amount",
                Detail = "Amount must be positive and fit within 17 digits and 2 decimal places."
            });
        }

        if (request.Type.HasValue && !Enum.IsDefined(typeof(TransactionType), request.Type.Value))
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Invalid type",
                Detail = "Type must be Income or Expense."
            });
        }

        var categoryId = transaction.CategoryId;

        if (request.CategoryId.ValueKind != JsonValueKind.Undefined)
        {
            if (!TryReadCategoryId(request.CategoryId, out categoryId))
            {
                return BadRequest(new ProblemDetails
                {
                    Title = "Invalid category",
                    Detail = "Category ID must be a whole number or null."
                });
            }

            if (categoryId.HasValue)
            {
                var categoryExists = await _dbContext.Categories.AnyAsync(category => category.Id == categoryId.Value && category.UserId == _localUserId);

                if (!categoryExists)
                {
                    return BadRequest(new ProblemDetails
                    {
                        Title = "Invalid category",
                        Detail = "The selected category does not exist."
                    });
                }
            }
        }

        transaction.Date = request.Date ?? transaction.Date;
        transaction.Description = description ?? transaction.Description;
        transaction.Amount = request.Amount ?? transaction.Amount;
        transaction.Type = request.Type ?? transaction.Type;
        transaction.CategoryId = categoryId;

        await _dbContext.SaveChangesAsync();

        return NoContent();

    }

    [HttpDelete("{id}")]
    public async Task<IActionResult> DeleteTransaction(int id)
    {
        var transaction = await _dbContext.Transactions.SingleOrDefaultAsync(transaction => transaction.Id == id && transaction.UserId == _localUserId);

        if (transaction == null)
        {
            return NotFound();
        }

        _dbContext.Transactions.Remove(transaction);
        await _dbContext.SaveChangesAsync();

        _logger.LogInformation("Deleted transaction {TransactionId}", transaction.Id);

        return NoContent();
    }


    // Helper Functions

    private static bool IsValidAmount(decimal amount)
    {
        return amount > 0
            && amount <= 999999999999999.99m
            && decimal.Round(amount, 2) == amount;
    }

    private static bool TryReadCategoryId(JsonElement value, out int? categoryId)
    {
        categoryId = null;

        if (value.ValueKind == JsonValueKind.Null)
        {
            return true;
        }

        if (value.ValueKind == JsonValueKind.Number && value.TryGetInt32(out int id))
        {
            categoryId = id;
            return true;
        }

        return false;
    }
}