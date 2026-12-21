import { signal } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Observable } from 'rxjs';

export class UndoableDelete {
  private readonly hidden = signal<ReadonlySet<number>>(new Set());
  readonly hiddenIds = this.hidden.asReadonly();
  private readonly waiting = signal(false);
  readonly pending = this.waiting.asReadonly();

  constructor(
    private readonly snackBar: MatSnackBar,
    private readonly label: string,
    private readonly remove: (id: number) => Observable<unknown>
  ) {}

  schedule(id: number): void {
    if (this.waiting()) return;

    this.waiting.set(true);
    this.hidden.update(ids => new Set([...ids, id]));
    const snack = this.snackBar.open(`${this.label} will be deleted`, 'Undo');
    let active = true;
    const restoreVisibility = () => {
      this.hidden.update(ids => {
        const next = new Set(ids);
        next.delete(id);
        return next;
      });
    };
    const cancel = () => {
      if (!active) return;
      active = false;
      clearTimeout(timer);
      this.waiting.set(false);
      restoreVisibility();
    };

    const timer = setTimeout(() => {
      if (!active) return;
      active = false;
      this.waiting.set(false);
      snack.dismiss();
      this.remove(id).subscribe({
        error: error => {
          console.error(`Failed to delete ${this.label.toLowerCase()}:`, error);
          restoreVisibility();
          this.snackBar.open(
            `Unable to confirm ${this.label.toLowerCase()} deletion. Refresh to check; it may still be in use.`,
            'Dismiss'
          );
        }
      });
    }, 6000);

    snack.onAction().subscribe(cancel);
    snack.afterDismissed().subscribe(result => {
      if (active && !result.dismissedByAction) {
        cancel();
        this.snackBar.open('Deletion cancelled.', 'Dismiss', { duration: 4000 });
      }
    });
  }
}
