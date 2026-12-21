export interface Transaction {
    id: number;
    date: string;
    description: string;
    amount: number;
    type: 0 | 1; // 0 for income, 1 for expense
    source: 0 | 1; // 0 for manual, 1 for import
    categoryId: number | null;
}