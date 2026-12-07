export function Brand({ compact = false }) {
  return (
    <div className={`brand ${compact ? "brand-compact" : ""}`}>
      <img className="brand-logo" src="/logo-mark.png" alt="" aria-hidden="true" />
      {!compact && (
        <span className="brand-name">
          Do<span>Lean</span>
        </span>
      )}
    </div>
  );
}
