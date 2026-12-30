"""Existing contact CRUD, migrated to async PyMongo alongside agent storage."""
from bson import ObjectId
from fastapi import HTTPException
from app.models.customer import CustomerModel
from database.connection import get_database

def object_id(value):
    if not ObjectId.is_valid(value):
        raise HTTPException(status_code=422, detail="Invalid customer ID")
    return ObjectId(value)

def record(doc):
    if doc is None:
        return None
    return CustomerModel(**(doc | {"_id": str(doc["_id"])}))

async def create_customer(customer):
    result = await get_database().customers.insert_one(customer.model_dump())
    return str(result.inserted_id)

async def get_customer_by_id(customer_id):
    return record(await get_database().customers.find_one({"_id": object_id(customer_id)}))

async def list_customers():
    return [record(doc) async for doc in get_database().customers.find({})]

async def update_customer(customer_id, update):
    result = await get_database().customers.update_one(
        {"_id": object_id(customer_id)}, {"$set": update.model_dump(exclude_unset=True)})
    return result.matched_count > 0

async def delete_customer(customer_id):
    result = await get_database().customers.delete_one({"_id": object_id(customer_id)})
    return result.deleted_count > 0
