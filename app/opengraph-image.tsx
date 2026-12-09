import { ImageResponse } from "next/og";

export const alt = "ScopeDesk — Client Proposals, Scope-Creep Shield & Approval Portals";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          background: "linear-gradient(135deg, #09090b 0%, #18181b 55%, #1e1b4b 100%)",
          color: "#ffffff",
          fontFamily: "system-ui, -apple-system, sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          <div
            style={{
              width: "44px",
              height: "44px",
              borderRadius: "12px",
              background: "#4f46e5",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "24px",
              fontWeight: 700,
            }}
          >
            S
          </div>
          <span style={{ fontSize: "28px", fontWeight: 700, letterSpacing: "-0.02em" }}>
            ScopeDesk
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "20px", maxWidth: "960px" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              alignSelf: "flex-start",
              padding: "8px 16px",
              borderRadius: "999px",
              border: "1px solid rgba(129, 140, 248, 0.35)",
              background: "rgba(79, 70, 229, 0.18)",
              color: "#c7d2fe",
              fontSize: "18px",
              fontWeight: 600,
            }}
          >
            Proposals &middot; Scope-Creep Shield &middot; Audit-Grade Approvals
          </div>

          <div
            style={{
              fontSize: "60px",
              fontWeight: 700,
              lineHeight: 1.08,
              letterSpacing: "-0.03em",
            }}
          >
            Stop scope creep before it starts.
          </div>

          <div
            style={{
              fontSize: "26px",
              lineHeight: 1.4,
              color: "#d4d4d8",
            }}
          >
            Send clear deliverables and exclusions, lock terms with a client signature, and
            monetize extra requests with priced change orders.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "1px solid rgba(255, 255, 255, 0.14)",
            paddingTop: "24px",
            fontSize: "20px",
            color: "#a1a1aa",
          }}
        >
          <span>No-login client portal</span>
          <span>SHA-256 signature certificate</span>
          <span>Free &amp; Pro plans</span>
        </div>
      </div>
    ),
    {
      ...size,
    },
  );
}
