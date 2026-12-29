import { getFormatter } from "next-intl/server";

/**
 * One count a day, as bars from a common baseline. One series, so the title names it and there is no legend.
 * Each day answers to the pointer over its whole column, and the numbers are also there as a table.
 */
export async function DailyBars({
  title,
  total,
  days,
}: {
  title: string;
  total: string;
  days: ReadonlyArray<{ day: string; value: number }>;
}) {
  const format = await getFormatter();
  // The days are calendar dates already: formatting them in UTC keeps them as they are.
  const date = (day: string) =>
    format.dateTime(new Date(`${day}T00:00:00Z`), { day: "numeric", month: "short", timeZone: "UTC" });
  const max = Math.max(1, ...days.map(({ value }) => value));
  const [first, last] = [days[0], days.at(-1)];
  return (
    <figure className="flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-4">
      <figcaption className="flex items-baseline justify-between gap-3">
        <span className="font-medium">{title}</span>
        <span className="text-muted-foreground text-sm tabular-nums">{total}</span>
      </figcaption>
      <div aria-hidden="true" className="flex h-24 gap-0.5 border-b">
        {days.map(({ day, value }) => (
          <div
            className="group flex min-w-0 flex-1 items-end"
            key={day}
            title={`${date(day)}: ${format.number(value)}`}
          >
            <div
              className="w-full rounded-t-sm bg-foreground group-hover:bg-muted-foreground"
              style={{ height: value === 0 ? 0 : `${Math.max(4, (value / max) * 100)}%` }}
            />
          </div>
        ))}
      </div>
      <div aria-hidden="true" className="flex justify-between text-muted-foreground text-xs">
        <span>{first === undefined ? "" : date(first.day)}</span>
        <span>{last === undefined ? "" : date(last.day)}</span>
      </div>
      <table className="sr-only">
        <caption>{title}</caption>
        <tbody>
          {days.map(({ day, value }) => (
            <tr key={day}>
              <th scope="row">{date(day)}</th>
              <td>{format.number(value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
