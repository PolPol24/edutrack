import { Search } from "lucide-react";

export default function CatalogSearch({ label, placeholder, value, onChange }: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block w-full max-w-sm text-sm font-medium text-slate-700">
      {label}
      <span className="relative mt-1 block">
        <Search size={17} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
        <input type="search" value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder}
          className="block w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm font-normal focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100" />
      </span>
    </label>
  );
}
