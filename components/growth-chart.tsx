import { t } from "@/lib/i18n";

type Point = { x: number; y: number; label: string };
type Curve = { label: string; points: { x: number; y: number }[] };

const WIDTH = 720;
const HEIGHT = 420;
const MARGIN = { top: 16, right: 56, bottom: 44, left: 52 };

function niceTicks(min: number, max: number, target = 6): number[] {
  const span = max - min || 1;
  const raw = span / target;
  const magnitude = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 5, 10].map((m) => m * magnitude).find((s) => s >= raw) ?? raw;
  const ticks: number[] = [];
  for (
    let value = Math.ceil(min / step) * step;
    value <= max + step * 1e-9;
    value += step
  ) {
    ticks.push(Number(value.toFixed(6)));
  }
  return ticks;
}

/**
 * A growth chart as plain SVG: the child's measurements as one line with
 * dots, over grey reference curves labelled at their right end. Presentation
 * only; all numbers are computed by the page.
 */
export function GrowthChart({
  title,
  xLabel,
  yLabel,
  points,
  curves,
}: {
  title: string;
  xLabel: string;
  yLabel: string;
  points: Point[];
  curves: Curve[];
}) {
  // Show the measured range with some room, not the whole reference table.
  const xs = points.map((point) => point.x);
  const dataMin = Math.min(...xs);
  const dataMax = Math.max(...xs);
  const pad = Math.max((dataMax - dataMin) * 0.25, dataMax * 0.15, 1);
  let xMin = Math.max(0, dataMin - pad);
  let xMax = dataMax + pad;
  const curveXs = curves.flatMap((curve) => curve.points.map((point) => point.x));
  if (curveXs.length > 0) {
    xMin = Math.max(xMin, Math.min(...curveXs, dataMin));
    xMax = Math.min(xMax, Math.max(...curveXs, dataMax));
  }
  const visibleCurves = curves.map((curve) => ({
    ...curve,
    points: curve.points.filter((point) => point.x >= xMin && point.x <= xMax),
  }));
  const ys = [
    ...points.map((point) => point.y),
    ...visibleCurves.flatMap((curve) => curve.points.map((point) => point.y)),
  ];
  const ySpan = Math.max(...ys) - Math.min(...ys) || Math.max(...ys) * 0.2 || 1;
  const yMin = Math.max(0, Math.min(...ys) - ySpan * 0.1);
  const yMax = Math.max(...ys) + ySpan * 0.1;

  const plotW = WIDTH - MARGIN.left - MARGIN.right;
  const plotH = HEIGHT - MARGIN.top - MARGIN.bottom;
  const sx = (x: number) => MARGIN.left + ((x - xMin) / (xMax - xMin || 1)) * plotW;
  const sy = (y: number) =>
    MARGIN.top + plotH - ((y - yMin) / (yMax - yMin || 1)) * plotH;
  const path = (list: { x: number; y: number }[]) =>
    list
      .map(
        (p, index) =>
          `${index === 0 ? "M" : "L"}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`,
      )
      .join(" ");

  return (
    <figure className="flex flex-col gap-2">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={title}
        className="h-auto w-full rounded-lg border bg-card"
        data-testid="growth-chart"
      >
        {niceTicks(yMin, yMax).map((tick) => (
          <g key={`y${tick}`}>
            <line
              x1={MARGIN.left}
              x2={WIDTH - MARGIN.right}
              y1={sy(tick)}
              y2={sy(tick)}
              className="stroke-border"
              strokeWidth={1}
            />
            <text
              x={MARGIN.left - 8}
              y={sy(tick)}
              textAnchor="end"
              dominantBaseline="middle"
              className="fill-muted-foreground text-[12px]"
            >
              {tick}
            </text>
          </g>
        ))}
        {niceTicks(xMin, xMax, 8).map((tick) => (
          <text
            key={`x${tick}`}
            x={sx(tick)}
            y={HEIGHT - MARGIN.bottom + 18}
            textAnchor="middle"
            className="fill-muted-foreground text-[12px]"
          >
            {tick}
          </text>
        ))}
        <text
          x={MARGIN.left + plotW / 2}
          y={HEIGHT - 6}
          textAnchor="middle"
          className="fill-foreground text-[12px]"
        >
          {xLabel}
        </text>
        <text
          x={14}
          y={MARGIN.top + plotH / 2}
          textAnchor="middle"
          transform={`rotate(-90 14 ${MARGIN.top + plotH / 2})`}
          className="fill-foreground text-[12px]"
        >
          {yLabel}
        </text>

        {visibleCurves.map((curve) => {
          const last = curve.points[curve.points.length - 1];
          return curve.points.length > 1 && last ? (
            <g key={curve.label} data-testid="reference-curve">
              <path
                d={path(curve.points)}
                fill="none"
                className="stroke-muted-foreground/60"
                strokeWidth={curve.label === "0" ? 1.5 : 1}
                strokeDasharray={curve.label === "0" ? undefined : "4 3"}
              />
              <text
                x={sx(last.x) + 6}
                y={sy(last.y)}
                dominantBaseline="middle"
                className="fill-muted-foreground text-[11px]"
              >
                {curve.label}
              </text>
            </g>
          ) : null;
        })}

        {points.length > 1 ? (
          <path d={path(points)} fill="none" className="stroke-primary" strokeWidth={2} />
        ) : null}
        {points.map((point) => (
          <circle
            key={`${point.x}-${point.y}`}
            cx={sx(point.x)}
            cy={sy(point.y)}
            r={5}
            className="fill-primary stroke-card"
            strokeWidth={2}
          >
            <title>{point.label}</title>
          </circle>
        ))}
      </svg>
      <figcaption className="text-sm text-muted-foreground">
        {curves.length > 0 ? t("growth.captionCurves") : t("growth.captionNoCurves")}
      </figcaption>
    </figure>
  );
}
