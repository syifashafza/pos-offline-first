from pydantic import BaseModel
from decimal import Decimal
from datetime import datetime
from typing import List, Optional

class TransactionItemCreate(BaseModel):
    product_id: int
    qty: int
    unit_price: Decimal
    subtotal: Decimal

class TransactionCreate(BaseModel):
    uuid: str
    total_amount: Decimal
    payment_method: Optional[str] = "CASH"
    created_at: datetime
    items: List[TransactionItemCreate]

class SyncResponse(BaseModel):
    synced_uuids: List[str]
    message: str