import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Categories } from './categories';

describe('Category deletion undo', () => {
  let service: Categories;
  let http: HttpTestingController;
  let action: Subject<void>;
  let dismissed: Subject<{ dismissedByAction: boolean }>;
  let open: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers();
    action = new Subject<void>();
    dismissed = new Subject<{ dismissedByAction: boolean }>();
    open = vi.fn(() => ({
      onAction: () => action.asObservable(),
      afterDismissed: () => dismissed.asObservable(),
      dismiss: () => dismissed.next({ dismissedByAction: false })
    }));
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MatSnackBar, useValue: { open } }
      ]
    });
    service = TestBed.inject(Categories);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
  });

  it('cancels the deletion without recreating the category', () => {
    service.scheduleDelete(42);
    expect(service.hiddenCategoryIds().has(42)).toBe(true);

    action.next();
    vi.advanceTimersByTime(6000);

    expect(service.hiddenCategoryIds().has(42)).toBe(false);
    http.expectNone(request => request.url.includes('/api/categories'));
  });

  it('sends the delete only after six seconds', () => {
    service.scheduleDelete(42);
    vi.advanceTimersByTime(5999);
    http.expectNone('https://localhost:7263/api/categories/42');

    vi.advanceTimersByTime(1);
    const request = http.expectOne('https://localhost:7263/api/categories/42');
    expect(request.request.method).toBe('DELETE');
    request.flush(null);
    expect(service.hiddenCategoryIds().has(42)).toBe(true);
  });

  it('makes the category visible and reports a conflict when the API rejects deletion', () => {
    service.scheduleDelete(42);
    vi.advanceTimersByTime(6000);
    const request = http.expectOne('https://localhost:7263/api/categories/42');
    request.flush('In use', { status: 409, statusText: 'Conflict' });

    expect(service.hiddenCategoryIds().has(42)).toBe(false);
    expect(open).toHaveBeenCalledWith(
      expect.stringContaining('Unable to confirm category deletion'),
      'Dismiss'
    );
  });
});
