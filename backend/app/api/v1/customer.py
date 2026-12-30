from fastapi import APIRouter, HTTPException
from app.schemas.customer import CustomerCreate, CustomerUpdate
from app.services import customer_service
from app.models.customer import CustomerModel
from typing import List

router = APIRouter(prefix="/customers", tags=["customers"])

@router.post("/", response_model=str)
async def create_customer(customer: CustomerCreate):
    customer_id = await customer_service.create_customer(customer)
    return customer_id

@router.get("/", response_model=List[CustomerModel])
async def list_customers():
    return await customer_service.list_customers()

@router.get("/{customer_id}", response_model=CustomerModel)
async def get_customer(customer_id: str):
    customer = await customer_service.get_customer_by_id(customer_id)
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")
    return customer

@router.put("/{customer_id}", response_model=bool)
async def update_customer(customer_id: str, update: CustomerUpdate):
    updated = await customer_service.update_customer(customer_id, update)
    if not updated:
        raise HTTPException(status_code=404, detail="Customer not found or not updated")
    return updated

@router.delete("/{customer_id}", response_model=bool)
async def delete_customer(customer_id: str):
    deleted = await customer_service.delete_customer(customer_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Customer not found or not deleted")
    return deleted
