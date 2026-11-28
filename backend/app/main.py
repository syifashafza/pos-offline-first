from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List
from app.schemas import TransactionCreate, SyncResponse
from app.database import get_db
from app.models import Product, Transaction, TransactionItem
# Add CORS Middleware if not already added

app = FastAPI()

from sqlalchemy import select

@app.get("/api/v1/products")
async def get_products(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Product))
    products = result.scalars().all()
    return products

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.post("/api/v1/sync", response_model=SyncResponse)
async def sync_transactions(
    payload: List[TransactionCreate], 
    db: AsyncSession = Depends(get_db)
):
    synced_uuids = []

    for tx_data in payload:
        # 1. Check Idempotency: Cek apakah transaction UUID sudah pernah tersimpan di PostgreSQL
        existing_tx = await db.execute(
            select(Transaction).where(Transaction.uuid == tx_data.uuid)
        )
        if existing_tx.scalar_one_or_none():
            # Jika sudah ada, lewati penyimpanan tetapi tandai UUID sebagai sukses ter-sync
            synced_uuids.append(tx_data.uuid)
            continue

        # 2. Buat Record Transaksi Baru
        new_tx = Transaction(
            uuid=tx_data.uuid,
            total_amount=tx_data.total_amount,
            payment_method=tx_data.payment_method,
            created_at=tx_data.created_at
        )
        db.add(new_tx)

        # 3. Proses Detail Item & Kurangi Stok di PostgreSQL
        for item in tx_data.items:
            tx_item = TransactionItem(
                transaction_uuid=tx_data.uuid,
                product_id=item.product_id,
                qty=item.qty,
                unit_price=item.unit_price,
                subtotal=item.subtotal
            )
            db.add(tx_item)

            # Deduct PostgreSQL Product Stock
            product_result = await db.execute(
                select(Product).where(Product.id == item.product_id)
            )
            product = product_result.scalar_one_or_none()
            if product:
                product.stock = max(0, product.stock - item.qty)

        synced_uuids.append(tx_data.uuid)

    # Commit seluruh transaksi secara atomic
    await db.commit()

    return SyncResponse(
        synced_uuids=synced_uuids,
        message=f"Successfully processed {len(synced_uuids)} transactions."
    )