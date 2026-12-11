"use client";

export default function ShinyText({
  text,
  className = "",
}: {
  text: string;
  className?: string;
}) {
  return <span className={`rb-shiny-text ${className}`}>{text}</span>;
}
