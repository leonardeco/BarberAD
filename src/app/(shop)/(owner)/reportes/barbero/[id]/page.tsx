import { notFound, redirect } from "next/navigation";
import { BarberPanel } from "@/components/barber-panel";
import { PeriodPicker } from "@/components/period-picker";
import { PageTitle } from "@/components/ui";
import { dayLabel, isUuid, shopToday } from "@/server/agenda";
import { ShopError } from "@/server/errors";
import { resolvePeriod } from "@/server/periods";
import { barberReport } from "@/server/reports";
import { getShopContext } from "@/server/session";

export const metadata = { title: "Panel del barbero" };

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ p?: string; desde?: string; hasta?: string }>;
};

// El dueño ve el mismo panel que ve el barbero.
export default async function BarberReportPage({ params, searchParams }: Props) {
  const ctx = await getShopContext();
  if (!ctx) redirect("/salir");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const today = await shopToday(ctx);
  const period = resolvePeriod(today, await searchParams);
  const report = await barberReport(ctx, id, period.from, period.to).catch((error) => {
    if (error instanceof ShopError) notFound();
    throw error;
  });
  const range = period.from === period.to ? dayLabel(period.from) : `${dayLabel(period.from, "short")} al ${dayLabel(period.to, "short").toLowerCase()}`;
  return (
    <>
      <PageTitle title={report.name} detail={range} />
      <PeriodPicker basePath={`/reportes/barbero/${id}`} period={period} today={today} />
      <BarberPanel report={report} self={false} />
    </>
  );
}
