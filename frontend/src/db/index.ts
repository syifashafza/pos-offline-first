import Dexie, { type Table } from 'dexie';

export interface LocalProduct {
  id: number;
  sku: string;
  name: string;
  price: number;
  stock: number;
  updated_at?: string;
}

export interface LocalTransactionItem {
  product_id: number;
  product_name: string;
  qty: number;
  unit_price: number;
  subtotal: number;
}

export interface LocalTransaction {
  uuid: string; // Primary Key dari Client
  total_amount: number;
  payment_method: 'CASH' | 'QRIS';
  items: LocalTransactionItem[];
  created_at: string;
  sync_status: 'pending' | 'synced' | 'failed';
}

export class POSDatabase extends Dexie {
  products!: Table<LocalProduct, number>;
  transactions!: Table<LocalTransaction, string>;

  constructor() {
    super('POSLocalDB');
    this.version(1).stores({
      products: 'id, sku, name',
      transactions: 'uuid, sync_status, created_at'
    });
  }
}

export const db = new POSDatabase();