import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { By } from '@angular/platform-browser';
import { MatSelect } from '@angular/material/select';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { Transactions } from './transactions';
import type { Transaction } from '../transaction';
import { Access } from '../access';

describe('Transactions monthly totals', () => {
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('shows only the error until loading succeeds and hides content when the passphrase changes', () => {
    TestBed.configureTestingModule({
      imports: [Transactions],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    const fixture = TestBed.createComponent(Transactions);
    const http = TestBed.inject(HttpTestingController);
    const access = TestBed.inject(Access);
    const expectErrorOnly = () => {
      expect(fixture.nativeElement.textContent.trim()).toBe('Unable to load transactions or categories.');
      expect(fixture.nativeElement.querySelector('button, input, table, h1, .summary')).toBeNull();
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
    http.expectOne('https://localhost:7263/api/categories').flush([]);
    http.expectOne(request => request.url.includes('/api/transactions?')).flush([]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.summary')).not.toBeNull();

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

  it('displays and selects None for transactions without a category', async () => {
    TestBed.configureTestingModule({
      imports: [Transactions],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    const fixture = TestBed.createComponent(Transactions);
    const http = TestBed.inject(HttpTestingController);
    const category = { id: 7, name: 'Food', color: '#d50000' };
    const transactions: Transaction[] = [
      { id: 1, date: '2026-01-01', description: 'Without category', amount: 1, type: 1, categoryId: null, source: 0 },
      { id: 2, date: '2026-01-01', description: 'With category', amount: 1, type: 1, categoryId: 7, source: 0 }
    ];
    const flushData = () => {
      http.expectOne('https://localhost:7263/api/categories').flush([category]);
      http.expectOne(request => request.url.includes('/api/transactions?')).flush(transactions);
    };
    fixture.detectChanges();
    flushData();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const rows = fixture.nativeElement.querySelectorAll('tr.mat-mdc-row') as NodeListOf<HTMLElement>;
    expect(rows[0].querySelector('mat-select')?.textContent).toContain('None');
    expect((rows[0].querySelector('.dot') as HTMLElement).style.backgroundColor).toBe('rgb(97, 97, 97)');
    expect(rows[1].querySelector('mat-select')?.textContent).toContain('Food');
    expect((rows[1].querySelector('.dot') as HTMLElement).style.backgroundColor).toBe('rgb(213, 0, 0)');

    const select = fixture.debugElement.queryAll(By.css('tr.mat-mdc-row'))[1].query(By.directive(MatSelect)).componentInstance as MatSelect;
    select.open();
    fixture.detectChanges();
    await fixture.whenStable();
    const none = Array.from(document.querySelectorAll('mat-option')).find(option => option.textContent?.trim() === 'None');
    expect(none).toBeDefined();
    (none as HTMLElement).click();
    fixture.detectChanges();
    const update = http.expectOne('https://localhost:7263/api/transactions/2');
    expect(update.request.body).toEqual({ categoryId: null });
    transactions[1] = { ...transactions[1], categoryId: null };
    update.flush({});
    flushData();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const updatedRow = fixture.nativeElement.querySelectorAll('tr.mat-mdc-row')[1] as HTMLElement;
    expect(updatedRow.querySelector('mat-select')?.textContent).toContain('None');
    expect((updatedRow.querySelector('.dot') as HTMLElement).style.backgroundColor).toBe('rgb(97, 97, 97)');
    fixture.destroy();
  });

  it('includes later pages and keeps totals independent of table filters', () => {
    TestBed.configureTestingModule({
      imports: [Transactions],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    const fixture = TestBed.createComponent(Transactions);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    const now = new Date();
    const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const transaction = (id: number, amount: number, type: 0 | 1): Transaction => ({
      id, date: `${month}-01`, description: `Transaction ${id}`, amount, type,
      categoryId: null, source: 0
    });
    const firstPage = Array.from({ length: 100 }, (_, index) => transaction(index + 1, 0.1, 0));
    const lastTransaction = transaction(101, 2.5, 1);
    const requestPage = (page: number, search = false) => http.expectOne(request =>
      request.url.includes('/api/transactions?') &&
      request.url.includes(`page=${page}&`) &&
      request.url.includes('search=') === search
    );

    http.expectOne('https://localhost:7263/api/categories').flush([]);
    requestPage(1).flush(firstPage);
    requestPage(2).flush([lastTransaction]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.summary').textContent).toContain('10.00');
    expect(fixture.nativeElement.querySelector('.summary').textContent).toContain('2.50');
    expect(fixture.nativeElement.querySelector('.summary').textContent).toContain('+7.50');

    const search = fixture.nativeElement.querySelector('input[placeholder="Search descriptions"]') as HTMLInputElement;
    search.value = 'Transaction 101';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    http.expectOne('https://localhost:7263/api/categories').flush([]);
    requestPage(1).flush(firstPage);
    requestPage(2).flush([lastTransaction]);
    requestPage(1, true).flush([lastTransaction]);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.summary').textContent).toContain('10.00');
    expect(fixture.nativeElement.querySelector('.summary').textContent).toContain('2.50');
    expect(fixture.nativeElement.querySelectorAll('tr.mat-mdc-row').length).toBe(1);
    expect(fixture.nativeElement.querySelectorAll('.pager button').length).toBe(0);
    fixture.destroy();
  });

  it('pages expenses and income independently and resets both when search or month changes', async () => {
    TestBed.configureTestingModule({
      imports: [Transactions],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    const fixture = TestBed.createComponent(Transactions);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    const now = new Date();
    const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const records: Transaction[] = Array.from({ length: 70 }, (_, index) => ({
      id: index + 1,
      date: `${month}-01`,
      description: `Transaction ${index + 1}`,
      amount: 1,
      type: index < 35 ? 1 : 0,
      categoryId: null,
      source: 0
    }));
    const requestPage = (search = false) => http.expectOne(request =>
      request.url.includes('/api/transactions?') &&
      request.url.includes('page=1&') &&
      request.url.includes('search=') === search
    );
    http.expectOne('https://localhost:7263/api/categories').flush([]);
    requestPage().flush(records);
    fixture.detectChanges();

    const pager = (name: string) => fixture.nativeElement.querySelector(`nav[aria-label="${name} pages"]`) as HTMLElement;
    const buttons = (name: string) => Array.from(pager(name).querySelectorAll('button'));
    const buttonLabels = (name: string) => buttons(name).map(button => button.textContent?.trim());
    const rows = (name: string) => fixture.nativeElement.querySelectorAll(`table[aria-label="${name}"] tr.mat-mdc-row`);
    const selectTab = async (name: string) => {
      const tabs = Array.from(fixture.nativeElement.querySelectorAll('[role="tab"]')) as HTMLElement[];
      const tab = tabs.find(candidate => candidate.textContent?.trim() === name);
      if (!tab) throw new Error(`Missing ${name} tab`);
      tab.click();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    expect(rows('Expenses').length).toBe(30);
    expect(fixture.nativeElement.querySelector('table[aria-label="Expenses"]').textContent).toContain('Transaction 1');
    expect(fixture.nativeElement.querySelector('table[aria-label="Expenses"]').textContent).not.toContain('Type');
    expect(buttonLabels('Expenses')).toEqual(['Next']);

    buttons('Expenses')[0].click();
    fixture.detectChanges();
    expect(rows('Expenses').length).toBe(5);
    expect(pager('Expenses').textContent).toContain('Showing 31–35 of 35');
    expect(buttonLabels('Expenses')).toEqual(['Previous']);
    expect(fixture.nativeElement.querySelector('.summary').textContent).toContain('35.00');

    await selectTab('Income');
    expect(rows('Income').length).toBe(30);
    expect(fixture.nativeElement.querySelector('table[aria-label="Income"]').textContent).toContain('Transaction 36');
    expect(pager('Income').textContent).toContain('Showing 1–30 of 35');
    expect(buttonLabels('Income')).toEqual(['Next']);
    buttons('Income')[0].click();
    fixture.detectChanges();
    expect(rows('Income').length).toBe(5);
    expect(pager('Income').textContent).toContain('Showing 31–35 of 35');
    expect(buttonLabels('Income')).toEqual(['Previous']);

    const search = fixture.nativeElement.querySelector('input[placeholder="Search descriptions"]') as HTMLInputElement;
    search.value = 'Transaction';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    http.expectOne('https://localhost:7263/api/categories').flush([]);
    requestPage().flush(records);
    requestPage(true).flush(records);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(pager('Income').textContent).toContain('Showing 1–30 of 35');
    expect(fixture.nativeElement.querySelector('[role="tab"][aria-selected="true"]').textContent).toContain('Income');
    await selectTab('Expenses');
    expect(pager('Expenses').textContent).toContain('Showing 1–30 of 35');
    expect(buttonLabels('Expenses')).toEqual(['Next']);

    buttons('Expenses')[0].click();
    fixture.detectChanges();
    expect(pager('Expenses').textContent).toContain('Showing 31–35 of 35');
    await selectTab('Income');
    buttons('Income')[0].click();
    fixture.detectChanges();
    expect(pager('Income').textContent).toContain('Showing 31–35 of 35');
    (fixture.nativeElement.querySelector('button[aria-label="Previous month"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    http.expectOne('https://localhost:7263/api/categories').flush([]);
    requestPage().flush(records);
    requestPage(true).flush(records);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(pager('Income').textContent).toContain('Showing 1–30 of 35');
    await selectTab('Expenses');
    expect(pager('Expenses').textContent).toContain('Showing 1–30 of 35');
    fixture.destroy();
  });
});
