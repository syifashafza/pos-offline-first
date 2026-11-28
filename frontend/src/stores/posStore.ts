import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { v4 as uuidv4 } from 'uuid';
import { db, type LocalProduct, type LocalTransactionItem, type LocalTransaction } from '../db';
import { useProductStore } from './productStore';
import axios from 'axios';

export interface CartItem {
  product: LocalProduct;
  qty: number;
}

export const usePosStore = defineStore('pos', () => {
  const cart = ref<CartItem[]>([]);
  const pendingSyncCount = ref(0);
  const isProcessing = ref(false);
  const isSyncing = ref(false); // Variabel status sync

  const productStore = useProductStore();

  // Hitung total belanjaan
  const totalAmount = computed(() => {
    return cart.value.reduce((sum, item) => sum + item.product.price * item.qty, 0);
  });

  // Tambah produk ke keranjang
  const addToCart = (product: LocalProduct) => {
    const existing = cart.value.find((i) => i.product.id === product.id);
    if (existing) {
      if (existing.qty < product.stock) {
        existing.qty++;
      }
    } else {
      if (product.stock > 0) {
        cart.value.push({ product, qty: 1 });
      }
    }
  };

  // Kurangi/Hapus dari keranjang
  const removeFromCart = (productId: number) => {
    const index = cart.value.findIndex((i) => i.product.id === productId);
    if (index !== -1) {
      if (cart.value[index].qty > 1) {
        cart.value[index].qty--;
      } else {
        cart.value.splice(index, 1);
      }
    }
  };

  // Hitung transaksi yang tertunda (pending) di IndexedDB
  const updatePendingCount = async () => {
    pendingSyncCount.value = await db.transactions
      .where('sync_status')
      .equals('pending')
      .count();
  };

  // Proses Checkout Offline (Simpan ke Dexie.js + Optimistic Stock Update)
  const checkout = async (paymentMethod: 'CASH' | 'QRIS' = 'CASH') => {
    if (cart.value.length === 0) return;
    isProcessing.value = true;

    try {
      const transactionUuid = uuidv4();
      const transactionItems: LocalTransactionItem[] = cart.value.map((item) => ({
        product_id: item.product.id,
        product_name: item.product.name,
        qty: item.qty,
        unit_price: item.product.price,
        subtotal: item.product.price * item.qty,
      }));

      const newTransaction: LocalTransaction = {
        uuid: transactionUuid,
        total_amount: totalAmount.value,
        payment_method: paymentMethod,
        items: transactionItems,
        created_at: new Date().toISOString(),
        sync_status: 'pending',
      };

      // Jalankan transaksi Atomic di Dexie.js (Simpan Transaksi & Kurangi Stok Lokal)
      await db.transaction('rw', [db.transactions, db.products], async () => {
        // 1. Simpan Transaksi
        await db.transactions.add(newTransaction);

        // 2. Kurangi Stok Produk di IndexedDB
        for (const item of cart.value) {
          const product = await db.products.get(item.product.id);
          if (product) {
            await db.products.update(item.product.id, {
              stock: product.stock - item.qty,
            });
          }
        }
      });

      // Reset Keranjang & Update UI
      cart.value = [];
      await productStore.loadLocalProducts();
      await updatePendingCount();
      console.log('Transaction saved locally:', transactionUuid);
    } catch (error) {
      console.error('Checkout failed:', error);
    } finally {
      isProcessing.value = false;
    }
  };

  // [PINDAHKAN KE DALAM STORE] Fungsi Sync Transaksi Offline ke API Backend
  const syncPendingTransactions = async () => {
    if (isSyncing.value) return;

    // 1. Ambil semua transaksi yang berstatus 'pending' dari Dexie.js
    const pendingTxs = await db.transactions
      .where('sync_status')
      .equals('pending')
      .toArray();

    if (pendingTxs.length === 0) return;

    isSyncing.value = true;
    try {
      // 2. Kirim batch payload ke endpoint sync FastAPI
      const response = await axios.post('http://127.0.0.1:8000/api/v1/sync', pendingTxs);
      const syncedUuids: string[] = response.data.synced_uuids;

      // 3. Update status transaksi di Dexie.js dari 'pending' menjadi 'synced'
      await db.transaction('rw', db.transactions, async () => {
        for (const uuid of syncedUuids) {
          await db.transactions.update(uuid, { sync_status: 'synced' });
        }
      });

      await updatePendingCount();
      console.log(`Successfully synced ${syncedUuids.length} transactions.`);
    } catch (error) {
      console.warn('Sync failed (Server offline or network issue):', error);
    } finally {
      isSyncing.value = false;
    }
  };

  // [DITAMBAHKAN] Panggil updatePendingCount saat store pertama diinisialisasi
  updatePendingCount();

  // Kembalikan semua variabel dan fungsi agar bisa dipakai di komponen Vue
  return {
    cart,
    totalAmount,
    pendingSyncCount,
    isProcessing,
    isSyncing,
    addToCart,
    removeFromCart,
    checkout,
    updatePendingCount,
    syncPendingTransactions,
  };
});