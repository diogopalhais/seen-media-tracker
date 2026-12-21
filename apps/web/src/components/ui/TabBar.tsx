import type { Icon } from '@phosphor-icons/react';
import { cn } from '../../lib/cn.js';

export interface TabDefinition {
  id: string;
  label: string;
  icon: Icon;
  rootPath: string;
}

export interface TabBarProps {
  tabs: TabDefinition[];
  activeId: string;
  onSelect: (tab: TabDefinition, reselect: boolean) => void;
}

/**
 * Floating glass pill on compact widths, with the active tab highlighted as an inner pill;
 * a leading sidebar from 768px. Reselecting the active tab pops it to its root.
 */
export function TabBar({ tabs, activeId, onSelect }: TabBarProps) {
  return (
    <nav
      aria-label="Main"
      className={cn(
        'glass absolute inset-x-5 z-40 rounded-full',
        'bottom-[var(--tab-bar-offset)]',
        // Tablet widths keep the floating bar at phone width, centred; the sidebar takes over at lg.
        'md:mx-auto md:max-w-md lg:mx-0 lg:max-w-none',
        'lg:static lg:inset-auto lg:h-full lg:w-64 lg:shrink-0 lg:rounded-none lg:border-0 lg:border-r lg:border-separator lg:bg-bg-grouped lg:shadow-none lg:[backdrop-filter:none] lg:safe-top',
      )}
    >
      <ul className="m-0 flex list-none p-1.5 lg:flex-col lg:gap-1 lg:p-3 lg:pt-6">
        {tabs.map((tab) => {
          const active = tab.id === activeId;
          const IconCmp = tab.icon;
          return (
            <li key={tab.id} className="flex-1 lg:flex-none">
              <button
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onSelect(tab, active)}
                className={cn(
                  'pressable flex h-12 w-full flex-col items-center justify-center gap-0.5 rounded-full lg:h-11 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-xl lg:px-3',
                  active ? 'bg-fill text-label' : 'text-label-secondary hover:text-label',
                )}
              >
                <IconCmp
                  weight={active ? 'fill' : 'regular'}
                  className="size-6"
                  aria-hidden="true"
                />
                <span
                  className={cn(
                    'text-caption2 lg:text-body',
                    active ? 'font-semibold' : 'font-medium lg:font-normal',
                  )}
                >
                  {tab.label}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
