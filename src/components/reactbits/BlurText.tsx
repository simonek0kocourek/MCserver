"use client";

export default function BlurText({
  text,
  className = "",
  delayStepMs = 55,
}: {
  text: string;
  className?: string;
  delayStepMs?: number;
}) {
  const words = text.split(" ");
  return (
    <span className={className} key={text}>
      {words.map((word, idx) => (
        <span
          key={`${word}-${idx}`}
          className="rb-blur-word"
          style={{ animationDelay: `${idx * delayStepMs}ms` }}
        >
          {word}
          {idx < words.length - 1 ? "\u00A0" : ""}
        </span>
      ))}
    </span>
  );
}
