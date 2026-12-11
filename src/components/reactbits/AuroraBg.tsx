"use client";

export default function AuroraBg({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
    >
      <div
        className="rb-aurora absolute -top-40 left-1/4 h-[460px] w-[580px] rounded-full opacity-[0.14] blur-[110px]"
        style={{
          background:
            "radial-gradient(circle, #1BD96A 0%, rgba(27,217,106,0.2) 50%, transparent 75%)",
        }}
      />
      <div
        className="rb-aurora absolute -bottom-36 right-1/4 h-[380px] w-[480px] rounded-full opacity-[0.09] blur-[110px]"
        style={{
          animationDelay: "-6s",
          background:
            "radial-gradient(circle, #38BDF8 0%, rgba(56,189,248,0.15) 55%, transparent 75%)",
        }}
      />
    </div>
  );
}
