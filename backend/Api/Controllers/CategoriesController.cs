using Microsoft.AspNetCore.Mvc;
using FinanceTracker.Api.Data;
using Microsoft.EntityFrameworkCore;
using FinanceTracker.Api.Models;
using FinanceTracker.Api.Dtos;
using Microsoft.Data.SqlClient;

namespace FinanceTracker.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class CategoriesController : ControllerBase
{
    private readonly FinanceTrackerDbContext _dbContext;
    private readonly string _localUserId;
    private readonly ILogger<CategoriesController> _logger;

    public CategoriesController(FinanceTrackerDbContext dbContext, IConfiguration configuration, ILogger<CategoriesController> logger)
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
    public async Task<IActionResult> GetCategories()
    {
        var categories = await _dbContext.Categories
            .Where(category => category.UserId == _localUserId)
            .Select(category => new
            {
                category.Id,
                category.Name,
                category.Color
            })
            .ToListAsync();

        return Ok(categories);
    }

    [HttpPost]
    public async Task<IActionResult> CreateCategory(CreateCategoryRequest request)
    {
        var name = request.Name?.Trim();
        var color = request.Color?.Trim();

        if (string.IsNullOrWhiteSpace(name)
            || string.IsNullOrWhiteSpace(color))
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Invalid category",
                Detail = "Name and color are required."
            });
        }

        if (!IsValidName(name))
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Invalid name",
                Detail = "Category names must be at most 100 characters."
            });
        }

        var category = new Category
        {
            UserId = _localUserId,
            Name = name,
            Color = color
        };

        _dbContext.Categories.Add(category);

        try {
            await _dbContext.SaveChangesAsync();
        }
        catch (DbUpdateException exception) when (exception.InnerException is SqlException sqlException && sqlException.Number is 2601 or 2627)
        {
            return Conflict(new ProblemDetails {
                Title = "Category already exists",
                Detail = "A category with this name already exists."
            });
        }

        _logger.LogInformation("Created category {category.Id}", category.Id);

        return StatusCode(StatusCodes.Status201Created, new
        {
            category.Id,
            category.Name,
            category.Color
        });
    }

    [HttpPut("{id}")]
    public async Task<IActionResult> UpdateCategory(int id, UpdateCategoryRequest request)
    {
        var name = request.Name?.Trim();
        var color = request.Color?.Trim();

        var category = await _dbContext.Categories.SingleOrDefaultAsync(
            category => category.Id == id && category.UserId == _localUserId
        );

        if (category == null)
        {
            return NotFound();
        }

        if (name is not null && !IsValidName(name))
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Invalid name",
                Detail = "A category name must be nonempty and at most 100 characters."
            });
        }

        if (color is not null && (string.IsNullOrWhiteSpace(color)))
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Invalid color",
                Detail = "A category color must be nonempty."
            });
        }

        category.Name = name ?? category.Name;
        category.Color = color ?? category.Color;

        try {
            await _dbContext.SaveChangesAsync();
        }
        catch (DbUpdateException exception)
        when (exception.InnerException is SqlException sqlException && sqlException.Number is 2601 or 2627)
        {
            return Conflict(new ProblemDetails
            {
                Title = "Category already exists",
                Detail = "A category with this name already exists."
            });
        }

        _logger.LogInformation("Updated category {category.Id}", category.Id);

        return NoContent();
    }

    [HttpDelete("{id}")]
    public async Task<IActionResult> DeleteCategory(int id)
    {
        var category = await _dbContext.Categories
            .SingleOrDefaultAsync(category=> category.Id == id && category.UserId == _localUserId);

        if (category == null)
        {
            return NotFound();
        }

        _dbContext.Categories.Remove(category);

        try
        {
            await _dbContext.SaveChangesAsync();
        }
        catch (DbUpdateException exception)
        when (exception.InnerException is SqlException sqlException && sqlException.Number == 547)
        {
            var hasTransactions = await _dbContext.Transactions.AnyAsync(transaction => transaction.UserId == _localUserId && transaction.CategoryId == id);

            if (!hasTransactions)
            {
                throw;
            }

            return Conflict(new ProblemDetails
            {
                Title = "Category is in use",
                Detail = "Reassign or delete its transactions before deleting this category."
            });
        }

        _logger.LogInformation("Deleted category {category.Id}", category.Id);

        return NoContent();
    }


    // Helper Functions

    private static bool IsValidName(string name)
    {
        return !string.IsNullOrWhiteSpace(name) && name.Length <= 100;
    }
}