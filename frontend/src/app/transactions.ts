import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { defer, EMPTY, expand, reduce } from 'rxjs';
import type { Transaction } from './transaction';
import type { CreateTransactionRequest } from './create-transaction-request';
import type { UpdateTransactionRequest } from './update-transaction-request';
import { UndoableDelete } from './undoable-delete';
import { environment } from '../environments/environment';

@Service()
export class Transactions {
    private readonly http = inject(HttpClient);
    private readonly snackBar = inject(MatSnackBar);
    private readonly undoableDelete = new UndoableDelete(
        this.snackBar, 'Transaction', id => this.deleteTransaction(id)
    );
    readonly hiddenTransactionIds = this.undoableDelete.hiddenIds;
    readonly deletionPending = this.undoableDelete.pending;

    scheduleDelete(id: number): void {
        this.undoableDelete.schedule(id);
    }

    getTransactions(params: {
        month?: string;
        categoryId?: number;
        search?: string;
        page?: number;
        pageSize?: number;
    } = {}) {
        const query: string[] = [];
        if (params.month) query.push(`month=${encodeURIComponent(params.month)}`);
        if (params.categoryId) query.push(`categoryId=${params.categoryId}`);
        if (params.search) query.push(`search=${encodeURIComponent(params.search)}`);
        query.push(`page=${params.page ?? 1}`);
        query.push(`pageSize=${params.pageSize ?? 100}`);

        return this.http.get<Transaction[]>(
            `${environment.apiUrl}transactions?${query.join('&')}`
        );
    }

    getAllTransactions(month?: string, filters: { categoryId?: number; search?: string } = {}) {
        return defer(() => {
            let page = 1;
            const pageSize = 100;
            return this.getTransactions({ month, ...filters, page, pageSize }).pipe(
                expand(transactions => {
                    if (transactions.length < pageSize) return EMPTY;
                    page += 1;
                    return this.getTransactions({ month, ...filters, page, pageSize });
                }),
                reduce((all, transactions) => [...all, ...transactions], [] as Transaction[])
            );
        });
    }
    
    createTransaction(request: CreateTransactionRequest) {
        return this.http.post<Transaction>(`${environment.apiUrl}transactions`, request);
    }

    updateTransaction(id: number, request: UpdateTransactionRequest) {
        return this.http.put(`${environment.apiUrl}transactions/${id}`, request);
    }

    deleteTransaction(id: number) {
        return this.http.delete(`${environment.apiUrl}transactions/${id}`);
    }
}
