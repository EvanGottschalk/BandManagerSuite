'use client';

import { useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { SelectField } from './SelectField';

export type KanbanColumn = { id: string; label: string; note?: string };

/**
 * Columns of cards. Cards can be dragged between columns (mouse) or moved with the select
 * under each card (keyboard, touch, screen readers). Used by the Gigs booking pipeline and,
 * later, Direct Promotion campaigns. The parent owns the data: `onMove` reports a move.
 */
export function KanbanBoard<T extends { id: string }>({
  columns,
  items,
  columnOf,
  renderCard,
  labelOf,
  moveLabel,
  emptyText,
  onMove,
  readOnly,
  label,
  scroll = false,
}: {
  columns: readonly KanbanColumn[];
  items: readonly T[];
  columnOf: (item: T) => string;
  renderCard: (item: T) => ReactNode;
  labelOf: (item: T) => string;
  moveLabel: (itemLabel: string) => string;
  emptyText: string;
  onMove: (itemId: string, column: string) => void;
  readOnly: boolean;
  label: string;
  scroll?: boolean; // Keep fixed-width columns that scroll sideways at every size (many columns)
}) {
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const options = columns.map((c) => ({ value: c.id, label: c.label }));

  return (
    <div
      role="region"
      aria-label={label}
      className={cn(
        '-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0',
        !scroll && 'lg:grid lg:snap-none lg:overflow-visible',
      )}
      style={scroll ? undefined : { gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }}
    >
      {columns.map((column) => {
        const cards = items.filter((i) => columnOf(i) === column.id);
        return (
          <section
            key={column.id}
            aria-label={column.label}
            onDragOver={(e) => {
              if (!dragging) return;
              e.preventDefault();
              setOver(column.id);
            }}
            onDragLeave={() => setOver((o) => (o === column.id ? null : o))}
            onDrop={(e) => {
              e.preventDefault();
              const id = e.dataTransfer.getData('text/plain') || dragging;
              setOver(null);
              setDragging(null);
              if (id && columnOf(items.find((i) => i.id === id)!) !== column.id) onMove(id, column.id);
            }}
            className={cn(
              'flex w-72 shrink-0 snap-start flex-col gap-2 rounded-card border border-line bg-surface p-3',
              !scroll && 'lg:w-auto',
              over === column.id && 'border-purple bg-purple-soft',
            )}
          >
            <header className="flex items-baseline justify-between gap-2 px-1">
              <h2 className="text-sm font-semibold">{column.label}</h2>
              <span className="text-xs text-fg-subtle tabular-nums">{cards.length}</span>
            </header>
            {column.note && <p className="px-1 text-xs text-fg-subtle">{column.note}</p>}
            <ul className="flex min-h-16 flex-col gap-2">
              {cards.length === 0 && <li className="px-1 py-2 text-xs text-fg-subtle">{emptyText}</li>}
              {cards.map((item) => (
                <li
                  key={item.id}
                  draggable={!readOnly}
                  onDragStart={(e) => {
                    e.dataTransfer.setData('text/plain', item.id);
                    e.dataTransfer.effectAllowed = 'move';
                    setDragging(item.id);
                  }}
                  onDragEnd={() => {
                    setDragging(null);
                    setOver(null);
                  }}
                  className={cn(
                    'flex flex-col gap-2 rounded-control border border-line bg-surface-raised p-3',
                    !readOnly && 'cursor-grab active:cursor-grabbing',
                    dragging === item.id && 'opacity-50',
                  )}
                >
                  {renderCard(item)}
                  {!readOnly && (
                    <SelectField
                      label={moveLabel(labelOf(item))}
                      hideLabel
                      options={options}
                      value={columnOf(item)}
                      onChange={(e) => onMove(item.id, e.target.value)}
                      className="[&_select]:h-9 [&_select]:text-xs"
                    />
                  )}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
