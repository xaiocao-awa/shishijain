import { useMemo, useRef, useState, type FocusEvent, type FormEvent, type KeyboardEvent } from 'react';
import { Sparkles } from 'lucide-react';
import { formatChineseDate, parseLocalDateTime } from '../../shared/date';
import { parseQuickSchedule } from '../../shared/natural-language';
import { repeatLabel, WEEKDAY_LABELS } from '../../shared/recurrence';
import type { RepeatRule, ScheduleInput } from '../../shared/types';

interface ScheduleEditorProps {
  initial: ScheduleInput;
  isNew: boolean;
  onSave: (input: ScheduleInput) => Promise<void>;
  onCancel: () => void;
}

export function ScheduleEditor({ initial, isNew, onSave, onCancel }: ScheduleEditorProps) {
  const [form, setForm] = useState<ScheduleInput>(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [quickText, setQuickText] = useState('');
  const [quickApplied, setQuickApplied] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const update = <K extends keyof ScheduleInput>(key: K, value: ScheduleInput[K]) => setForm((current) => ({ ...current, [key]: value }));
  const quickPreview = useMemo(() => isNew ? parseQuickSchedule(quickText, {
    defaultDate: form.date,
    defaultStartTime: form.startTime,
    defaultReminderMinutes: initial.reminderMinutes,
  }) : null, [form.date, form.startTime, initial.reminderMinutes, isNew, quickText]);

  const applyQuickText = () => {
    if (!quickPreview) return;
    setForm((current) => ({
      ...current,
      date: quickPreview.date,
      startTime: quickPreview.startTime,
      endTime: quickPreview.endTime ?? '',
      title: quickPreview.title,
      note: quickPreview.note,
      repeat: quickPreview.repeat,
      repeatDays: quickPreview.repeatDays,
      repeatUntil: quickPreview.repeatUntil,
      reminderMinutes: quickPreview.reminderMinutes,
    }));
    setError('');
    setQuickApplied(true);
    requestAnimationFrame(() => titleRef.current?.focus());
  };

  const quickKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    event.stopPropagation();
    applyQuickText();
  };
  const selectRepeat = (repeat: RepeatRule) => {
    setForm((current) => ({
      ...current,
      repeat,
      repeatDays: repeat === 'custom' && !current.repeatDays?.length ? [1, 2, 3, 4, 5] : current.repeatDays,
    }));
  };
  const toggleDay = (day: number) => {
    setForm((current) => {
      const days = new Set(current.repeatDays ?? []);
      if (days.has(day)) days.delete(day);
      else days.add(day);
      return { ...current, repeatDays: [...days].sort() };
    });
  };

  const save = async () => {
    if (!form.title.trim()) {
      setError('请填写日程标题');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSave(form);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
      setSaving(false);
    }
  };

  const handleBlur = (event: FocusEvent<HTMLFormElement>) => {
    if (saving || event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    if (form.title.trim()) void save();
    else if (isNew) onCancel();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void save();
  };

  const quickDate = quickPreview ? formatChineseDate(parseLocalDateTime(quickPreview.date, '00:00')).replace(' · ', ' ') : '';
  const quickRepeat = quickPreview && quickPreview.repeat !== 'none'
    ? repeatLabel({ repeat: quickPreview.repeat, repeatDays: quickPreview.repeatDays, repeatUntil: quickPreview.repeatUntil })
    : '';

  return (
    <form className="schedule-editor" onSubmit={submit} onBlur={handleBlur}>
      {isNew && (
        <div className={`quick-add ${quickApplied ? 'is-applied' : ''}`}>
          <div className="quick-add-head">
            <span className="quick-add-icon"><Sparkles size={13} /></span>
            <strong>一句话新增</strong>
            <small>按回车自动填入</small>
          </div>
          <div className="quick-add-row">
            <input
              value={quickText}
              onChange={(event) => { setQuickText(event.target.value); setQuickApplied(false); }}
              onKeyDown={quickKeyDown}
              placeholder="例：明天下午3点开会，提前10分钟提醒"
              maxLength={300}
              autoFocus
              aria-label="一句话描述日程"
            />
            <button type="button" className="quick-generate" disabled={!quickPreview} onClick={applyQuickText}><Sparkles size={12} />生成</button>
          </div>
          {quickText.trim() && quickPreview && (
            <div className="quick-result" aria-live="polite">
              <div className="quick-result-title">{quickPreview.title || <em>还没识别出标题，可继续补充</em>}</div>
              <div className="quick-chips">
                <span className={quickPreview.recognized.date ? 'recognized' : ''}>{quickDate}</span>
                <span className={quickPreview.recognized.time ? 'recognized' : ''}>{quickPreview.startTime}{quickPreview.endTime ? `–${quickPreview.endTime}` : ''}</span>
                {quickRepeat && <span className="recognized">{quickRepeat}</span>}
                <span className={quickPreview.recognized.reminder ? 'recognized' : ''}>{quickPreview.reminderMinutes > 0 ? `提前${quickPreview.reminderMinutes}分钟` : '开始时提醒'}</span>
                {quickPreview.note && <span className="recognized">备注</span>}
              </div>
              <p>{quickApplied ? '已填入下方表单，可继续修改后保存' : quickPreview.recognized.date || quickPreview.recognized.time || quickPreview.recognized.repeat ? '识别完成，按回车或点击“生成”填入' : '未识别到日期或时间，将使用当前表单设置'}</p>
            </div>
          )}
        </div>
      )}
      <div className="editor-topline">
        <input
          ref={titleRef}
          className="editor-title"
          value={form.title}
          onChange={(event) => update('title', event.target.value)}
          placeholder="要做什么？"
          maxLength={200}
          autoFocus={!isNew}
          aria-label="日程标题"
        />
      </div>
      <div className="editor-grid">
        <label>日期<input type="date" value={form.date} onChange={(event) => update('date', event.target.value)} /></label>
        <label>重复<select value={form.repeat} onChange={(event) => selectRepeat(event.target.value as RepeatRule)}><option value="none">不重复</option><option value="daily">每天</option><option value="weekdays">工作日</option><option value="custom">自定义星期</option></select></label>
        <label>开始<input type="time" value={form.startTime} onChange={(event) => update('startTime', event.target.value)} /></label>
        <label>结束<input type="time" value={form.endTime ?? ''} onChange={(event) => update('endTime', event.target.value)} /></label>
      </div>
      {form.repeat !== 'none' && (
        <div className="repeat-options">
          {form.repeat === 'custom' && (
            <div className="weekday-picker" aria-label="选择重复星期">
              {WEEKDAY_LABELS.map((label, day) => (
                <button key={label} type="button" className={(form.repeatDays ?? []).includes(day) ? 'active' : ''} onClick={() => toggleDay(day)}>{label.slice(1)}</button>
              ))}
            </div>
          )}
          <label className="repeat-until">重复截止日期（可选）<input type="date" min={form.date} value={form.repeatUntil ?? ''} onChange={(event) => update('repeatUntil', event.target.value)} /></label>
        </div>
      )}
      <label className="editor-field">备注<textarea value={form.note} onChange={(event) => update('note', event.target.value)} placeholder="补充地点、准备事项……" rows={2} maxLength={5000} /></label>
      <label className="editor-field">提醒
        <select value={form.reminderMinutes} onChange={(event) => update('reminderMinutes', Number(event.target.value))}>
          <option value={0}>开始时</option><option value={5}>提前 5 分钟</option><option value={10}>提前 10 分钟</option><option value={15}>提前 15 分钟</option><option value={30}>提前 30 分钟</option><option value={60}>提前 1 小时</option>
        </select>
      </label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="editor-actions">
        <span className="autosave-hint">失焦自动保存</span>
        <button type="button" className="button button-ghost" onClick={onCancel}>取消</button>
        <button type="submit" className="button button-primary" disabled={saving}>{saving ? '保存中' : '保存'}</button>
      </div>
    </form>
  );
}
