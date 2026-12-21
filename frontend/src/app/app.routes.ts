import { Routes } from '@angular/router';
import { Transactions } from './transactions/transactions';
import { Categories } from './categories/categories';

export const routes: Routes = [
  { path: '', redirectTo: 'transactions', pathMatch: 'full' },
  { path: 'transactions', component: Transactions },
  { path: 'categories', component: Categories }
];
