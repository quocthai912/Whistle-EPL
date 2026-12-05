import { DatePicker } from 'antd';
import { createContext, forwardRef, useContext, useState, type InputHTMLAttributes } from 'react';
import vietnameseCalendar from 'antd/es/date-picker/locale/vi_VN';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import { dateFormat, dateTimeFormat, isLocalDateTime, parseDisplayDate } from './date-format';
import css from './DatePickers.module.css';

dayjs.extend(utc);

const minuteFormat = dateTimeFormat;
const secondFormat = `${minuteFormat}:ss`;
const millisecondFormat = `${secondFormat}.SSS`;
const InvalidDateText = createContext<string | undefined>(undefined);
const DateTextInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function DateTextInput(props, ref) {
    const invalidText = useContext(InvalidDateText);
    return <input {...props} ref={ref} value={invalidText ?? props.value} />;
  },
);

export function DateTimePicker({
  label,
  value,
  disabled,
  required,
  onChange,
}: {
  label: string;
  value: string;
  disabled?: boolean;
  required?: boolean;
  onChange: (value: string) => void;
}) {
  // Keep the calendar's last accepted value while the operator corrects raw invalid text.
  // Replacing it with null during typing makes the underlying picker erase that text on blur.
  const [accepted, setAccepted] = useState({
    supplied: value,
    valid: isLocalDateTime(value) ? value : '',
  });
  if (accepted.supplied !== value) {
    setAccepted({
      supplied: value,
      valid: isLocalDateTime(value) || value === '' ? value : accepted.valid,
    });
  }
  const calendarValue = isLocalDateTime(value) || value === '' ? value : accepted.valid;
  const dateTime = calendarValue ? dayjs.utc(calendarValue) : null;
  const displayFormat = dateTime?.millisecond()
    ? millisecondFormat
    : dateTime?.second()
      ? secondFormat
      : minuteFormat;

  return (
    <span
      className={css.dateTime}
      onChangeCapture={(event) => {
        if (!(event.target instanceof HTMLInputElement)) return;
        const text = event.target.value;
        const match = /^(\d{2}\/\d{2}\/\d{4}) (\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?)$/.exec(
          text.trim(),
        );
        const date = match ? parseDisplayDate(match[1]) : '';
        if (!date || !match) {
          onChange(text);
          return;
        }
        const [clock, fraction = ''] = match[2].split('.');
        const candidate = `${date}T${clock.length === 5 ? clock + ':00' : clock}.${fraction.padEnd(3, '0')}`;
        onChange(isLocalDateTime(candidate) ? candidate : text);
      }}
    >
      <InvalidDateText.Provider value={value && !isLocalDateTime(value) ? value : undefined}>
        <DatePicker
          components={{ input: DateTextInput }}
          aria-label={label}
          aria-required={required}
          locale={vietnameseCalendar}
          value={dateTime?.isValid() ? dateTime : null}
          placeholder={minuteFormat}
          disabled={disabled}
          style={{ width: '100%' }}
          showTime={{ format: 'HH:mm:ss' }}
          format={[displayFormat, minuteFormat, secondFormat, millisecondFormat]}
          preserveInvalidOnBlur
          onChange={(selected) => {
            const next = selected?.format('YYYY-MM-DDTHH:mm:ss.SSS') ?? '';
            if (next !== value) onChange(next);
          }}
        />
      </InvalidDateText.Provider>
    </span>
  );
}

export function DateOnlyPicker({
  id,
  label,
  initialDate,
  disabled,
  invalid,
  required,
  describedBy,
  className,
  onDateTextChange,
}: {
  id?: string;
  label?: string;
  initialDate?: string | null;
  disabled?: boolean;
  invalid?: boolean;
  required?: boolean;
  describedBy?: string;
  className?: string;
  onDateTextChange: (text: string) => void;
}) {
  return (
    <span
      onChangeCapture={(event) => {
        if (event.target instanceof HTMLInputElement) onDateTextChange(event.target.value);
      }}
    >
      <DatePicker
        id={id}
        className={className}
        style={{ width: '100%' }}
        defaultValue={
          initialDate && /^\d{4}-\d{2}-\d{2}$/.test(initialDate) ? dayjs(initialDate) : null
        }
        locale={vietnameseCalendar}
        format={dateFormat}
        placeholder={dateFormat}
        preserveInvalidOnBlur
        disabled={disabled}
        status={invalid ? 'error' : undefined}
        aria-invalid={invalid}
        aria-label={label}
        aria-required={required}
        aria-describedby={describedBy}
        onChange={(_date, text) => onDateTextChange(typeof text === 'string' ? text : '')}
      />
    </span>
  );
}
