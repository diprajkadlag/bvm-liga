import { useLayoutEffect, useState } from 'react';

/**
 * On a phone a tab bar can be wider than the screen. This moves the bar so that the open tab is
 * visible. Returns the `ref` for the bar: it can also appear later, when the data is there.
 */
export function useTabInView(activeTab: string) {
  const [bar, setBar] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const tab = bar?.querySelector('[aria-selected="true"], [aria-pressed="true"]');
    if (!bar || !tab) return;
    const barBox = bar.getBoundingClientRect();
    const tabBox = tab.getBoundingClientRect();
    bar.scrollLeft += tabBox.left - barBox.left - (barBox.width - tabBox.width) / 2;
  }, [bar, activeTab]);
  return setBar;
}
