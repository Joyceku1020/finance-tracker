export interface UpdateTransactionRequest {
  date?: string;
  description?: string;
  amount?: number;
  type?: 0 | 1;
  categoryId?: number | null;
}
