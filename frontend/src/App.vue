<script setup lang="ts">
import { onMounted, watch } from 'vue';
import { useProductStore } from './stores/productStore';
import { usePosStore } from './stores/posStore';
import { useNetwork } from './composables/useNetwork';

const productStore = useProductStore();
const posStore = usePosStore();
const { isOnline } = useNetwork();

// Otomatis Trigger Sync saat koneksi internet kembali ONLINE
watch(isOnline, async (online) => {
  if (online) {
    console.log('Koneksi kembali ONLINE. Menjalankan Auto-Sync...');
    await posStore.syncPendingTransactions();
    await productStore.fetchProductsFromAPI();
  }
});

onMounted(async () => {
  // Fetch katalog produk saat pertama kali dibuka
  await productStore.fetchProductsFromAPI();
  await posStore.updatePendingCount();

  // Jika saat aplikasi dibuka statusnya ONLINE, sync sisa transaksi pending jika ada
  if (isOnline.value) {
    await posStore.syncPendingTransactions();
  }
});
</script>

<template>
  <div class="min-h-screen bg-gray-100 p-4 font-sans">
    <div class="max-w-7xl mx-auto">
      
      <!-- Top Navigation Header -->
      <header class="flex flex-wrap justify-between items-center bg-white p-4 rounded-xl shadow-sm mb-4 gap-4">
        <div>
          <h1 class="text-xl font-bold text-gray-800">POS Offline-First (Junior MVP)</h1>
          <p class="text-xs text-gray-500">Terminal Kasir - Penjualan Real-time</p>
        </div>

        <div class="flex items-center gap-3">
          <!-- Indikator Jaringan Online/Offline -->
          <span 
            :class="isOnline ? 'bg-green-100 text-green-700 border-green-300' : 'bg-red-100 text-red-700 border-red-300'"
            class="px-3 py-1 text-xs font-semibold rounded-full border flex items-center gap-1.5"
          >
            <span :class="isOnline ? 'bg-green-500' : 'bg-red-500'" class="w-2 h-2 rounded-full animate-pulse"></span>
            {{ isOnline ? 'ONLINE' : 'OFFLINE MODE' }}
          </span>

          <!-- Badge Pending Sync -->
          <span class="bg-amber-100 text-amber-800 border border-amber-300 px-3 py-1 text-xs font-semibold rounded-full">
            Unsynced: {{ posStore.pendingSyncCount }}
          </span>

          <!-- Tombol Manual Sync Transaksi -->
          <button 
            @click="posStore.syncPendingTransactions()"
            :disabled="posStore.isSyncing || posStore.pendingSyncCount === 0 || !isOnline"
            class="bg-amber-600 hover:bg-amber-700 text-white px-3 py-1.5 rounded-lg text-xs font-medium transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {{ posStore.isSyncing ? 'Syncing Data...' : 'Sync Transaksi' }}
          </button>

          <!-- Tombol Sync Catalog -->
          <button 
            @click="productStore.fetchProductsFromAPI()"
            :disabled="productStore.isLoading || !isOnline"
            class="bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 rounded-lg text-xs font-medium transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {{ productStore.isLoading ? 'Fetching...' : 'Fetch Produk' }}
          </button>
        </div>
      </header>

      <!-- Main Layout: Katalog (Kiri) & Kasir/Cart (Kanan) -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
        
        <!-- Left Column: Katalog Produk -->
        <div class="lg:col-span-2">
          <h2 class="text-md font-bold text-gray-700 mb-3">Katalog Produk</h2>
          <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div 
              v-for="item in productStore.products" 
              :key="item.id"
              @click="posStore.addToCart(item)"
              :class="item.stock > 0 ? 'hover:border-blue-500 cursor-pointer' : 'opacity-50 cursor-not-allowed'"
              class="bg-white p-4 rounded-xl border border-gray-200 shadow-sm transition flex flex-col justify-between"
            >
              <div>
                <span class="text-[10px] font-mono font-semibold text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded">
                  {{ item.sku }}
                </span>
                <h3 class="text-sm font-bold text-gray-800 mt-1 leading-snug">{{ item.name }}</h3>
              </div>
              <div class="mt-3 flex justify-between items-end">
                <p class="text-sm font-extrabold text-gray-900">Rp {{ item.price.toLocaleString('id-ID') }}</p>
                <span class="text-xs text-gray-500">Stok: {{ item.stock }}</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Right Column: Cart & Checkout -->
        <div class="bg-white p-4 rounded-xl shadow-sm border border-gray-200 flex flex-col justify-between h-[520px]">
          <div>
            <h2 class="text-md font-bold text-gray-700 mb-3 border-b pb-2">Keranjang Belanja</h2>

            <!-- Daftar Belanjaan -->
            <div v-if="posStore.cart.length > 0" class="space-y-3 overflow-y-auto max-h-[320px] pr-1">
              <div 
                v-for="item in posStore.cart" 
                :key="item.product.id"
                class="flex justify-between items-center text-sm border-b pb-2"
              >
                <div>
                  <p class="font-semibold text-gray-800">{{ item.product.name }}</p>
                  <p class="text-xs text-gray-500">
                    Rp {{ item.product.price.toLocaleString('id-ID') }} x {{ item.qty }}
                  </p>
                </div>
                <div class="flex items-center gap-2">
                  <span class="font-bold text-gray-800">
                    Rp {{ (item.product.price * item.qty).toLocaleString('id-ID') }}
                  </span>
                  <button 
                    @click="posStore.removeFromCart(item.product.id)"
                    class="bg-red-50 text-red-600 w-6 h-6 rounded flex items-center justify-center font-bold text-xs hover:bg-red-100"
                  >
                    -
                  </button>
                </div>
              </div>
            </div>

            <!-- Keranjang Kosong -->
            <div v-else class="text-center py-16 text-gray-400 text-sm">
              Keranjang masih kosong.<br>Klik produk untuk menambahkan.
            </div>
          </div>

          <!-- Summary & Action Button -->
          <div class="border-t pt-3">
            <div class="flex justify-between items-center mb-3">
              <span class="text-sm font-semibold text-gray-600">Total Bayar</span>
              <span class="text-lg font-black text-blue-600">
                Rp {{ posStore.totalAmount.toLocaleString('id-ID') }}
              </span>
            </div>

            <button 
              @click="posStore.checkout('CASH')"
              :disabled="posStore.cart.length === 0 || posStore.isProcessing"
              class="w-full bg-green-600 hover:bg-green-700 text-white font-bold py-2.5 rounded-lg text-sm transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {{ posStore.isProcessing ? 'Memproses...' : 'Bayar (Checkout Offline)' }}
            </button>
          </div>
        </div>

      </div>
    </div>
  </div>
</template>