import { Component, computed, inject, OnDestroy, signal } from '@angular/core';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { MatTabsModule } from '@angular/material/tabs';
import { forkJoin, map, Subscription } from 'rxjs';
import type { Category } from '../category';
import type { Transaction } from '../transaction';
import { Categories } from '../categories';
import { Transactions as TransactionsService } from '../transactions';
import { Access } from '../access';

@Component({
  imports: [
    FormsModule,
    ReactiveFormsModule,
    MatButtonModule,
    MatButtonToggleModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    MatSnackBarModule,
    MatTableModule,
    MatTabsModule
  ],
  selector: 'app-transactions',
  styleUrl: './transactions.scss',
  templateUrl: './transactions.html',
})
export class Transactions implements OnDestroy {
  private readonly transactionsService = inject(TransactionsService);
  private readonly categoriesService = inject(Categories);
  private readonly snackBar = inject(MatSnackBar);
  protected readonly deletionPending = this.transactionsService.deletionPending;

  private readonly loadedTransactions = signal<Transaction[]>([]);
  private readonly monthlyTransactions = signal<Transaction[]>([]);
  private loadSubscription?: Subscription;
  protected readonly transactions = computed(() => {
    const hiddenIds = this.transactionsService.hiddenTransactionIds();
    return this.loadedTransactions().filter(transaction => !hiddenIds.has(transaction.id));
  });
  protected readonly pageSize = 30;
  private readonly requestedPages = signal<Record<0 | 1, number>>({ 0: 1, 1: 1 });
  protected readonly transactionGroups = computed(() => {
    const transactions = this.transactions();
    const requestedPages = this.requestedPages();
    return ([{ type: 1, label: 'Expenses' }, { type: 0, label: 'Income' }] as const).map(group => {
      const matching = transactions.filter(transaction => transaction.type === group.type);
      const pageCount = Math.max(1, Math.ceil(matching.length / this.pageSize));
      const currentPage = Math.min(requestedPages[group.type], pageCount);
      const start = (currentPage - 1) * this.pageSize;
      return {
        ...group,
        total: matching.length,
        pageCount,
        currentPage,
        pageTransactions: matching.slice(start, start + this.pageSize)
      };
    });
  });
  protected readonly categories = signal<Category[]>([]);
  protected readonly loading = signal(true);
  protected readonly hasLoaded = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly drawerOpen = signal(false);
  protected readonly editingTransaction = signal<Transaction | null>(null);
  protected month = this.currentMonth();
  protected selectedTab = 0;
  protected search = '';
  protected categoryFilter: number | 'all' | 'none' = 'all';

  protected readonly form = new FormGroup({
    type: new FormControl<0 | 1>(1, { nonNullable: true }),
    amount: new FormControl<number | null>(null, [
      Validators.required,
      Validators.min(0.01),
      Validators.max(999999999999999.99)
    ]),
    description: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    date: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    categoryId: new FormControl<number | null>(null)
  });

  private readonly access = inject(Access);
  private accessSubscription?: Subscription;

  ngOnInit(): void {
    this.accessSubscription = this.access.passphraseChanges.subscribe(() => {
      this.hasLoaded.set(false);
      this.drawerOpen.set(false);
      this.load();
    });
  }

  ngOnDestroy(): void {
    this.accessSubscription?.unsubscribe();
    this.loadSubscription?.unsubscribe();
  }

  protected load(): void {
    this.loadSubscription?.unsubscribe();
    this.loading.set(true);
    this.error.set(null);

    const month = this.month;
    const categoryFilter = this.categoryFilter;
    const filters = {
      search: this.search || undefined,
      categoryId: typeof categoryFilter === 'number' ? categoryFilter : undefined
    };
    const monthly$ = this.transactionsService.getAllTransactions(month);
    const transactions$ = filters.search || filters.categoryId
      ? forkJoin({
          monthly: monthly$,
          filtered: this.transactionsService.getAllTransactions(month, filters)
        })
      : monthly$.pipe(map(monthly => ({ monthly, filtered: monthly })));

    this.loadSubscription = forkJoin({
      categories: this.categoriesService.getCategories(),
      transactions: transactions$
    }).subscribe({
      next: ({ categories, transactions }) => {
        this.categories.set(categories);
        this.monthlyTransactions.set(transactions.monthly);
        let visible = transactions.filtered;
        if (categoryFilter === 'none') {
          visible = visible.filter(transaction => transaction.categoryId === null);
        }
        this.loadedTransactions.set(visible);
        this.hasLoaded.set(true);
        this.loading.set(false);
      },
      error: error => {
        console.error('Failed to load transactions or categories:', error);
        this.error.set('Unable to load transactions or categories.');
        this.hasLoaded.set(false);
        this.loading.set(false);
      }
    });
  }

  protected shiftMonth(amount: number): void {
    const [year, month] = this.month.split('-').map(Number);
    const date = new Date(year, month - 1 + amount, 1);
    this.month = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    this.requestedPages.set({ 0: 1, 1: 1 });
    this.load();
  }

  protected changePage(type: 0 | 1, offset: number): void {
    const group = this.transactionGroups().find(candidate => candidate.type === type);
    if (group) {
      this.requestedPages.update(pages => ({
        ...pages,
        [type]: Math.max(1, Math.min(group.currentPage + offset, group.pageCount))
      }));
    }
  }

  protected filtersChanged(): void {
    this.requestedPages.set({ 0: 1, 1: 1 });
    this.load();
  }

  protected openAdd(): void {
    this.editingTransaction.set(null);
    this.form.reset({
      type: 1,
      amount: null,
      description: '',
      date: this.todayInMonth(),
      categoryId: null
    });
    this.drawerOpen.set(true);
  }

  protected openEdit(transaction: Transaction): void {
    this.editingTransaction.set(transaction);
    this.form.reset({
      type: transaction.type,
      amount: transaction.amount,
      description: transaction.description,
      date: transaction.date,
      categoryId: transaction.categoryId
    });
    this.drawerOpen.set(true);
  }

  protected closeDrawer(): void {
    this.drawerOpen.set(false);
  }

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const value = this.form.getRawValue();
    if (value.amount === null) return;

    const request = {
      date: value.date,
      description: value.description,
      amount: value.amount,
      type: value.type,
      categoryId: value.categoryId
    };
    const editing = this.editingTransaction();
    const result = editing
      ? this.transactionsService.updateTransaction(editing.id, request)
      : this.transactionsService.createTransaction(request);

    result.subscribe({
      next: () => {
        this.closeDrawer();
        this.load();
        this.snackBar.open(editing ? 'Transaction saved' : 'Transaction added', undefined, { duration: 4000 });
      },
      error: () => this.error.set(editing ? 'Unable to save transaction.' : 'Unable to add transaction.')
    });
  }

  protected deleteTransaction(transaction: Transaction): void {
    this.closeDrawer();
    this.transactionsService.scheduleDelete(transaction.id);
  }

  protected updateCategory(transaction: Transaction, categoryId: number | null): void {
    this.transactionsService.updateTransaction(transaction.id, { categoryId }).subscribe({
      next: () => this.load(),
      error: () => this.error.set('Unable to update category.')
    });
  }

  protected clearFilters(): void {
    this.search = '';
    this.categoryFilter = 'all';
    this.filtersChanged();
  }

  protected monthLabel(): string {
    const [year, month] = this.month.split('-').map(Number);
    return new Date(year, month - 1, 1).toLocaleString('en-US', {
      month: 'long',
      year: 'numeric'
    });
  }

  protected formatDate(date: string): string {
    return new Date(`${date}T00:00`).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric'
    });
  }

  protected money(amount: number): string {
    return amount.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  protected categoryName(categoryId: number | null): string {
    return this.categories().find(category => category.id === categoryId)?.name ?? 'None';
  }

  protected categoryColor(categoryId: number | null): string {
    if (categoryId === null) return '#616161';
    return this.categories().find(category => category.id === categoryId)?.color ?? 'transparent';
  }

  protected readonly totals = computed(() => {
    let income = 0n;
    let expenses = 0n;
    const hiddenIds = this.transactionsService.hiddenTransactionIds();
    for (const transaction of this.monthlyTransactions()) {
      if (hiddenIds.has(transaction.id)) continue;
      // Above this limit JavaScript numbers cannot reliably distinguish cents.
      if (!Number.isFinite(transaction.amount) || transaction.amount >= 2 ** 46) return null;
      const [dollars, cents] = transaction.amount.toFixed(2).split('.');
      const amount = BigInt(dollars) * 100n + BigInt(cents);
      if (transaction.type === 0) income += amount;
      else expenses += amount;
    }
    return { income, expenses, net: income - expenses };
  });

  protected formatCents(amount: bigint): string {
    const absolute = amount < 0n ? -amount : amount;
    return `${amount < 0n ? '-' : ''}${(absolute / 100n).toLocaleString('en-US')}.${(absolute % 100n).toString().padStart(2, '0')}`;
  }

  private currentMonth(): string {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }

  private todayInMonth(): string {
    const now = new Date();
    if (this.month === this.currentMonth()) {
      return `${this.month}-${String(now.getDate()).padStart(2, '0')}`;
    }
    return `${this.month}-01`;
  }
}
