import { Component, computed, inject, OnDestroy, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { forkJoin, Subscription } from 'rxjs';
import type { Category } from '../category';
import { Categories as CategoriesService } from '../categories';
import type { Transaction } from '../transaction';
import { Transactions } from '../transactions';
import { Access } from '../access';

@Component({
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSnackBarModule,
    MatProgressSpinnerModule,
    MatTableModule
  ],
  selector: 'app-categories',
  styleUrl: './categories.scss',
  templateUrl: './categories.html',
})
export class Categories implements OnDestroy {
  private readonly categoriesService = inject(CategoriesService);
  private readonly transactionsService = inject(Transactions);
  private readonly snackBar = inject(MatSnackBar);
  private loadSubscription?: Subscription;

  private readonly loadedCategories = signal<Category[]>([]);
  protected readonly categories = computed(() => {
    const hiddenIds = this.categoriesService.hiddenCategoryIds();
    return this.loadedCategories().filter(category => !hiddenIds.has(category.id));
  });
  protected readonly deletionPending = this.categoriesService.deletionPending;
  protected readonly transactions = signal<Transaction[]>([]);
  protected readonly loading = signal(true);
  protected readonly hasLoaded = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly editingId = signal<number | 'new' | null>(null);
  protected readonly inlineMessage = signal<string | null>(null);

  protected readonly palette = [
    '#d50000', // Tomato
    '#f4511e', // Tangerine
    '#f6bf26', // Banana
    '#0b8043', // Basil
    '#039be5', // Peacock
    '#3f51b5', // Blueberry
    '#8e24aa' // Grape
  ];

  protected readonly form = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(100)]
    }),
    color: new FormControl(this.palette[0], { nonNullable: true })
  });

  private readonly access = inject(Access);
  private accessSubscription?: Subscription;

  ngOnInit(): void {
    this.accessSubscription = this.access.passphraseChanges.subscribe(() => {
      this.hasLoaded.set(false);
      this.editingId.set(null);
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

    this.loadSubscription = forkJoin({
      categories: this.categoriesService.getCategories(),
      transactions: this.transactionsService.getAllTransactions()
    }).subscribe({
      next: ({ categories, transactions }) => {
        this.loadedCategories.set(categories);
        this.transactions.set(transactions);
        this.hasLoaded.set(true);
        this.loading.set(false);
      },
      error: error => {
        console.error('Failed to load categories or transactions:', error);
        this.error.set('Unable to load categories or transaction counts.');
        this.hasLoaded.set(false);
        this.loading.set(false);
      }
    });
  }

  protected startAdd(): void {
    this.inlineMessage.set(null);
    this.editingId.set('new');
    this.form.reset({
      name: '',
      color: this.palette[this.categories().length % this.palette.length]
    });
  }

  protected startEdit(category: Category): void {
    this.inlineMessage.set(null);
    this.editingId.set(category.id);
    this.form.reset({ name: category.name, color: category.color });
  }

  protected cancelEdit(): void {
    this.editingId.set(null);
    this.inlineMessage.set(null);
  }

  protected saveCategory(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const value = this.form.getRawValue();
    const editingId = this.editingId();
    const result = editingId === 'new'
      ? this.categoriesService.createCategory(value)
      : editingId !== null
        ? this.categoriesService.updateCategory(editingId, value)
        : null;

    if (!result) return;

    result.subscribe({
      next: () => {
        this.editingId.set(null);
        this.load();
        this.snackBar.open(editingId === 'new' ? 'Category added' : 'Category saved', undefined, { duration: 4000 });
      },
      error: () => this.inlineMessage.set('Unable to save category.')
    });
  }

  protected deleteCategory(category: Category): void {
    const inUse = this.transactions().filter(transaction => transaction.categoryId === category.id).length;
    if (inUse > 0) {
      this.inlineMessage.set(`Cannot delete "${category.name}" because ${inUse} transaction${inUse === 1 ? ' uses' : 's use'} it.`);
      return;
    }

    this.categoriesService.scheduleDelete(category.id);
  }

  protected transactionCount(categoryId: number): number {
    return this.transactions().filter(transaction => transaction.categoryId === categoryId).length;
  }

  protected orderedCategories(): Category[] {
    return [...this.categories()].sort((left, right) => left.name.localeCompare(right.name));
  }
}
