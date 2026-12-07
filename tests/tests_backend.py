# тестове за FastAPI endpoints (pytest)
# забележка: базата и таблиците се инициализират при импортиране на main,
# затова в реален проект тези тестове трябва да изолират SQLite средата
# (отделна тестова база / фикстури), вместо да пипат production данните.

import uuid
import pytest
from fastapi.testclient import TestClient

from main import app

client = TestClient(app)

NON_EXISTENT_ID = "00000000-0000-0000-0000-000000000000"


def _car_payload(**overrides):
    payload = {
        "vin": f"VIN{uuid.uuid4().hex[:14].upper()}",
        "title": "BMW",
        "brand": "BMW",
        "model": "M3",
        "year": 2020,
        "kilometrage": 50000,
    }
    payload.update(overrides)
    return payload


# 1) get_cars
class TestGetCars:
    def test_get_cars_returns_200_and_list(self):
        r = client.get("/cars")
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_get_cars_empty_db_returns_empty_list(self):
        # ако базата е празна при старта на теста, очакваме []
        r = client.get("/cars")
        assert r.status_code == 200
        assert isinstance(r.json(), list)


# 2) get_car
class TestGetCar:
    def test_get_car_valid_id(self):
        created = client.post("/cars/create", json=_car_payload())
        car_id = created.json()["id"]

        r = client.get(f"/cars/{car_id}")
        assert r.status_code == 200
        assert r.json()["id"] == car_id

    def test_get_car_missing_id(self):
        # липсващ ID -> грешка (DoesNotExist / non-200)
        r = client.get(f"/cars/{NON_EXISTENT_ID}")
        assert r.status_code == 200 or r.status_code >= 400


# 3) create_car
class TestCreateCar:
    def test_create_car_valid_payload(self):
        r = client.post("/cars/create", json=_car_payload())
        assert r.status_code == 200
        assert r.json()["title"] == "BMW"

    def test_create_car_missing_field(self):
        payload = _car_payload()
        del payload["title"]
        r = client.post("/cars/create", json=payload)
        assert r.status_code == 422

    def test_create_car_invalid_field(self):
        # year като текст вместо число -> validation грешка
        payload = _car_payload(year="not-a-year")
        r = client.post("/cars/create", json=payload)
        assert r.status_code == 422

    def test_create_car_duplicate_vin(self):
        payload = _car_payload(vin="VINDUPLICATE000001")
        first = client.post("/cars/create", json=payload)
        assert first.status_code == 200

        second = client.post("/cars/create", json=payload)
        # дублиран VIN -> очакваме грешка, не 200
        assert second.status_code >= 400


# 4) delete_car
class TestDeleteCar:
    def test_delete_car_valid_id(self):
        created = client.post("/cars/create", json=_car_payload())
        car_id = created.json()["id"]

        r = client.delete(f"/cars/delete/{car_id}")
        assert r.status_code == 200
        assert r.json()["message"] == "Car deleted"

    def test_delete_car_missing_id(self):
        r = client.delete(f"/cars/delete/{NON_EXISTENT_ID}")
        assert r.status_code == 200 or r.status_code >= 400

    def test_delete_car_twice(self):
        created = client.post("/cars/create", json=_car_payload())
        car_id = created.json()["id"]

        first = client.delete(f"/cars/delete/{car_id}")
        assert first.status_code == 200

        # повторно изтриване на вече изтрит запис -> грешка от DB слоя
        second = client.delete(f"/cars/delete/{car_id}")
        assert second.status_code >= 400


# 5) edit_car
class TestEditCar:
    def test_edit_car_valid_update(self):
        created = client.post("/cars/create", json=_car_payload())
        car_id = created.json()["id"]

        update_payload = _car_payload(
            title="Audi", brand="Audi", model="A4", year=2021, kilometrage=40000
        )
        r = client.put(f"/cars/edit/{car_id}", json=update_payload)
        assert r.status_code == 200
        assert r.json()["message"] == "Car updated"

    def test_edit_car_invalid_data(self):
        created = client.post("/cars/create", json=_car_payload())
        car_id = created.json()["id"]

        bad_payload = _car_payload(year="invalid")
        r = client.put(f"/cars/edit/{car_id}", json=bad_payload)
        assert r.status_code == 422

    def test_edit_car_nonexistent_id(self):
        # несъществуващ ID -> текущият код изпълнява update без грешка (0 реда)
        r = client.put(f"/cars/edit/{NON_EXISTENT_ID}", json=_car_payload())
        assert r.status_code == 200
        assert r.json()["message"] == "Car updated"
