import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import type { Transaction } from '../transaction';
import { Categories } from './categories';
import { Access } from '../access';

describe('Categories transaction counts', () => {
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('shows only the error until loading succeeds and hides content when the passphrase changes', () => {
    TestBed.configureTestingModule({
      imports: [Categories],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    const fixture = TestBed.createComponent(Categories);
    const http = TestBed.inject(HttpTestingController);
    const access = TestBed.inject(Access);
    const expectErrorOnly = () => {
      expect(fixture.nativeElement.textContent.trim()).toBe('Unable to load transactions or categories.');
      expect(fixture.nativeElement.querySelector('button, input, table, h1')).toBeNull();
    };
    fixture.detectChanges();
    expectErrorOnly();
    http.expectOne('https://localhost:7263/api/categories')
      .flush(null, { status: 401, statusText: 'Unauthorized' });
    http.match(request => request.url.includes('/api/transactions?'));
    fixture.detectChanges();
    expectErrorOnly();

    access.setPassphrase('test-value');
    fixture.detectChanges();
    expectErrorOnly();
    http.expectOne('https://localhost:7263/api/categories')
      .flush([{ id: 7, name: 'Visible category', color: '#ffffff' }]);
    http.expectOne(request => request.url.includes('/api/transactions?')).flush([]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('table')).not.toBeNull();

    access.setPassphrase('wrong-value');
    fixture.detectChanges();
    expectErrorOnly();
    http.expectOne('https://localhost:7263/api/categories')
      .flush(null, { status: 401, statusText: 'Unauthorized' });
    http.match(request => request.url.includes('/api/transactions?'));
    fixture.detectChanges();
    expectErrorOnly();
    fixture.destroy();
  });

  it('counts references beyond the first page and prevents deleting an in-use category', () => {
    TestBed.configureTestingModule({
      imports: [Categories],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    const fixture = TestBed.createComponent(Categories);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    const transaction = (id: number, categoryId: number | null): Transaction => ({
      id, date: '2026-01-01', description: 'Test', amount: 1, type: 1, categoryId, source: 0
    });
    http.expectOne('https://localhost:7263/api/categories')
      .flush([{ id: 7, name: 'Test category', color: '#ffffff' }]);
    http.expectOne('https://localhost:7263/api/transactions?page=1&pageSize=100')
      .flush(Array.from({ length: 100 }, (_, index) => transaction(index + 1, null)));
    http.expectOne('https://localhost:7263/api/transactions?page=2&pageSize=100')
      .flush([transaction(101, 7)]);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('td.mat-column-transactions').textContent.trim()).toBe('1');
    const buttons = Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[];
    buttons.find(button => button.textContent?.trim() === 'Delete')?.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('1 transaction uses it');
    http.expectNone(request => request.method === 'DELETE');
    fixture.destroy();
  });

  it('shows an error rather than an incomplete count when a later page fails', () => {
    TestBed.configureTestingModule({
      imports: [Categories],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    const fixture = TestBed.createComponent(Categories);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    http.expectOne('https://localhost:7263/api/categories')
      .flush([{ id: 7, name: 'Test category', color: '#ffffff' }]);
    http.expectOne('https://localhost:7263/api/transactions?page=1&pageSize=100')
      .flush(Array.from({ length: 100 }, (_, id) => ({
        id, date: '2026-01-01', description: 'Test', amount: 1, type: 1, categoryId: null, source: 0
      })));
    http.expectOne('https://localhost:7263/api/transactions?page=2&pageSize=100')
      .flush('Failed', { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent.trim()).toBe('Unable to load transactions or categories.');
    expect(fixture.nativeElement.querySelector('table')).toBeNull();
    fixture.destroy();
  });
});
