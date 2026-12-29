import type { ComponentChildren } from 'preact';
import { Search } from 'lucide-preact';

export function Rule({ children }: { children?: ComponentChildren }) {
  return <div class="rule">{children || <span>◆</span>}</div>;
}
export type SearchProps = { label: string; value: string; change: (v: string) => void };
export function SearchField({ label, value, change, class: cls }: SearchProps & { class: string }) {
  return (
    <label class={cls}>
      <Search />
      <input
        type="search"
        autoComplete="off"
        aria-label={label}
        placeholder={label}
        value={value}
        onInput={(e) => change(e.currentTarget.value)}
      />
    </label>
  );
}
export type EmptyProps = { title: string; children?: ComponentChildren };
export function EmptyList({ title, children, class: cls }: EmptyProps & { class: string }) {
  return (
    <div class={cls}>
      <Rule />
      <h3>{title}</h3>
      {children}
    </div>
  );
}
