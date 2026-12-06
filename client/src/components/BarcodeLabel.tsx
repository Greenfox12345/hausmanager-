import { useTranslation } from "react-i18next";
import JsBarcode from "jsbarcode";
import { useEffect, useRef } from "react";

type BarcodeLabelProps = {
  value: string;
  label?: string;
  compact?: boolean;
};

/** Renders an internal or external item code as a printable Code-128 SVG label. */
export function BarcodeLabel({ value, label, compact = false }: BarcodeLabelProps) {
  const { t } = useTranslation("inventory");
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (!svgRef.current || !value) return;
    try {
      JsBarcode(svgRef.current, value, {
        format: "CODE128",
        displayValue: !compact,
        fontSize: compact ? 0 : 12,
        height: compact ? 36 : 54,
        margin: compact ? 2 : 6,
        width: compact ? 1.4 : 1.8,
        lineColor: "#111827",
        background: "#ffffff",
      });
    } catch {
      svgRef.current.replaceChildren();
    }
  }, [compact, value]);

  return (
    <figure className="inline-flex flex-col gap-1 rounded-md border bg-white p-2 text-left shadow-sm">
      <svg ref={svgRef} aria-label={t("warehouse.barcodeAria", { code: value })} className="max-w-full" />
      {label && <figcaption className="max-w-[15rem] truncate text-xs font-medium text-slate-700">{label}</figcaption>}
    </figure>
  );
}
