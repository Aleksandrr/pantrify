import { http, HttpResponse } from "msw";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import { AppMessages } from "@/i18n/server";
import ru from "@/i18n/messages/ru";
import { CalendarView } from "@/modules/calendar/calendar-view";
import type { CalendarEventTarget } from "@/modules/calendar/calendar-logic";
import { server } from "../msw-server";
import { stockFixture } from "../msw-server";

// The fixtures pin the era to mid-October 2026 (TS below, isoDay offsets,
// month-grid chip expectations), but the offsets are relative to "today":
// near a month edge (e.g. Oct 29 → isoDay(3) = Nov 1) the expiring-stock
// and meal-plan chips slide into the NEXT month's grid and several tests
// go red for a few days each month. Freeze the wall clock BEFORE the
// module-level fixtures evaluate — only Date is faked (setTimeout stays
// real for waitFor/userEvent), the frozen date matches the fixture era.
vi.useFakeTimers({ toFake: ["Date"], shouldAdvanceTime: true });
// Thursday, mid-week AND mid-month: tomorrow stays inside the current ISO
// week (the week-view fixture expects the chore pill there) and every
// isoDay(0..4) offset stays inside October (the month-grid chips).
vi.setSystemTime(new Date(2026, 9, 15, 12, 0, 0));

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
];

const choresCurrentFixture = [
  {
    id: 1,
    chore_id: 1,
    chore_name: "Вынести мусор",
    last_tracked_time: null,
    next_estimated_execution_time: `${isoDay(1)} 18:30:00`,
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
    due_date: isoDay(0),
    done: 0,
    done_timestamp: null,
    category_id: null,
    assigned_to_user_id: null,
    row_created_timestamp: TS,
    userfields: null,
  },
  {
    id: 2,
    name: "Оплатить коммуналку",
    description: null,
    due_date: isoDay(4),
    done: 0,
    done_timestamp: null,
    category_id: null,
    assigned_to_user_id: null,
    row_created_timestamp: TS,
    userfields: null,
  },
];

const batteriesCurrentFixture = [
  {
    id: 1,
    battery_id: 1,
    last_tracked_time: null,
    next_estimated_charge_time: `${isoDay(2)} 12:00:00`,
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
];

const recipesFixture = [
  {
    id: 5,
    name: "Сырники",
    description: null,
    base_servings: 4,
    desired_servings: 4,
    not_check_shoppinglist: 0,
    type: "normal",
    picture_file_name: null,
    product_id: null,
    row_created_timestamp: TS,
    userfields: null,
  },
];

const sectionsFixture = [
  { id: -1, name: null, sort_number: 1, row_created_timestamp: TS, time_info: null },
  { id: 2, name: "Ужин", sort_number: 2, row_created_timestamp: TS, time_info: "18:30" },
];

const mealPlanFixture = [
  {
    id: 1,
    day: isoDay(2),
    type: "recipe",
    recipe_id: 5,
    recipe_servings: 2,
    note: null,
    product_id: null,
    product_amount: 0,
    product_qu_id: null,
    row_created_timestamp: TS,
    done: 0,
    section_id: 2,
  },
  {
    id: 2,
    day: isoDay(4),
    type: "note",
    recipe_id: null,
    recipe_servings: 0,
    note: "Гости — купить пирожные",
    product_id: null,
    product_amount: 0,
    product_qu_id: null,
    row_created_timestamp: TS,
    done: 0,
    section_id: -1,
  },
];

function registerCalendarHandlers(): void {
  // Stock due date lands in the CURRENT month so the chip counts include it.
  const stockNow = stockFixture.map((row) => ({ ...row, best_before_date: isoDay(3) }));
  server.use(
    http.get(`${ORIGIN}/api/grocy/stock`, () => HttpResponse.json(stockNow)),
    http.get(`${ORIGIN}/api/grocy/objects/products`, () => HttpResponse.json(stockNow.map((row) => row.product))),
    http.get(`${ORIGIN}/api/grocy/objects/chores`, () => HttpResponse.json(choreObjectsFixture)),
    http.get(`${ORIGIN}/api/grocy/chores`, () => HttpResponse.json(choresCurrentFixture)),
    http.get(`${ORIGIN}/api/grocy/objects/tasks`, () => HttpResponse.json(tasksFixture)),
    http.get(`${ORIGIN}/api/grocy/batteries`, () => HttpResponse.json(batteriesCurrentFixture)),
    http.get(`${ORIGIN}/api/grocy/objects/recipes`, () => HttpResponse.json(recipesFixture)),
    http.get(`${ORIGIN}/api/grocy/objects/meal_plan_sections`, () => HttpResponse.json(sectionsFixture)),
    http.get(`${ORIGIN}/api/grocy/objects/meal_plan`, () => HttpResponse.json(mealPlanFixture)),
    http.get(`${ORIGIN}/api/grocy/users`, () => HttpResponse.json([])),
    http.get(`${ORIGIN}/api/grocy/calendar/ical/sharing-link`, () => HttpResponse.json({ url: "https://demo.example/api/calendar/ical?secret=abc" })),
  );
}

function renderCalendar(onOpenEvent: (target: CalendarEventTarget) => void = () => undefined) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <NextIntlClientProvider locale="ru" messages={ru satisfies AppMessages}>
      <QueryClientProvider client={queryClient}>
        <CalendarView onOpenEvent={onOpenEvent} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("CalendarView (integration, MSW)", () => {
  it("renders the month grid with events from all five sources and chip counts", async () => {
    registerCalendarHandlers();
    renderCalendar();

    // Five source chips with per-month counts (1/2/1/1/2).
    expect(await screen.findByRole("button", { name: /^Склад 1$/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Задачи 2$/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Дела 1$/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Батарейки 1$/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^План питания 2$/ })).toBeInTheDocument();

    // Event pills (grid + agenda both render in the DOM; CSS splits by breakpoint).
    expect(await screen.findAllByRole("button", { name: "Склад: Cookies" })).not.toHaveLength(0);
    expect(screen.getAllByRole("button", { name: "Дела: Вынести мусор" }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: "Батарейки: АА пульт ТВ" }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: "План питания: Ужин: Сырники" }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: "План питания: Гости — купить пирожные" }).length).toBeGreaterThan(0);
  });

  it("fires onOpenEvent with the entity target when a pill is clicked", async () => {
    registerCalendarHandlers();
    const onOpenEvent = vi.fn();
    renderCalendar(onOpenEvent);

    await screen.findAllByRole("button", { name: "Дела: Вынести мусор" });
    await userEvent.click(screen.getAllByRole("button", { name: "Дела: Вынести мусор" })[0]!);
    expect(onOpenEvent).toHaveBeenCalledWith({ kind: "chore", choreId: 1 });

    await userEvent.click(screen.getAllByRole("button", { name: "Склад: Cookies" })[0]!);
    expect(onOpenEvent).toHaveBeenCalledWith({ kind: "product", productId: 1 });
  });

  it("toggles a source off and hides its events", async () => {
    registerCalendarHandlers();
    renderCalendar();

    await screen.findAllByRole("button", { name: "Задачи: Купить фильтр для воды" });
    await userEvent.click(screen.getByRole("button", { name: /^Задачи 2$/ }));
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Задачи: Купить фильтр для воды" })).not.toBeInTheDocument();
    });
    // Other sources stay visible.
    expect(screen.getAllByRole("button", { name: "Дела: Вынести мусор" }).length).toBeGreaterThan(0);
  });

  it("opens the share dialog with the iCal subscription URL", async () => {
    registerCalendarHandlers();
    renderCalendar();

    await screen.findAllByRole("button", { name: "Склад: Cookies" });
    await userEvent.click(screen.getByRole("button", { name: /Подписка/ }));
    const input = await screen.findByRole("textbox", { name: "Ссылка для подписки (iCal)" });
    expect(input).toHaveValue("https://demo.example/api/calendar/ical?secret=abc");
    await userEvent.click(screen.getByRole("button", { name: "Скопировать" }));
    await screen.findByText("Скопировано");
  });

  it("opens the day card on a day click and shows its schedule", async () => {
    registerCalendarHandlers();
    const onOpenEvent = vi.fn();
    renderCalendar(onOpenEvent);

    await screen.findAllByRole("button", { name: "Склад: Cookies" });
    // The task is due today — click today's day-number button in the desktop grid.
    const today = new Date();
    const dayLabel = `Открыть день: ${today.toLocaleDateString("ru", { weekday: "long", day: "numeric", month: "long" })}`;
    await userEvent.click(screen.getAllByRole("button", { name: dayLabel })[0]!);

    expect(await screen.findByText("Расписание")).toBeInTheDocument();
    expect(screen.getByText("Задача на этот день")).toBeInTheDocument();
    // The schedule lists the due task; opening it navigates to the entity.
    await userEvent.click(screen.getByRole("button", { name: "Задачи: Купить фильтр для воды" }));
    expect(onOpenEvent).toHaveBeenCalledWith({ kind: "task" });
  });

  it("creates a task for the clicked day through POST /objects/tasks", async () => {
    registerCalendarHandlers();
    let captured: unknown = null;
    server.use(
      http.post(`${ORIGIN}/api/grocy/objects/tasks`, async ({ request }) => {
        captured = await request.json();
        return HttpResponse.json({ created_object_id: "41" });
      }),
    );
    renderCalendar();

    await screen.findAllByRole("button", { name: "Склад: Cookies" });
    const today = new Date();
    const dayLabel = `Открыть день: ${today.toLocaleDateString("ru", { weekday: "long", day: "numeric", month: "long" })}`;
    await userEvent.click(screen.getAllByRole("button", { name: dayLabel })[0]!);

    const input = await screen.findByRole("textbox", { name: "Что нужно сделать?" });
    await userEvent.type(input, "Полить цветы");
    await userEvent.keyboard("{Enter}");

    await waitFor(() => expect(captured).not.toBeNull());
    const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    expect(captured).toMatchObject({ name: "Полить цветы", due_date: iso, category_id: null });
  });
});

describe("CalendarView view modes (iteration #11)", () => {
  it("switches to the week view with one column per weekday", async () => {
    registerCalendarHandlers();
    const onOpenEvent = vi.fn();
    renderCalendar(onOpenEvent);

    await userEvent.click(await screen.findByRole("button", { name: "Неделя" }));
    // Monday-first long weekday headers from the fixed ISO week.
    expect(await screen.findByText("понедельник", { exact: false })).toBeInTheDocument();
    // The chore pill (next execution tomorrow) is present in the week grid.
    expect(await screen.findByText("Вынести мусор")).toBeInTheDocument();
  });

  it("switches to the list view showing day sections for the month", async () => {
    registerCalendarHandlers();
    renderCalendar();

    await userEvent.click(await screen.findByRole("button", { name: "Список" }));
    // Meal plan recipe event appears in the chronological agenda
    // (section name prefix, e.g. "Ужин · Сырники").
    expect(await screen.findByText(/Сырники/)).toBeInTheDocument();
    expect(await screen.findByText(/Гости — купить пирожные/)).toBeInTheDocument();
  });

  it("shows the day view agenda with quick task creation for the anchor day", async () => {
    registerCalendarHandlers();
    renderCalendar();

    await userEvent.click(await screen.findByRole("button", { name: "День" }));
    expect(await screen.findByText("Расписание")).toBeInTheDocument();
    // The day view includes the quick "create task" form (admin key by default).
    expect(await screen.findByPlaceholderText("Что нужно сделать?")).toBeInTheDocument();
  });
});
