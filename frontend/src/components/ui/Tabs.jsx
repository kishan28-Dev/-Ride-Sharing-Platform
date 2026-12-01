/**
 * Tabs (WAI-ARIA tablist: arrow keys move between tabs).
 *   <Tabs tabs={[{ value: 'upcoming', label: 'Upcoming', count: 2 }]} value={tab} onChange={setTab} />
 */
export default function Tabs({ tabs, value, onChange, className = '' }) {
  function onKeyDown(event, index) {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const next = (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    onChange(tabs[next].value);
    event.currentTarget.parentElement.children[next]?.focus();
  }

  return (
    <div role="tablist" className={`flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1 ${className}`}>
      {tabs.map((tab, i) => {
        const selected = tab.value === value;
        return (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.value)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
              selected ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
            {tab.count !== undefined && (
              <span className={`rounded-full px-1.5 text-xs ${selected ? 'bg-brand-100 text-brand-800' : 'bg-slate-200 text-slate-600'}`}>{tab.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
