import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { CalendarDays, Check, Clock3, List, Minus, Plus, Repeat2, Settings, StickyNote, Trash2 } from 'lucide-react';
import { createSchedule } from '../../shared/defaults';
import { formatChineseDate, formatLocalDate, isValidDate } from '../../shared/date';
import { occursOn, repeatLabel } from '../../shared/recurrence';
import type { AppData, ResizeEdge, ScheduleInput, ScheduleItem } from '../../shared/types';
import { BackgroundMedia } from '../components/BackgroundMedia';
import { GlassFilter } from '../components/GlassFilter';
import { ScheduleEditor } from '../components/ScheduleEditor';
import { buildGlassStyle, glassClassName } from '../lib/appearance';

const toInput = (schedule: ScheduleItem): ScheduleInput => ({ ...schedule });
const isCompletedOn = (schedule: ScheduleItem, date: string): boolean =>
  schedule.repeat !== 'none' ? Boolean(schedule.completedDates?.includes(date)) : schedule.completed;

function ResizeHandles({ noteId }: { noteId: string }) {
  const active = useRef(false);
  const frame = useRef<number | null>(null);
  const start = async (edge: ResizeEdge, event: PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    active.current = true;
    await window.shishi.resizeStart(noteId, edge);
  };
  const move = () => {
    if (!active.current || frame.current !== null) return;
    frame.current = requestAnimationFrame(() => {
      void window.shishi.resizeMove(noteId);
      frame.current = null;
    });
  };
  const end = () => {
    active.current = false;
    void window.shishi.resizeEnd(noteId);
  };
  const edges: ResizeEdge[] = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];
  return <>{edges.map((edge) => <div key={edge} className={`resize-handle resize-${edge}`} onPointerDown={(event) => void start(edge, event)} onPointerMove={move} onPointerUp={end} onPointerCancel={end} />)}</>;
}

export function NotePage({ noteId }: { noteId?: string }) {
  const [data, setData] = useState<AppData | null>(null);
  const [now, setNow] = useState(new Date());
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    window.shishi.getData().then(setData).catch((error) => setActionError(String(error)));
    const unsubscribe = window.shishi.onDataChanged(setData);
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => { unsubscribe(); clearInterval(timer); };
  }, []);

  const note = data?.notes.find((item) => item.id === noteId) ?? data?.notes[0];
  const today = formatLocalDate(now);
  const viewDate = note?.dateMode === 'fixed' && isValidDate(note.fixedDate) ? note.fixedDate : today;
  const displayDate = note?.dateMode === 'fixed' ? new Date(`${viewDate}T12:00:00`) : now;
  const schedules = useMemo(() => (data?.schedules ?? [])
    .filter((item) => occursOn(item, viewDate))
    .sort((a, b) => a.startTime.localeCompare(b.startTime) || Number(isCompletedOn(a, viewDate)) - Number(isCompletedOn(b, viewDate))), [data?.schedules, viewDate]);

  const saveSchedule = useCallback(async (input: ScheduleInput) => {
    await window.shishi.saveSchedule(input);
    setEditing(null);
    setActionError('');
  }, []);

  const toggleComplete = async (schedule: ScheduleItem) => {
    try {
      if (schedule.repeat !== 'none') {
        const dates = new Set(schedule.completedDates ?? []);
        if (dates.has(viewDate)) dates.delete(viewDate);
        else dates.add(viewDate);
        await window.shishi.saveSchedule({ ...schedule, completed: false, completedDates: [...dates] });
      } else {
        await window.shishi.saveSchedule({ ...schedule, completed: !schedule.completed });
      }
    } catch (error) {
      setActionError(String(error));
    }
  };

  const remove = async (schedule: ScheduleItem) => {
    if (!window.confirm(`删除日程“${schedule.title}”？`)) return;
    try {
      await window.shishi.deleteSchedule(schedule.id);
      if (editing === schedule.id) setEditing(null);
    } catch (error) {
      setActionError(String(error));
    }
  };

  const newSchedule = (): ScheduleInput => {
    const draft = createSchedule(viewDate, data?.settings.defaultReminderMinutes ?? 5);
    return { ...draft, id: undefined };
  };

  if (!data) {
    return <div className="note-loading"><StickyNote size={24} /><span>{actionError || '正在拾起今日时光…'}</span></div>;
  }
  if (!note) {
    return <div className="note-loading"><StickyNote size={24} /><span>便签不存在，请从托盘重新打开。</span></div>;
  }

  const completed = schedules.filter((item) => isCompletedOn(item, viewDate)).length;
  const style = buildGlassStyle(data.settings, 'note') as CSSProperties;

  return (
    <main className={`note-window ${glassClassName(data.settings, 'note')}`} style={style}>
      <GlassFilter strength={data.settings.noteGlass.refraction} />
      <BackgroundMedia setting={data.settings.noteBackground} className="note-background" />
      <div className="note-ambient" aria-hidden="true"><span /><span /><span /></div>
      <section className={`note-shell ${data.settings.noteBackground.type !== 'color' ? 'has-media' : ''}`}>
        <div className="glass-sheen" aria-hidden="true" />
        <div className="glass-grain" aria-hidden="true" />
        <header className="note-header drag-region">
          <div className="note-brand"><span className="brand-mark">拾</span><span>{note.dateMode === 'fixed' ? '拾时笺 · 定日笺' : '拾时笺'}</span></div>
          <div className="note-toolbar no-drag">
            <button className="icon-button" title="总览全部日程" aria-label="全部日程" onClick={() => void window.shishi.openOverview()}><List size={16} /></button>
            <button className="icon-button" title="便签与日期设置" aria-label="打开设置" onClick={() => void window.shishi.openSettings()}><Settings size={16} /></button>
            <button className="icon-button" title="隐藏便签（可从托盘恢复）" aria-label="隐藏便签" onClick={() => void window.shishi.hideNote(note.id)}><Minus size={17} /></button>
          </div>
        </header>

        <div className="note-date-row">
          <div><h1>{note.name}</h1><p><CalendarDays size={11} />{formatChineseDate(displayDate)}{note.dateMode === 'fixed' ? ' · 固定日期' : ''}</p></div>
          <span className="schedule-count">{schedules.length - completed}/{schedules.length}</span>
        </div>

        <div className="schedule-list">
          {schedules.length === 0 && editing !== 'new' && (
            <div className="empty-state"><span className="empty-line" /><p>此刻尚无安排</p><span>留一点空白，也很好。</span></div>
          )}
          {schedules.map((schedule) => (
            <article key={schedule.id} className={`schedule-item ${isCompletedOn(schedule, viewDate) ? 'is-completed' : ''}`}>
              {editing === schedule.id ? (
                <ScheduleEditor key={schedule.id} initial={toInput(schedule)} isNew={false} onSave={saveSchedule} onCancel={() => setEditing(null)} />
              ) : (
                <div className="schedule-row" onClick={() => setEditing(schedule.id)}>
                  <button className={`complete-button ${isCompletedOn(schedule, viewDate) ? 'checked' : ''}`} title={isCompletedOn(schedule, viewDate) ? '标记为未完成' : '标记为完成'} aria-label="切换完成状态" onClick={(event) => { event.stopPropagation(); void toggleComplete(schedule); }}><Check size={13} /></button>
                  <div className="schedule-content">
                    <div className="schedule-title">{schedule.title}{schedule.repeat !== 'none' && <Repeat2 size={12} className="repeat-icon" aria-label={repeatLabel(schedule)} />}</div>
                    <div className="schedule-meta"><Clock3 size={12} /><span>{schedule.startTime}{schedule.endTime ? ` — ${schedule.endTime}` : ''}</span>{schedule.repeat !== 'none' && <span className="repeat-label">{repeatLabel(schedule)}</span>}{schedule.reminderMinutes > 0 && <span className="reminder-label">提前 {schedule.reminderMinutes} 分钟</span>}</div>
                    {schedule.note && <p className="schedule-note">{schedule.note}</p>}
                  </div>
                  <button className="delete-button" title="删除日程" aria-label="删除日程" onClick={(event) => { event.stopPropagation(); void remove(schedule); }}><Trash2 size={14} /></button>
                </div>
              )}
            </article>
          ))}
          {editing === 'new' && <div className="new-editor-wrap"><ScheduleEditor key="new" initial={newSchedule()} isNew onSave={saveSchedule} onCancel={() => setEditing(null)} /></div>}
        </div>

        {actionError && <div className="note-error" role="alert">{actionError}</div>}
        <footer className="note-footer">
          <span>{completed > 0 ? `已完成 ${completed} 项` : '把时光，安放在纸上'}</span>
          <button className="add-button" onClick={() => setEditing(editing === 'new' ? null : 'new')} title="新增日程"><Plus size={17} /><span>新增日程</span></button>
        </footer>
        <ResizeHandles noteId={note.id} />
      </section>
    </main>
  );
}
