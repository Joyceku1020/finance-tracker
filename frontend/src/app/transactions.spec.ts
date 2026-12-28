import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Transactions } from './transactions';

describe('Transactions', () => {
  let service: Transactions;
  let http: HttpTestingController;
  let action: Subject<void>;
  let dismissed: Subject<{ dismissedByAction: boolean }>;

  beforeEach(() => {
    vi.useFakeTimers();
    action = new Subject<void>();
    dismissed = new Subject<{ dismissedByAction: boolean }>();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: MatSnackBar,
          useValue: {
            open: () => ({
              onAction: () => action.asObservable(),
              afterDismissed: () => dismissed.asObservable(),
              dismiss: () => dismissed.next({ dismissedByAction: false })
            })
          }
        }
      ]
    });
    service = TestBed.inject(Transactions);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
  });

  it('cancels a pending delete without changing the original transaction', () => {
    service.scheduleDelete(42);
    expect(service.hiddenTransactionIds().has(42)).toBe(true);

    action.next();
    vi.advanceTimersByTime(6000);

    expect(service.hiddenTransactionIds().has(42)).toBe(false);
    http.expectNone('https://localhost:7263/api/transactions/42');
  });

  it('deletes only after the undo window', () => {
    service.scheduleDelete(42);
    vi.advanceTimersByTime(5999);
    http.expectNone('https://localhost:7263/api/transactions/42');

    vi.advanceTimersByTime(1);
    const request = http.expectOne('https://localhost:7263/api/transactions/42');
    expect(request.request.method).toBe('DELETE');
    request.flush(null);
    expect(service.hiddenTransactionIds().has(42)).toBe(true);
  });

  it('restores visibility if deletion fails', () => {
    service.scheduleDelete(42);
    vi.advanceTimersByTime(6000);
    const request = http.expectOne('https://localhost:7263/api/transactions/42');
    request.flush('Failed', { status: 500, statusText: 'Server Error' });
    expect(service.hiddenTransactionIds().has(42)).toBe(false);
  });

  it('cancels deletion if the undo toast is replaced', () => {
    service.scheduleDelete(42);
    dismissed.next({ dismissedByAction: false });
    vi.advanceTimersByTime(6000);

    expect(service.hiddenTransactionIds().has(42)).toBe(false);
    http.expectNone('https://localhost:7263/api/transactions/42');
  });
});
