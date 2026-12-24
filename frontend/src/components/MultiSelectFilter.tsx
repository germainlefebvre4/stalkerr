import { useRef, useState } from 'react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { Check, ChevronDown, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useIsMobile } from '../hooks/useMediaQuery';

export interface MultiSelectOption {
  value: string;
  label: string;
  /** Number of titles behind the value, already formatted. */
  count?: string;
  /** Cannot be ticked; a ticked value can always be unticked. */
  disabled?: boolean;
}

interface MultiSelectFilterProps {
  id: string;
  caption: string;
  /** Shown when nothing is checked; also the menu entry that unchecks everything. */
  allLabel: string;
  countLabel: (count: number) => string;
  options: MultiSelectOption[];
  selected: readonly string[];
  onChange: (selected: string[]) => void;
}

function Box() {
  return (
    <span className="multi-select-box" aria-hidden="true">
      <DropdownMenu.ItemIndicator>
        <Check size={12} strokeWidth={3} />
      </DropdownMenu.ItemIndicator>
    </span>
  );
}

// A filter group holding any number of values: a menu of checkboxes that stays
// open while the user ticks, and one removable chip per ticked value beside it.
export function MultiSelectFilter({ id, caption, allLabel, countLabel, options, selected, onChange }: MultiSelectFilterProps) {
  const { t } = useTranslation('common');
  const triggerRef = useRef<HTMLButtonElement>(null);
  const valueId = `${id}-value`;
  const isMobile = useIsMobile();
  // The phone sheet grows upwards: a chip added under the menu button would push the
  // button, and the menu with it, away from the finger. There the chips wait for the close.
  const [heldChips, setHeldChips] = useState<readonly string[] | null>(null);
  const [open, setOpen] = useState(false);
  const touchedRef = useRef(false);
  const chips = (heldChips ?? selected).flatMap(value => options.filter(option => option.value === value));

  const setChecked = (value: string, checked: boolean) =>
    onChange(checked ? [...selected, value] : selected.filter(v => v !== value));

  const changeOpen = (next: boolean) => {
    setOpen(next);
    setHeldChips(next && isMobile ? selected : null);
  };

  // A tap outside closes the menu once it has ended. Closed as the finger lands, the menu
  // lets the click through to what is underneath, and "Reset" would clear the filters.
  const closeAfterTap = (event: CustomEvent<{ originalEvent: PointerEvent }>) => {
    if (event.detail.originalEvent.pointerType !== 'touch') return;
    event.preventDefault();
    const tap = new AbortController();
    const listen = (type: string, listener: () => void) =>
      document.addEventListener(type, listener, { capture: true, signal: tap.signal });
    listen('click', () => { tap.abort(); changeOpen(false); });
    // A swipe or a second touch is not that tap.
    listen('pointercancel', () => tap.abort());
    listen('pointerdown', () => tap.abort());
  };

  // A finger may be starting to scroll the sheet: the menu opens on the tap, not on contact.
  const holdForTap = (event: React.PointerEvent) => {
    touchedRef.current = event.pointerType === 'touch';
    if (touchedRef.current) event.preventDefault();
  };

  const openOnTap = () => {
    if (touchedRef.current) changeOpen(true);
    touchedRef.current = false;
  };

  // The menu stays open after a choice, so that several can be made in a row.
  const keepOpen = (event: Event) => event.preventDefault();

  return (
    <div className="filter-group multi-select" role="group" aria-labelledby={id}>
      <span className="filter-caption" id={id}>{caption}</span>
      <div className="filter-chips">
        <DropdownMenu.Root open={open} onOpenChange={changeOpen}>
          <DropdownMenu.Trigger
            ref={triggerRef}
            className="custom-select multi-select-trigger"
            aria-labelledby={`${id} ${valueId}`}
            onPointerDown={holdForTap}
            onClick={openOnTap}
          >
            <span id={valueId}>{selected.length === 0 ? allLabel : countLabel(selected.length)}</span>
            <ChevronDown size={14} aria-hidden="true" />
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              className="multi-select-menu"
              align="start"
              sideOffset={6}
              collisionPadding={12}
              onPointerDownOutside={closeAfterTap}
            >
              <DropdownMenu.CheckboxItem
                className="multi-select-option"
                checked={selected.length === 0}
                onCheckedChange={() => { if (selected.length > 0) onChange([]); }}
                onSelect={keepOpen}
                textValue={allLabel}
              >
                <Box />
                <span>{allLabel}</span>
              </DropdownMenu.CheckboxItem>
              <DropdownMenu.Separator className="multi-select-separator" />
              {options.map(option => (
                <DropdownMenu.CheckboxItem
                  key={option.value}
                  className="multi-select-option"
                  checked={selected.includes(option.value)}
                  disabled={option.disabled && !selected.includes(option.value)}
                  onCheckedChange={checked => setChecked(option.value, checked === true)}
                  onSelect={keepOpen}
                  textValue={option.label}
                >
                  <Box />
                  <span>{option.label}</span>
                  {option.count !== undefined && <span className="multi-select-count tabular">{option.count}</span>}
                </DropdownMenu.CheckboxItem>
              ))}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
        {chips.map(chip => (
          <button
            key={chip.value}
            type="button"
            className="filter-chip filter-chip--remove"
            // The removed chip leaves the page: focus moves to the menu button.
            onClick={() => { setChecked(chip.value, false); triggerRef.current?.focus(); }}
            aria-label={t('filterPanel.remove', { label: chip.label })}
          >
            {chip.label}
            <X size={14} aria-hidden="true" />
          </button>
        ))}
      </div>
    </div>
  );
}
