import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search } from 'lucide-react';

function extractOptions(children, out = []) {
  React.Children.forEach(children, (child) => {
    if (!child) return;
    if (Array.isArray(child)) {
      extractOptions(child, out);
      return;
    }
    if (React.isValidElement(child)) {
      if (child.type === 'option') {
        const rawVal = child.props.value !== undefined ? String(child.props.value) : extractText(child.props.children);
        out.push({
          value: rawVal,
          label: extractText(child.props.children),
          disabled: Boolean(child.props.disabled),
        });
      } else if (child.props?.children) {
        extractOptions(child.props.children, out);
      }
    }
  });
  return out;
}

function extractText(node) {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractText).join('');
  if (React.isValidElement(node) && node.props?.children) return extractText(node.props.children);
  return '';
}

export function Select({
  value,
  defaultValue,
  onChange,
  children,
  disabled = false,
  required = false,
  className = '',
  style,
  id,
  name,
  placeholder = 'Select...',
  searchable,
  'aria-label': ariaLabel,
}) {
  const options = useMemo(() => extractOptions(children), [children]);
  const isControlled = value !== undefined;
  const [internalVal, setInternalVal] = useState(defaultValue !== undefined ? String(defaultValue) : '');
  const currentValue = isControlled ? (value === null || value === undefined ? '' : String(value)) : internalVal;

  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [menuPos, setMenuPos] = useState({ top: 0, left: 0, width: 180, openUp: false });

  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const searchInputRef = useRef(null);

  const selectedOption = options.find((o) => o.value === currentValue) || null;
  const showSearch = searchable !== undefined ? searchable : options.length >= 8;

  const filteredOptions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.label.toLowerCase().includes(q));
  }, [options, search]);

  const updatePosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const estHeight = Math.min(options.length * 36 + (showSearch ? 48 : 12), 280);
    const spaceBelow = window.innerHeight - rect.bottom - 10;
    const spaceAbove = rect.top - 10;
    const openUp = spaceBelow < estHeight && spaceAbove > spaceBelow;
    const menuWidth = Math.max(rect.width, 160);
    const maxLeft = Math.max(8, window.innerWidth - menuWidth - 8);
    setMenuPos({
      top: openUp ? rect.top - 6 : rect.bottom + 6,
      left: Math.min(Math.max(8, rect.left), maxLeft),
      width: Math.min(menuWidth, window.innerWidth - 16),
      openUp,
    });
  };

  useLayoutEffect(() => {
    if (open) {
      updatePosition();
    }
  }, [open, options.length]);

  useEffect(() => {
    if (!open) return;
    setSearch('');
    const t = showSearch ? setTimeout(() => searchInputRef.current?.focus(), 0) : null;

    const onMouseDown = (e) => {
      if (triggerRef.current?.contains(e.target) || menuRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onScrollOrResize = (e) => {
      if (menuRef.current?.contains(e.target)) return;
      updatePosition();
    };

    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('scroll', onScrollOrResize, true);
    return () => {
      if (t) clearTimeout(t);
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('scroll', onScrollOrResize, true);
    };
  }, [open, showSearch]);

  const handleSelect = (opt) => {
    if (opt.disabled) return;
    if (!isControlled) setInternalVal(opt.value);
    setOpen(false);
    if (onChange) {
      onChange({ target: { value: opt.value, name: name || id || '' } });
    }
    triggerRef.current?.focus();
  };

  const displayLabel = selectedOption ? selectedOption.label : placeholder;
  const isPlaceholder = !selectedOption || (selectedOption.value === '' && options.length > 1);

  // Build wrapper class preserving width/flex sizing passed via style or className
  const triggerClass = `tf-select-trigger ${className ? className.replace(/\bselect\b/g, '').trim() : ''} ${open ? 'open' : ''} ${disabled ? 'disabled' : ''}`.trim();

  return (
    <div className="tf-select-wrap" style={style?.width || style?.flex || style?.minWidth || style?.maxWidth ? { width: style.width, flex: style.flex, minWidth: style.minWidth, maxWidth: style.maxWidth } : undefined}>
      {required && (
        <input
          type="text"
          tabIndex={-1}
          aria-hidden="true"
          value={currentValue}
          onChange={() => {}}
          required
          className="tf-select-native-proxy"
        />
      )}
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        className={triggerClass}
        style={style ? { ...style, width: '100%', minWidth: 0, maxWidth: 'none', flex: undefined } : undefined}
        onClick={() => !disabled && setOpen((v) => !v)}
      >
        <span className={`tf-select-value ${isPlaceholder ? 'placeholder' : ''}`}>
          {displayLabel}
        </span>
        <ChevronDown size={15} className={`tf-select-chevron ${open ? 'open' : ''}`} />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            className={`tf-select-menu ${menuPos.openUp ? 'open-up' : ''}`}
            role="listbox"
            style={{
              top: menuPos.top,
              left: menuPos.left,
              width: menuPos.width,
              transform: menuPos.openUp ? 'translateY(-100%)' : 'none',
            }}
          >
            {showSearch && (
              <div className="tf-select-search-wrap">
                <Search size={13} className="tf-select-search-icon" />
                <input
                  ref={searchInputRef}
                  type="text"
                  className="tf-select-search"
                  placeholder="Search..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            )}
            <div className="tf-select-list">
              {filteredOptions.length === 0 ? (
                <div className="tf-select-empty">No matches</div>
              ) : (
                filteredOptions.map((opt, idx) => {
                  const isSelected = opt.value === currentValue;
                  return (
                    <button
                      key={`${opt.value}-${idx}`}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      disabled={opt.disabled}
                      className={`tf-select-option ${isSelected ? 'selected' : ''}`}
                      onClick={() => handleSelect(opt)}
                    >
                      <span className="tf-select-option-label">{opt.label}</span>
                      {isSelected && <Check size={14} className="tf-select-check" />}
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
