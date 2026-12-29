import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import type { Category } from './category';
import { UndoableDelete } from './undoable-delete';
import { environment } from '../environments/environment';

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
        return this.http.get<Category[]>(`${environment.apiUrl}categories`);
    }

    createCategory(request: { name: string; color: string }) {
        return this.http.post<Category>(`${environment.apiUrl}categories`, request);
    }

    updateCategory(id: number, request: { name?: string; color?: string }) {
        return this.http.put(`${environment.apiUrl}categories/${id}`, request);
    }

    deleteCategory(id: number) {
        return this.http.delete(`${environment.apiUrl}categories/${id}`);
    }
}
