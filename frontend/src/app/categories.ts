import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import type { Category } from './category';
import { UndoableDelete } from './undoable-delete';

@Service()
export class Categories {
    private readonly http = inject(HttpClient);
    private readonly undoableDelete = new UndoableDelete(
        inject(MatSnackBar), 'Category', id => this.deleteCategory(id)
    );
    readonly hiddenCategoryIds = this.undoableDelete.hiddenIds;
    readonly deletionPending = this.undoableDelete.pending;

    scheduleDelete(id: number): void {
        this.undoableDelete.schedule(id);
    }

    getCategories() {
        return this.http.get<Category[]>('https://localhost:7263/api/categories');
    }

    createCategory(request: { name: string; color: string }) {
        return this.http.post<Category>('https://localhost:7263/api/categories', request);
    }

    updateCategory(id: number, request: { name?: string; color?: string }) {
        return this.http.put(`https://localhost:7263/api/categories/${id}`, request);
    }

    deleteCategory(id: number) {
        return this.http.delete(`https://localhost:7263/api/categories/${id}`);
    }
}
