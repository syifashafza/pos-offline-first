import { defineStore } from 'pinia';
import { ref } from 'vue';
import axios from 'axios';
import { db, type LocalProduct } from '../db';

export const useProductStore = defineStore('product', () => {
  const products = ref<LocalProduct[]>([]);
  const isLoading = ref(false);

  // Ambil data produk dari IndexedDB lokal
  const loadLocalProducts = async () => {
    products.value = await db.products.toArray();
  };

  // Sync data produk dari API Backend ke IndexedDB
  const fetchProductsFromAPI = async () => {
    isLoading.value = true;
    try {
      const response = await axios.get('http://127.0.0.1:8000/api/v1/products');
      const apiProducts: LocalProduct[] = response.data;

      // Simpan/update produk ke Dexie IndexedDB
      await db.products.bulkPut(apiProducts);
      await loadLocalProducts();
      console.log('Product catalog synced from server successfully.');
    } catch (error) {
      console.warn('Backend unavailable, using cached local products:', error);
      await loadLocalProducts();
    } finally {
      isLoading.value = false;
    }
  };

  return {
    products,
    isLoading,
    loadLocalProducts,
    fetchProductsFromAPI
  };
});