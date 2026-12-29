"use client";

import { SearchIcon } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { OptionSelect } from "@/components/app/option-select";
import type { Option } from "@/components/app/option-select";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";

/** Filters live in the address, so the server filters the whole table and the view can be linked to. */
function useParam(name: string) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const set = (value: string) => {
    const next = new URLSearchParams(params);
    if (value === "") {
      next.delete(name);
    } else {
      next.set(name, value);
    }
    next.delete("page");
    startTransition(() => {
      router.replace(next.size === 0 ? pathname : `${pathname}?${next}`, { scroll: false });
    });
  };
  return { value: params.get(name) ?? "", set, pending };
}

export function SearchFilter({ label }: { label: string }) {
  const { value, set, pending } = useParam("q");
  const [text, setText] = useState(value);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Waits for a pause in the typing before asking the server.
  const type = (next: string) => {
    setText(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => set(next.trim()), 300);
  };
  return (
    <InputGroup className="w-full sm:max-w-sm">
      <InputGroupAddon>{pending ? <Spinner /> : <SearchIcon />}</InputGroupAddon>
      <InputGroupInput
        aria-label={label}
        onChange={(event) => type(event.target.value)}
        placeholder={label}
        type="search"
        value={text}
      />
    </InputGroup>
  );
}

/** The first option is the default, and leaves the address clean. */
export function SelectFilter({
  name,
  label,
  options,
}: {
  name: string;
  label: string;
  options: ReadonlyArray<Option<string>>;
}) {
  const { value, set } = useParam(name);
  const fallback = options[0]?.value ?? "";
  return (
    <div className="flex w-full flex-col sm:w-56">
      <OptionSelect
        label={label}
        onChange={(next) => set(next === fallback ? "" : next)}
        options={options}
        value={options.some((option) => option.value === value) ? value : fallback}
      />
    </div>
  );
}
