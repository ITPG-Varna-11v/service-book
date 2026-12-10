from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from peewee import IntegrityError

from database import db
from models import Car, CarPart, Repair
from schemas import CarCreate, CarUpdate, RepairCreate


app = FastAPI(title="Car Service Book")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def car_to_dict(car):
    return {
        "id": str(car.id),
        "vin": car.vin,
        "title": car.title,
        "brand": car.brand,
        "model": car.model,
        "year": car.year,
        "kilometrage": car.kilometrage,
    }


def repair_to_dict(repair):
    return {
        "id": str(repair.id),
        "title": repair.title,
        "date": repair.date.isoformat(),
        "price": repair.price,
        "kilometrage": repair.kilometrage,
        "description": repair.description,
    }


@app.on_event("startup")
def startup():
    if db.is_closed():
        db.connect(reuse_if_open=True)

    db.create_tables([Car, Repair, CarPart], safe=True)

    # Миграция: добавя car_id към съществуваща таблица repair,
    # без да изтрива наличните автомобили или ремонти.
    columns = [
        row[1]
        for row in db.execute_sql('PRAGMA table_info("repair")').fetchall()
    ]
    if "car_id" not in columns:
        db.execute_sql(
            'ALTER TABLE "repair" ADD COLUMN '
            '"car_id" TEXT REFERENCES "car" ("id") ON DELETE CASCADE'
        )


@app.get("/")
def root():
    return {"message": "Car Service Book API is running"}


# ===== АВТОМОБИЛИ =====

@app.get("/cars")
def get_cars():
    return [car_to_dict(car) for car in Car.select()]


@app.get("/cars/{car_id}")
def get_car(car_id: str):
    car = Car.get_or_none(Car.id == car_id)
    if car is None:
        raise HTTPException(status_code=404, detail="Car not found")
    return car_to_dict(car)


@app.post("/cars/create")
def create_car(car: CarCreate):
    try:
        new_car = Car.create(**car.model_dump())
    except IntegrityError:
        raise HTTPException(
            status_code=409,
            detail="A car with this VIN already exists",
        )
    return car_to_dict(new_car)


@app.delete("/cars/delete/{car_id}")
def delete_car(car_id: str):
    car = Car.get_or_none(Car.id == car_id)
    if car is None:
        raise HTTPException(status_code=404, detail="Car not found")

    # Изтриваме свързаните части и ремонти изрично, за да работи
    # правилно и при SQLite бази, в които foreign_keys не са включени.
    repair_ids = [
        repair.id for repair in Repair.select().where(Repair.car == car)
    ]
    if repair_ids:
        CarPart.delete().where(CarPart.repair.in_(repair_ids)).execute()
        Repair.delete().where(Repair.id.in_(repair_ids)).execute()

    car.delete_instance()
    return {"message": "Car deleted"}


@app.put("/cars/edit/{car_id}")
def edit_car(car_id: str, car: CarUpdate):
    existing_car = Car.get_or_none(Car.id == car_id)
    if existing_car is None:
        raise HTTPException(status_code=404, detail="Car not found")

    try:
        for key, value in car.model_dump().items():
            setattr(existing_car, key, value)
        existing_car.save()
    except IntegrityError:
        raise HTTPException(
            status_code=409,
            detail="A car with this VIN already exists",
        )

    return car_to_dict(existing_car)

# ===== РЕМОНТИ =====

@app.post("/cars/{car_id}/repairs")
def create_repair(car_id: str, repair: RepairCreate):
    car = Car.get_or_none(Car.id == car_id)
    if car is None:
        raise HTTPException(status_code=404, detail="Car not found")

    new_repair = Repair.create(car=car, **repair.model_dump())
    return repair_to_dict(new_repair)


@app.get("/cars/{car_id}/repairs")
def get_car_repairs(car_id: str):
    car = Car.get_or_none(Car.id == car_id)
    if car is None:
        raise HTTPException(status_code=404, detail="Car not found")

    repairs = (
        Repair.select()
        .where(Repair.car == car)
        .order_by(Repair.date.desc())
    )
    return [repair_to_dict(repair) for repair in repairs]


@app.put("/cars/{car_id}/repairs/{repair_id}")
def update_repair(car_id: str, repair_id: str, repair: RepairCreate):
    car = Car.get_or_none(Car.id == car_id)
    if car is None:
        raise HTTPException(status_code=404, detail="Car not found")

    existing_repair = Repair.get_or_none(
        (Repair.id == repair_id) & (Repair.car == car)
    )
    if existing_repair is None:
        raise HTTPException(status_code=404, detail="Repair not found")

    for key, value in repair.model_dump().items():
        setattr(existing_repair, key, value)
    existing_repair.save()
    return repair_to_dict(existing_repair)


@app.delete("/cars/{car_id}/repairs/{repair_id}")
def delete_repair(car_id: str, repair_id: str):
    car = Car.get_or_none(Car.id == car_id)
    if car is None:
        raise HTTPException(status_code=404, detail="Car not found")

    repair = Repair.get_or_none(
        (Repair.id == repair_id) & (Repair.car == car)
    )
    if repair is None:
        raise HTTPException(status_code=404, detail="Repair not found")

    CarPart.delete().where(CarPart.repair == repair).execute()
    repair.delete_instance()
    return {"message": "Repair deleted successfully"}

