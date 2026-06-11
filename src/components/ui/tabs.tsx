import { cn } from "@/lib/utils";

interface TabsProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  items: Array<{ value: T; label: string }>;
}

export function Tabs<T extends string>({ value, onChange, items }: TabsProps<T>) {
  return (
    <div className="inline-flex rounded-2xl border border-white/10 bg-white/[0.06] p-1 backdrop-blur-xl">
      {items.map((item) => (
        <button
          key={item.value}
          onClick={() => onChange(item.value)}
          className={cn(
            "cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold transition",
            item.value === value
              ? "bg-[linear-gradient(180deg,rgba(125,211,252,0.95),rgba(56,189,248,0.86))] text-slate-950 shadow-[0_10px_25px_rgba(56,189,248,0.24)]"
              : "text-slate-300 hover:bg-white/[0.08]"
          )}
          type="button"
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
