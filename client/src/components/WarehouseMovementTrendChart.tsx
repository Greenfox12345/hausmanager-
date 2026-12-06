import { useTranslation } from "react-i18next";
import { Bar, CartesianGrid, ComposedChart, Line, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { buildWarehouseStockTrend, hasWarehouseStockTrendData, type WarehouseTrendMovement } from "@/lib/warehouseMovementTrend";

type WarehouseMovementTrendChartProps = {
  movements: WarehouseTrendMovement[];
  locale: string;
  currentQuantity: string | number;
  unitId: number | null;
  unitLabel: string;
  labels: {
    noData: string;
    stock: string;
    inbound: string;
    outbound: string;
    transfer: string;
    correction: string;
  };
};

const chartConfig = {
  stock: { label: "Bestand", color: "#0ea5e9" },
  inbound: { label: "Einlagerung", color: "#10b981" },
  outbound: { label: "Entnahme", color: "#f43f5e" },
  transfer: { label: "Umlagerung", color: "#8b5cf6" },
  correction: { label: "Korrektur", color: "#f59e0b" },
} satisfies ChartConfig;

export function WarehouseMovementTrendChart({ movements, locale, currentQuantity, unitId, unitLabel, labels }: WarehouseMovementTrendChartProps) {
  const { t } = useTranslation("inventory");
  const data = buildWarehouseStockTrend(movements, currentQuantity, unitId, locale);
  const config = {
    stock: { ...chartConfig.stock, label: labels.stock },
    inbound: { ...chartConfig.inbound, label: labels.inbound },
    outbound: { ...chartConfig.outbound, label: labels.outbound },
    transfer: { ...chartConfig.transfer, label: labels.transfer },
    correction: { ...chartConfig.correction, label: labels.correction },
  } satisfies ChartConfig;

  if (!hasWarehouseStockTrendData(data)) {
    return <p className="rounded-lg border border-dashed py-8 text-center text-sm text-muted-foreground">{labels.noData}</p>;
  }

  const serializedSeries = data.map((day) => `${day.key}:${day.stock}|${day.inbound}|${day.outbound}|${day.transfer}|${day.correction}`).join(";");

  return (
    <div data-testid="warehouse-stock-trend" data-unit={unitLabel} data-current-stock={String(currentQuantity)}>
      <span className="sr-only" data-testid="warehouse-stock-trend-series">{serializedSeries}</span>
      <ChartContainer config={config} className="h-[280px] w-full">
        <ComposedChart accessibilityLayer data={data} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={26} />
          <YAxis tickLine={false} axisLine={false} width={42} tickFormatter={(value) => `${value} ${unitLabel}`} />
          <ChartTooltip content={<ChartTooltipContent labelFormatter={(value) => String(value)} formatter={(value) => `${value} ${unitLabel}`} />} />
          <Bar dataKey="inbound" stackId="stock-change" fill="var(--color-inbound)" name={labels.inbound} />
          <Bar dataKey="outbound" stackId="stock-change" fill="var(--color-outbound)" name={labels.outbound} />
          <Bar dataKey="correction" stackId="stock-change" fill="var(--color-correction)" name={labels.correction} />
          <Bar dataKey="transfer" fill="var(--color-transfer)" name={labels.transfer} radius={[3, 3, 0, 0]} />
          <Line type="monotone" dataKey="stock" stroke="var(--color-stock)" strokeWidth={2.5} dot={false} activeDot={{ r: 5 }} name={labels.stock} />
        </ComposedChart>
      </ChartContainer>
      <div data-testid="warehouse-stock-trend-legend" className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs text-muted-foreground" aria-label={t("warehouse.chartLegend")}>
        <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-sky-500" />{labels.stock}</span>
        <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-sm bg-emerald-500" />{labels.inbound}</span>
        <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-sm bg-rose-500" />{labels.outbound}</span>
        <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-sm bg-violet-500" />{labels.transfer}</span>
        <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-sm bg-amber-500" />{labels.correction}</span>
      </div>
    </div>
  );
}
