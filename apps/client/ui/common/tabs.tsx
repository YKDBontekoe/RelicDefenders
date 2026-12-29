type Choices = {
  tabs: string[];
  value: number;
  onChange: (idx: number) => void;
};

/** Keep the active choice available to touch and the controller as a normal button. */
export function TabButtons({ tabs, value, onChange }: Choices) {
  return (
    <>
      {tabs.map((label, i) => (
        <button type="button" aria-pressed={i === value} onClick={() => onChange(i)}>
          {label}
        </button>
      ))}
    </>
  );
}
export function Tabs(props: Choices) {
  return (
    <div class="tabs">
      <TabButtons {...props} />
    </div>
  );
}
