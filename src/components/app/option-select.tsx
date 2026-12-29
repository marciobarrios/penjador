"use client";

import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";

export type Option<Value extends string> = { value: Value; label: string };

export function OptionSelect<Value extends string>({
  value,
  options,
  onChange,
  label,
  disabled = false,
}: {
  value: Value;
  options: ReadonlyArray<Option<Value>>;
  onChange: (value: Value) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <Select
      disabled={disabled}
      items={options}
      onValueChange={(next) => {
        if (next !== null) {
          onChange(next);
        }
      }}
      value={value}
    >
      <SelectTrigger aria-label={label} className="min-w-0">
        <SelectValue />
      </SelectTrigger>
      <SelectPopup>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectPopup>
    </Select>
  );
}
