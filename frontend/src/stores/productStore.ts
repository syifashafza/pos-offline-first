import { defineStore } from 'pinia';
import { ref } from 'vue';
import axios from 'axios';
import { db, type LocalProduct } from '../db';

const FALLBACK_PRODUCTS: LocalProduct[] = [
  {
    id: 1,
    sku: 'SKU-001',
    name: 'Kopi Susu Gula Aren',
    price: 18000,
    stock: 50,
    updated_at: new Date().toISOString(),
  },
  {
    id: 2,
    sku: 'SKU-002',
    name: 'Americano Iced',
    price: 15000,
    stock: 40,
    updated_at: new Date().toISOString(),
  },
  {
    id: 3,
    sku: 'SKU-003',
    name: 'Matcha Latte',
    price: 22000,
    stock: 30,
    updated_at: new Date().toISOString(),
  },
  {
    id: 4,
    sku: 'SKU-004',
    name: 'Croissant Butter',
    price: 20000,
    stock: 25,
    updated_at: new Date().toISOString(),
  },
];

export const useProductStore = defineStore('product', () => {
  const products = ref<LocalProduct[]>([]);
  const isLoading = ref(false);

  // Ambil data produk dari IndexedDB lokal
  const loadLocalProducts = async () => {
    products.value = await db.products.toArray();
  };

  // Isi produk demo ke IndexedDB jika database lokal masih kosong
  const seedFallbackProductsIfEmpty = async () => {
    const count = await db.products.count();
    if (count === 0) {
      await db.products.bulkPut(FALLBACK_PRODUCTS);
    }
    await loadLocalProducts();
  };

  // Sync data produk dari API Backend ke IndexedDB
  const fetchProductsFromAPI = async () => {
    isLoading.value = true;
    try {
      const response = await axios.get('http://127.0.0.1:8000/api/v1/products', {
        timeout: 3000, // Batas waktu 3 detik agar tidak menunggu terlalu lama saat offline/Vercel
      });
      const apiProducts: LocalProduct[] = response.data;

      // Simpan/update produk ke Dexie IndexedDB
      await db.products.bulkPut(apiProducts);
      await loadLocalProducts();
      console.log('Product catalog synced from server successfully.');
    } catch (error) {
      console.warn('Backend unavailable, using cached/fallback local products:', error);
      await seedFallbackProductsIfEmpty();
    } finally {
      isLoading.value = false;
    }
  };

  return {
    products,
    isLoading,
    loadLocalProducts,
    fetchProductsFromAPI,
  };
});
