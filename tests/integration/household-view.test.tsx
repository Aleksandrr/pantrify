import { http, HttpResponse } from "msw";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { AppMessages } from "@/i18n/server";
import ru from "@/i18n/messages/ru";
import { ChoresTab } from "@/modules/household/chores-tab";
import { TasksTab } from "@/modules/household/tasks-tab";
import { BatteriesTab } from "@/modules/household/batteries-tab";
import { EquipmentTab } from "@/modules/household/equipment-tab";
import { server } from "../msw-server";

const ORIGIN = "http://localhost:3000";
const TS = "2026-10-18 12:00:00";

function isoDay(offset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const choreObjectsFixture = [
  {
    id: 1,
    name: "Вынести мусор",
    description: null,
    period_type: "daily",
    period_days: null,
    period_config: null,
    period_interval: 1,
    track_date_only: 1,
    rollover: 0,
    assignment_type: null,
    assignment_config: null,
    next_execution_assigned_to_user_id: null,
    consume_product_on_execution: 0,
    product_id: null,
    product_amount: null,
    active: 1,
    start_date: null,
    rescheduled_date: null,
    rescheduled_next_execution_assigned_to_user_id: null,
    row_created_timestamp: TS,
    userfields: null,
  },
  {
    id: 2,
    name: "Помыть пол",
    description: null,
    period_type: "weekly",
    period_days: null,
    period_config: "friday",
    period_interval: 1,
    track_date_only: 1,
    rollover: 0,
    assignment_type: null,
    assignment_config: null,
    next_execution_assigned_to_user_id: null,
    consume_product_on_execution: 0,
    product_id: null,
    product_amount: null,
    active: 1,
    start_date: null,
    rescheduled_date: null,
    rescheduled_next_execution_assigned_to_user_id: null,
    row_created_timestamp: TS,
    userfields: null,
  },
];

const choresCurrentFixture = [
  {
    id: 1,
    chore_id: 1,
    chore_name: "Вынести мусор",
    last_tracked_time: `${isoDay(-2)} 18:30:00`,
    next_estimated_execution_time: `${isoDay(-1)} 18:30:00`,
    track_date_only: 1,
    next_execution_assigned_to_user_id: null,
    is_rescheduled: 0,
    is_reassigned: 0,
    next_execution_assigned_user: null,
  },
  {
    id: 2,
    chore_id: 2,
    chore_name: "Помыть пол",
    last_tracked_time: null,
    next_estimated_execution_time: "2999-12-31 23:59:59",
    track_date_only: 1,
    next_execution_assigned_to_user_id: null,
    is_rescheduled: 0,
    is_reassigned: 0,
    next_execution_assigned_user: null,
  },
];

const tasksFixture = [
  {
    id: 1,
    name: "Купить фильтр для воды",
    description: null,
    due_date: isoDay(-1),
    done: 0,
    done_timestamp: null,
    category_id: 3,
    assigned_to_user_id: null,
    row_created_timestamp: TS,
    userfields: null,
  },
  {
    id: 2,
    name: "Записаться к стоматологу",
    description: null,
    due_date: isoDay(0),
    done: 0,
    done_timestamp: null,
    category_id: null,
    assigned_to_user_id: null,
    row_created_timestamp: TS,
    userfields: null,
  },
  {
    id: 3,
    name: "Оплатить коммуналку",
    description: null,
    due_date: isoDay(-5),
    done: 1,
    done_timestamp: `${isoDay(-4)} 10:00:00`,
    category_id: null,
    assigned_to_user_id: null,
    row_created_timestamp: TS,
    userfields: null,
  },
];

const taskCategoriesFixture = [
  { id: 3, name: "Покупки", description: null, row_created_timestamp: TS, active: 1 },
];

const batteriesCurrentFixture = [
  {
    id: 1,
    battery_id: 1,
    last_tracked_time: `${isoDay(-40)} 12:00:00`,
    next_estimated_charge_time: `${isoDay(-10)} 12:00:00`,
    battery: {
      id: 1,
      name: "АА пульт ТВ",
      description: null,
      used_in: "Гостиная",
      charge_interval_days: 30,
      active: 1,
      row_created_timestamp: TS,
      userfields: null,
    },
  },
  {
    id: 2,
    battery_id: 2,
    last_tracked_time: null,
    next_estimated_charge_time: "2999-12-31 23:59:59",
    battery: {
      id: 2,
      name: "Крона дымовый извещатель",
      description: null,
      used_in: "Коридор",
      charge_interval_days: 0,
      active: 1,
      row_created_timestamp: TS,
      userfields: null,
    },
  },
];

const equipmentFixture = [
  {
    id: 1,
    name: "Пылесос Dyson V8",
    description: "<p>Мойка фильтра — раз в месяц.</p>",
    instruction_manual_file_name: null,
    row_created_timestamp: TS,
    userfields: null,
  },
  {
    id: 2,
    name: "Мультиварка Redmond",
    description: null,
    instruction_manual_file_name: "redmont-manual.pdf",
    row_created_timestamp: TS,
    userfields: null,
  },
];

const usersFixture = [
  {
    id: 1,
    username: "admin",
    first_name: null,
    last_name: null,
    display_name: "Админ",
    picture_file_name: null,
    row_created_timestamp: TS,
  },
  {
    id: 2,
    username: "demo",
    first_name: null,
    last_name: null,
    display_name: "Демо Пользователь",
    picture_file_name: null,
    row_created_timestamp: TS,
  },
];

function registerHouseholdHandlers(): void {
  server.use(
    http.get(`${ORIGIN}/api/grocy/chores`, () => HttpResponse.json(choresCurrentFixture)),
    http.get(`${ORIGIN}/api/grocy/objects/chores`, () => HttpResponse.json(choreObjectsFixture)),
    http.get(`${ORIGIN}/api/grocy/objects/tasks`, () => HttpResponse.json(tasksFixture)),
    http.get(`${ORIGIN}/api/grocy/objects/task_categories`, () => HttpResponse.json(taskCategoriesFixture)),
    http.get(`${ORIGIN}/api/grocy/batteries`, () => HttpResponse.json(batteriesCurrentFixture)),
    http.get(`${ORIGIN}/api/grocy/objects/equipment`, () => HttpResponse.json(equipmentFixture)),
    http.get(`${ORIGIN}/api/grocy/users`, () => HttpResponse.json(usersFixture)),
    http.get(`${ORIGIN}/api/grocy/objects/chores_log`, () => HttpResponse.json([])),
    http.get(`${ORIGIN}/api/grocy/objects/battery_charge_cycles`, () => HttpResponse.json([])),
    http.post(`${ORIGIN}/api/grocy/chores/executions/calculate-next-assignments`, () => new HttpResponse(null, { status: 204 })),
    http.get(`${ORIGIN}/api/grocy/chores/1`, () =>
      HttpResponse.json({ chore: choreObjectsFixture[0]!, last_tracked: null, tracked_count: 0, last_done_by: null, next_estimated_execution_time: null, next_execution_assigned_user: null, average_execution_frequency_hours: null }),
    ),
    http.get(`${ORIGIN}/api/grocy/batteries/1`, () =>
      HttpResponse.json({ battery: batteriesCurrentFixture[0]!.battery, last_charged: null, charge_cycles_count: 0, next_estimated_charge_time: null }),
    ),
  );
}

function renderTab(node: React.ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <NextIntlClientProvider locale="ru" messages={ru satisfies AppMessages}>
      <QueryClientProvider client={queryClient}>{node}</QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("ChoresTab (integration, MSW)", () => {
  it("renders urgency badges and executes a chore through the API", async () => {
    registerHouseholdHandlers();
    const execute = vi.fn(() =>
      HttpResponse.json({
        id: 101,
        chore_id: 1,
        tracked_time: TS,
        done_by_user_id: null,
        row_created_timestamp: TS,
        undone: 0,
        undone_timestamp: null,
        skipped: 0,
        scheduled_execution_time: null,
      }),
    );
    server.use(http.post(`${ORIGIN}/api/grocy/chores/1/execute`, execute));
    renderTab(<ChoresTab />);

    expect(await screen.findByText("Вынести мусор")).toBeInTheDocument();
    expect(await screen.findByText("Помыть пол")).toBeInTheDocument();
    expect(await screen.findByText(/просрочено:/)).toBeInTheDocument();
    expect((await screen.findAllByText("Без расписания")).length).toBeGreaterThan(0);

    await userEvent.click(screen.getByRole("button", { name: /Отметить — Вынести мусор/i }));
    await waitFor(() => expect(execute).toHaveBeenCalledTimes(1));
  });
});

describe("TasksTab (integration, MSW)", () => {
  it("renders open and done tasks, completes and reopens through the API", async () => {
    registerHouseholdHandlers();
    const complete = vi.fn(() => new HttpResponse(null, { status: 204 }));
    const undo = vi.fn(() => new HttpResponse(null, { status: 204 }));
    server.use(
      http.post(`${ORIGIN}/api/grocy/tasks/1/complete`, complete),
      http.post(`${ORIGIN}/api/grocy/tasks/3/undo`, undo),
    );
    renderTab(<TasksTab />);

    expect(await screen.findByText("Купить фильтр для воды")).toBeInTheDocument();
    expect(await screen.findByText("Записаться к стоматологу")).toBeInTheDocument();
    expect(await screen.findByText("Покупки")).toBeInTheDocument();

    // Complete the overdue task.
    await userEvent.click(screen.getByRole("checkbox", { name: /Отметить — Купить фильтр для воды/i }));
    await waitFor(() => expect(complete).toHaveBeenCalledTimes(1));

    // Done section: collapsed by default with a counter.
    const section = await screen.findByRole("button", { name: /Выполненные/i });
    expect(section).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(section);
    expect(await screen.findByText("Оплатить коммуналку")).toBeInTheDocument();

    // Reopen through the API.
    await userEvent.click(screen.getByRole("button", { name: /Вернуть в работу — Оплатить коммуналку/i }));
    await waitFor(() => expect(undo).toHaveBeenCalledTimes(1));
  });

  it("quick-adds a task through POST /objects/tasks", async () => {
    registerHouseholdHandlers();
    let captured: unknown = null;
    server.use(
      http.post(`${ORIGIN}/api/grocy/objects/tasks`, async ({ request }) => {
        captured = await request.json();
        return HttpResponse.json({ created_object_id: "41" });
      }),
    );
    renderTab(<TasksTab />);

    await screen.findByText("Купить фильтр для воды");
    const input = screen.getByLabelText(/Новая задача/i);
    await userEvent.type(input, "Полить цветы");
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(captured).not.toBeNull());
    expect(captured).toMatchObject({ name: "Полить цветы", due_date: null, category_id: null });
  });

  it("focuses a task from a QR deep-link: the form opens once data arrives (iteration #50)", async () => {
    registerHouseholdHandlers();
    // A stateful harness mirroring HouseholdView's focus plumbing: the
    // parent clears the focus id when the dialog reports it handled.
    function FocusHarness() {
      const [focus, setFocus] = useState<number | null>(1);
      return <TasksTab focusTaskId={focus} onFocusHandled={() => setFocus(null)} />;
    }
    renderTab(<FocusHarness />);

    // The focused task's edit form opens without any user interaction.
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Купить фильтр для воды")).toBeInTheDocument();

    // Closing the form clears the URL focus — the dialog unmounts.
    const closeButtons = screen.getAllByRole("button", { name: "Закрыть" });
    await userEvent.click(closeButtons[0]!);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    // The task list is still there (the tab did not unmount).
    expect(await screen.findByText("Купить фильтр для воды")).toBeInTheDocument();
  });

  it("batch QR labels for the selected tasks — dialog tiles one label per task (iteration #50)", async () => {
    registerHouseholdHandlers();
    renderTab(<TasksTab />);

    await screen.findByText("Купить фильтр для воды");
    await userEvent.click(screen.getByRole("checkbox", { name: "Купить фильтр для воды" }));
    await userEvent.click(screen.getByRole("button", { name: "QR-коды" }));

    expect(await screen.findByRole("heading", { name: "QR-этикетки · 1" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Купить фильтр для воды · Задачи" })).toBeInTheDocument();
    expect(screen.getByText("Наведите камеру сканера на код — запись откроется в приложении")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Печать" })).toBeInTheDocument();
  });
});

describe("BatteriesTab (integration, MSW)", () => {
  it("renders batteries and charges through the API", async () => {
    registerHouseholdHandlers();
    const charge = vi.fn(() =>
      HttpResponse.json({
        id: 201,
        battery_id: 1,
        tracked_time: TS,
        undone: 0,
        undone_timestamp: null,
        row_created_timestamp: TS,
      }),
    );
    server.use(http.post(`${ORIGIN}/api/grocy/batteries/1/charge`, charge));
    renderTab(<BatteriesTab />);

    expect(await screen.findByText("АА пульт ТВ")).toBeInTheDocument();
    expect(await screen.findByText("Крона дымовый извещатель")).toBeInTheDocument();
    expect(await screen.findByText(/Гостиная/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /Зарядить — АА пульт ТВ/i }));
    await waitFor(() => expect(charge).toHaveBeenCalledTimes(1));
  });

  it("offers the XLSX export in the bulk-action bar (iteration #24)", async () => {
    registerHouseholdHandlers();
    renderTab(<BatteriesTab />);

    expect(await screen.findByText("АА пульт ТВ")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("checkbox", { name: "АА пульт ТВ" }));
    expect(await screen.findByRole("button", { name: "XLSX" })).toBeInTheDocument();
  });
});

describe("EquipmentTab (integration, MSW)", () => {
  it("renders rows and opens details with the manual link", async () => {
    registerHouseholdHandlers();
    renderTab(<EquipmentTab />);

    expect(await screen.findByText("Пылесос Dyson V8")).toBeInTheDocument();
    expect(await screen.findByText("Мультиварка Redmond")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Мультиварка Redmond" }));
    expect(await screen.findByText("Открыть инструкцию")).toBeInTheDocument();
    const link = screen.getByRole("link", { name: "Открыть инструкцию" });
    expect(link).toHaveAttribute("href", expect.stringContaining("/api/grocy/files/equipmentmanuals/"));
    expect(link).toHaveAttribute("target", "_blank");
  });

  it("offers the XLSX export in the bulk-action bar (iteration #24)", async () => {
    registerHouseholdHandlers();
    renderTab(<EquipmentTab />);

    expect(await screen.findByText("Пылесос Dyson V8")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("checkbox", { name: "Пылесос Dyson V8" }));
    expect(await screen.findByRole("button", { name: "XLSX" })).toBeInTheDocument();
  });
});

describe("ChoresTab userfields (integration, MSW)", () => {
  it("renders the custom fields block and saves values via /userfields/chores", async () => {
    registerHouseholdHandlers();
    server.use(
      http.get(`${ORIGIN}/api/grocy/objects/userfields`, () =>
        HttpResponse.json([
          {
            id: 9,
            entity: "chores",
            name: "zone",
            caption: "Зона",
            type: "preset-list",
            config: "Кухня\nВанная\nГостиная",
            default_value: null,
            sort_number: 1,
            input_required: 0,
            row_created_timestamp: TS,
            show_as_column_in_tables: 1,
          },
        ]),
      ),
      http.get(`${ORIGIN}/api/grocy/userfields/chores/1`, () => HttpResponse.json({ zone: "Кухня" })),
    );
    // The chore object carries its stored userfield values.
    server.use(
      http.get(`${ORIGIN}/api/grocy/objects/chores`, () =>
        HttpResponse.json([{ ...choreObjectsFixture[0]!, userfields: { zone: "Кухня" } }]),
      ),
    );
    const putUserfieldsBody = vi.fn();
    const putChore = vi.fn(() => new HttpResponse(null, { status: 204 }));
    server.use(
      http.put(`${ORIGIN}/api/grocy/userfields/chores/1`, async ({ request }) => {
        putUserfieldsBody(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
      http.put(`${ORIGIN}/api/grocy/objects/chores/1`, putChore),
    );

    renderTab(<ChoresTab />);
    await screen.findByText("Вынести мусор");

    await userEvent.click(screen.getByRole("button", { name: /Изменить — Вынести мусор/i }));
    // The stored zone arrives as the select's initial value.
    const zone = await screen.findByRole("combobox", { name: "Зона" });
    expect(zone).toHaveTextContent("Кухня");

    await userEvent.click(screen.getByRole("button", { name: "Сохранить" }));
    await waitFor(() => expect(putChore).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(putUserfieldsBody).toHaveBeenCalledTimes(1));
    expect(putUserfieldsBody).toHaveBeenCalledWith({ zone: "Кухня" });
  });
});

describe("ChoresTab assignment / reschedule / merge (integration, MSW)", () => {
  it("chore form submits assignment rotation and triggers the recalc", async () => {
    registerHouseholdHandlers();
    let captured: unknown = null;
    let recalcBody: unknown = null;
    server.use(
      http.put(`${ORIGIN}/api/grocy/objects/chores/1`, async ({ request }) => {
        captured = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
      http.post(`${ORIGIN}/api/grocy/chores/executions/calculate-next-assignments`, async ({ request }) => {
        recalcBody = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderTab(<ChoresTab />);
    await screen.findByText("Вынести мусор");

    await userEvent.click(screen.getByRole("button", { name: /Изменить — Вынести мусор/i }));

    // Секция назначений: выбор типа «по очереди».
    const trigger = await screen.findByRole("combobox", { name: "Кому назначается" });
    fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false });
    fireEvent.click(trigger);
    fireEvent.click(await screen.findByRole("option", { name: "По очереди (по алфавиту)" }));

    // Чипы участников появляются; выбираем обоих.
    fireEvent.click(await screen.findByRole("button", { name: "Админ" }));
    fireEvent.click(screen.getByRole("button", { name: "Демо Пользователь" }));

    await userEvent.click(screen.getByRole("button", { name: "Сохранить" }));
    await waitFor(() => expect(captured).not.toBeNull());
    expect(captured).toMatchObject({ assignment_type: "in-alphabetical-order", assignment_config: "1,2" });
    await waitFor(() => expect(recalcBody).toEqual({ chore_id: 1 }));
  });

  it("reschedules the next execution through a two-column PUT + recalc", async () => {
    registerHouseholdHandlers();
    let captured: unknown = null;
    let recalcBody: unknown = null;
    server.use(
      http.put(`${ORIGIN}/api/grocy/objects/chores/1`, async ({ request }) => {
        captured = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
      http.post(`${ORIGIN}/api/grocy/chores/executions/calculate-next-assignments`, async ({ request }) => {
        recalcBody = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderTab(<ChoresTab />);
    await screen.findByText("Вынести мусор");

    // Карточка дела → «Перенести…».
    await userEvent.click(screen.getByRole("button", { name: "Вынести мусор" }));
    await userEvent.click(await screen.findByRole("button", { name: /Перенести…/ }));

    const when = await screen.findByLabelText(/Новая дата и время/i);
    fireEvent.change(when, { target: { value: "2026-11-01" } });
    await userEvent.click(screen.getByRole("button", { name: "Сохранить" }));

    await waitFor(() => expect(captured).not.toBeNull());
    expect(captured).toEqual({
      rescheduled_date: "2026-11-01",
      rescheduled_next_execution_assigned_to_user_id: null,
    });
    await waitFor(() => expect(recalcBody).toEqual({ chore_id: 1 }));
  });

  it("merges another chore into the current one through the merge endpoint", async () => {
    registerHouseholdHandlers();
    const merge = vi.fn(() => new HttpResponse(null, { status: 204 }));
    server.use(http.post(`${ORIGIN}/api/grocy/chores/1/merge/2`, merge));
    renderTab(<ChoresTab />);
    await screen.findByText("Вынести мусор");

    await userEvent.click(screen.getByRole("button", { name: "Вынести мусор" }));
    await userEvent.click(await screen.findByRole("button", { name: /Объединить…/ }));

    // Диалог объединения: выбрать поглощаемое дело и подтвердить.
    const trigger = await screen.findByRole("combobox", { name: "Поглотить (будет удалено)" });
    fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false });
    fireEvent.click(trigger);
    fireEvent.click(await screen.findByRole("option", { name: "Помыть пол" }));

    await userEvent.click(screen.getByRole("button", { name: "Объединить" }));
    await waitFor(() => expect(merge).toHaveBeenCalledTimes(1));
  });
});
