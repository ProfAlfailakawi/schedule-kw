/**
 * بوابة «مستكشف المباني» الكسولة: هذا الملف وحده في حزمة الجدول. three.js والمستكشف
 * وأنماطه تُحمَّل عند أول فتح، ومعها ستارةٌ بلون الغسق.
 */
import React, { Suspense, lazy } from "react";
import type { BuildingExplorerProps } from "./BuildingExplorer";

const BuildingExplorer = lazy(() => import("./BuildingExplorer"));

export type { BuildingExplorerProps, ExplorerFocus } from "./BuildingExplorer";

export default function BuildingExplorerLazy(props: BuildingExplorerProps) {
  return (
    <Suspense fallback={
      <div className="bx-boot-veil" role="status" aria-busy="true" style={{ position: "fixed", inset: 0, zIndex: 1300, display: "grid", placeItems: "center", background: "linear-gradient(180deg,#2b3b45,#10201d 62%,#06120f)", color: "#e8dcc0" }}>
        <span>يجهّز المباني…</span>
      </div>
    }>
      <BuildingExplorer {...props} />
    </Suspense>
  );
}
