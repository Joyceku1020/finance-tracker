using FinanceTracker.Api.Data;
using Microsoft.EntityFrameworkCore;
using System.Security.Cryptography;
using System.Text;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.HttpOverrides;

var builder = WebApplication.CreateBuilder(args);

var passphrase = builder.Configuration["Access:Passphrase"];

if (string.IsNullOrWhiteSpace(passphrase))
{
    throw new InvalidOperationException("The access passphrase is missing.");
}

var connectionString = builder.Configuration.GetConnectionString("FinanceTracker");

if (string.IsNullOrWhiteSpace(connectionString))
{
    throw new InvalidOperationException(
        "The FinanceTracker connection string is missing.");
}

builder.Services.AddDbContext<FinanceTrackerDbContext>(options => options.UseSqlServer(connectionString));


// Scans app for classes that derive from ControllerBase, whose name ends in Controller,
// or that have [ApiController] attribute.
builder.Services.AddControllers();

// Learn more about configuring OpenAPI at https://aka.ms/aspnet/openapi
builder.Services.AddOpenApi();


var allowedOrigins = builder.Configuration
    .GetSection("Cors:AllowedOrigins")
    .Get<string[]>();

if (allowedOrigins is null || allowedOrigins.Length == 0 || allowedOrigins.Any(origin => string.IsNullOrWhiteSpace(origin) || origin == "*"))
{
    throw new InvalidOperationException(
        "CORS must specify non-empty, explicit allowed origins.");
}

builder.Services.AddCors(options =>
{
    options.AddPolicy("AngularDevelopment", policy =>
        policy.WithOrigins(allowedOrigins)
              .AllowAnyHeader()
              .AllowAnyMethod());
});

builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;

    options.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(context =>
        RateLimitPartition.GetFixedWindowLimiter(context.Connection.RemoteIpAddress?.ToString() ?? "unknown", 
            _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = 60,
                    Window = TimeSpan.FromMinutes(1),
                    QueueLimit = 0
                }
        ));
});

builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
});

var app = builder.Build();

app.UseForwardedHeaders();

// Configure the HTTP request pipeline.
if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

if (!app.Environment.IsDevelopment())
{
    app.UseHsts();
}

app.UseHttpsRedirection();

app.UseCors("AngularDevelopment");

app.UseRateLimiter();

app.Use(async (context, next) =>
{
    var supplied = context.Request.Headers["X-App-Passphrase"];

    if (supplied.Count != 1 || !CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(supplied[0] ?? ""), Encoding.UTF8.GetBytes(passphrase)))
    {
        context.Response.StatusCode = StatusCodes.Status401Unauthorized;
        return;
    }
    await next();
});

app.UseAuthorization();

// Reads the [Route] and [HttpGet] / [HttpPost] attributes on discovered controllers
// and adds them to routing
app.MapControllers();

// Controllers are created per request from here on
app.Run();
