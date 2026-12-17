export default function RouteLoading({ label = "Loading Flovexa…" }: { label?: string }) {
  return (
    <div
      style={{
        minHeight: "65vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: "14px",
        padding: "32px 16px",
        background: "var(--bg, #f7f4ee)",
        color: "var(--ink, #1f1a14)",
      }}
      role="status"
      aria-live="polite"
    >
      <div
        style={{
          fontSize: "13px",
          fontWeight: 700,
          letterSpacing: "0.28em",
          color: "#1f1a14",
        }}
      >
        FLOVEXA<span style={{ color: "#aa8050", marginLeft: "6px" }}>PERFUMES</span>
      </div>
      <div
        style={{
          width: "140px",
          height: "2px",
          background: "#e6dfd3",
          borderRadius: "2px",
          overflow: "hidden",
          position: "relative",
        }}
      >
        <div
          style={{
            width: "45%",
            height: "100%",
            background: "#aa8050",
            borderRadius: "2px",
            animation: "flovexaPulseBar 1s ease-in-out infinite alternate",
          }}
        />
      </div>
      <span style={{ fontSize: "12px", color: "#776d61" }}>{label}</span>
      <style>{`@keyframes flovexaPulseBar { from { transform: translateX(0); } to { transform: translateX(120%); } }`}</style>
    </div>
  );
}
