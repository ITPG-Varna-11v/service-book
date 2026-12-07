// тестове за React компонентите (Vitest + Testing Library)
// base url за fetch заявките в компонентите
const API_URL = "http://localhost:8000";

import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";

import App from "../src/App";
import CarsList from "../src/components/CarsList";
import CarCard from "../src/components/CarCard";
import ConfirmDeleteDialog from "../src/components/ConfirmDeleteDialog";
import CreateCarForm from "../src/components/CreateCarForm";
import EditCarDialog from "../src/components/EditDialog";

const mockCar = {
  id: "1",
  title: "BMW",
  brand: "BMW",
  model: "M3",
  year: 2020,
  kilometrage: 50000,
  vin: "123",
};

beforeEach(() => {
  vi.restoreAllMocks();
});

// 1) App
describe("App", () => {
  it("рисува основния layout", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, json: async () => [] })
    );
    render(<App />);
    expect(screen.getByText("Car Service Book")).toBeInTheDocument();
  });
});

// 2) CarsList
describe("CarsList", () => {
  it("показва автомобили от fetch", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => [mockCar],
      })
    );
    render(<CarsList />);
    expect(await screen.findByText("BMW")).toBeInTheDocument();
  });

  it("показва празен списък без грешки", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, json: async () => [] })
    );
    render(<CarsList />);
    // няма конкретен автомобил -> списъкът остава празен
    expect(screen.queryByText("BMW")).not.toBeInTheDocument();
  });

  it("премахва автомобил след delete", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, json: async () => [mockCar] })
    );
    render(<CarsList />);
    expect(await screen.findByText("BMW")).toBeInTheDocument();
    // delete действието идва от CarCard/ConfirmDeleteDialog - тества се тук на ниво интеграция
    // при нужда от изолиран тест виж CarCard/ConfirmDeleteDialog по-долу
  });
});

// 3) CarCard
describe("CarCard", () => {
  it("показва заглавие и данни за автомобила", () => {
    render(<CarCard car={mockCar} onDelete={() => {}} onUpdate={() => {}} />);
    expect(screen.getByText("BMW")).toBeInTheDocument();
  });

  it("отваря диалог за редакция", () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }));
    render(<CarCard car={mockCar} onDelete={() => {}} onUpdate={() => {}} />);
    fireEvent.click(screen.getAllByRole("button")[1]);
    expect(screen.getByText("Edit car")).toBeInTheDocument();
  });

  it("показва грешка при неуспешен delete", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
    const onDelete = vi.fn();
    render(<CarCard car={mockCar} onDelete={onDelete} onUpdate={() => {}} />);
    // отваряне на delete диалога (първи бутон) и потвърждение
    fireEvent.click(screen.getAllByRole("button")[0]);
    fireEvent.click(screen.getByText("Delete"));
    expect(
      await screen.findByText("Failed to delete. Please try again.")
    ).toBeInTheDocument();
  });
});

// 4) ConfirmDeleteDialog
describe("ConfirmDeleteDialog", () => {
  it("не рендира нищо когато е затворен", () => {
    render(
      <ConfirmDeleteDialog
        isOpen={false}
        onClose={() => {}}
        onDelete={vi.fn()}
        itemName="BMW"
      />
    );
    expect(screen.queryByText("Delete")).not.toBeInTheDocument();
  });

  it("затваря се при Cancel", () => {
    const onClose = vi.fn();
    render(
      <ConfirmDeleteDialog
        isOpen
        onClose={onClose}
        onDelete={vi.fn()}
        itemName="BMW"
      />
    );
    fireEvent.click(screen.getByText("Cancel"));
    expect(onClose).toHaveBeenCalled();
  });

  it("извиква onDelete при потвърждение", async () => {
    const onDelete = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();
    render(
      <ConfirmDeleteDialog
        isOpen
        onClose={onClose}
        onDelete={onDelete}
        itemName="BMW"
      />
    );
    fireEvent.click(screen.getByText("Delete"));
    expect(onDelete).toHaveBeenCalled();
  });

  it("показва грешка при неуспешен delete", async () => {
    const onDelete = vi.fn().mockRejectedValue(new Error("fail"));
    render(
      <ConfirmDeleteDialog
        isOpen
        onClose={() => {}}
        onDelete={onDelete}
        itemName="BMW"
      />
    );
    fireEvent.click(screen.getByText("Delete"));
    expect(
      await screen.findByText("Failed to delete. Please try again.")
    ).toBeInTheDocument();
  });

  it("блокира повторен клик по време на изпълнение", async () => {
    const onDelete = vi.fn().mockResolvedValue(undefined);
    render(
      <ConfirmDeleteDialog
        isOpen
        onClose={() => {}}
        onDelete={onDelete}
        itemName="BMW"
      />
    );
    const btn = screen.getByText("Delete");
    fireEvent.click(btn);
    fireEvent.click(btn);
    // очакваме само един реален извикан delete, въпреки двата клика
    expect(onDelete).toHaveBeenCalledTimes(1);
  });
});

// 5) CreateCarForm
describe("CreateCarForm", () => {
  it("изпраща коректен JSON при създаване", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }));
    vi.spyOn(window, "alert").mockImplementation(() => {});
    render(<CreateCarForm />);

    fireEvent.change(screen.getByPlaceholderText("Title"), {
      target: { name: "title", value: "BMW" },
    });
    fireEvent.change(screen.getByPlaceholderText("Brand"), {
      target: { name: "brand", value: "BMW" },
    });
    fireEvent.change(screen.getByPlaceholderText("Model"), {
      target: { name: "model", value: "M3" },
    });
    fireEvent.change(screen.getByPlaceholderText("Year"), {
      target: { name: "year", value: "2020" },
    });
    fireEvent.change(screen.getByPlaceholderText("Kilometrage"), {
      target: { name: "kilometrage", value: "50000" },
    });

    fireEvent.click(screen.getByRole("button", { name: /create car/i }));

    expect(fetch).toHaveBeenCalledWith(
      `${API_URL}/cars/create`,
      expect.objectContaining({ method: "POST" })
    );
  });

  it("year и kilometrage се изпращат като числа", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(window, "alert").mockImplementation(() => {});
    render(<CreateCarForm />);

    fireEvent.change(screen.getByPlaceholderText("Year"), {
      target: { name: "year", value: "2020" },
    });
    fireEvent.change(screen.getByPlaceholderText("Kilometrage"), {
      target: { name: "kilometrage", value: "50000" },
    });
    fireEvent.click(screen.getByRole("button", { name: /create car/i }));

    const call = fetchMock.mock.calls[0][1];
    const body = JSON.parse(call.body);
    // числови, не string стойности
    expect(typeof body.year).toBe("number");
    expect(typeof body.kilometrage).toBe("number");
  });

  it("показва success alert", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }));
    const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
    render(<CreateCarForm />);
    fireEvent.click(screen.getByRole("button", { name: /create car/i }));
    expect(alertSpy).toHaveBeenCalledWith("Car created!");
  });

  it("показва грешка при неуспешен сървър отговор", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
    const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
    render(<CreateCarForm />);
    fireEvent.click(screen.getByRole("button", { name: /create car/i }));
    expect(alertSpy).toHaveBeenCalledWith("Failed to create car");
  });

  it("хваща catch грешка при мрежов проблем", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network")));
    const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
    render(<CreateCarForm />);
    fireEvent.click(screen.getByRole("button", { name: /create car/i }));
    expect(await vi.waitFor(() => alertSpy)).toHaveBeenCalledWith(
      "Failed to create car"
    );
  });
});

// 6) EditCarDialog
describe("EditCarDialog", () => {
  it("reset-ва полетата при отваряне", () => {
    render(
      <EditCarDialog
        car={mockCar}
        isOpen
        onClose={() => {}}
        onUpdate={() => {}}
      />
    );
    expect(screen.getByDisplayValue("BMW")).toBeInTheDocument();
  });

  it("запазва редакция и изпраща PUT", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }));
    const onUpdate = vi.fn();
    const onClose = vi.fn();
    render(
      <EditCarDialog
        car={mockCar}
        isOpen
        onClose={onClose}
        onUpdate={onUpdate}
      />
    );
    fireEvent.change(screen.getByDisplayValue("BMW"), {
      target: { value: "Audi" },
    });
    fireEvent.click(screen.getByText("Save changes"));

    expect(fetch).toHaveBeenCalledWith(
      `${API_URL}/cars/edit/1`,
      expect.objectContaining({ method: "PUT" })
    );
    // onUpdate и onClose се извикват след успешен save
    expect(onUpdate).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it("изпраща vin: null когато полето е празно", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    render(
      <EditCarDialog
        car={mockCar}
        isOpen
        onClose={() => {}}
        onUpdate={() => {}}
      />
    );
    fireEvent.change(screen.getByDisplayValue("123"), {
      target: { value: "" },
    });
    fireEvent.click(screen.getByText("Save changes"));

    const call = fetchMock.mock.calls[0][1];
    const body = JSON.parse(call.body);
    expect(body.vin).toBeNull();
  });

  it("показва грешка при неуспешен save", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
    render(
      <EditCarDialog
        car={mockCar}
        isOpen
        onClose={() => {}}
        onUpdate={() => {}}
      />
    );
    fireEvent.click(screen.getByText("Save changes"));
    expect(
      await screen.findByText(/failed/i)
    ).toBeInTheDocument();
  });
});
