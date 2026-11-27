import { useEffect, useMemo, useState, type CSSProperties, type KeyboardEvent, type MouseEvent } from 'react';
import {
  CalendarDays, Check, Clock3, ListChecks, Pencil, Plus, Repeat2,
  Search, Trash2, X,
} from 'lucide-react';
import { formatLocalDate } from '../../shared/date';
import { createSchedule } from '../../shared/defaults';
import { repeatLabel } from '../../shared/recurrence';
import type { AppData, ScheduleInput, ScheduleItem } from '../../shared/types';
import { BackgroundMedia } from '../components/BackgroundMedia';
import { GlassFilter } from '../components/GlassFilter';
import { ScheduleEditor } from '../components/ScheduleEditor';
import { buildGlassStyle, glassClassName } from '../lib/appearance';
import {
  filterOverviewSchedules, formatScheduleDate, getOverviewCounts, groupOverviewSchedules,
  isCompletedForOverview, type OverviewFilter,
} from '../lib/overview';

const FILTERS: Array<{ key: OverviewFilter; label: string }> = [
  { key: 'all', label: '全部' },
  { key: 'today', label: '今天' },
  { key: 'week', label: '未来 7 天' },
  { key: 'repeat', label: '重复日程' },
  { key: 'completed', label: '已完成' },
];

export function OverviewPage() {
  const [data, setData] = useState<AppData | null>(null);
  const [filter, setFilter] = useState<OverviewFilter>('all');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<ScheduleInput | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [error, setError] = useState('');
  const today = formatLocalDate(new Date());

  useEffect(() => {
    window.shishi.getData().then(setData).catch((reason) => setError(String(reason)));
    return window.shishi.onDataChanged(setData);
  }, []);

  useEffect(() => {
    if (!editing) return;
    const close = (event: globalThis.KeyboardEvent) => { if (event.key === 'Escape') setEditing(null); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [editing]);

  const counts = useMemo(() => getOverviewCounts(data?.schedules ?? [], today), [data?.schedules, today]);
  const filtered = useMemo(() => filterOverviewSchedules(data?.schedules ?? [], filter, today, query), [data?.schedules, filter, query, today]);
  const groups = useMemo(() => groupOverviewSchedules(filtered, filter, today), [filtered, filter, today]);

  if (!data) {
    return <div className="overview-loading"><ListChecks size={26} /><span>{error || '正在整理全部日程…'}</span></div>;
  }

  const style = buildGlassStyle(data.settings, 'settings') as CSSProperties;

  const openNew = () => {
    const draft = createSchedule(today, data.settings.defaultReminderMinutes);
    setEditing({ ...draft, id: undefined });
    setIsNew(true);
    setError('');
  };

  const openEdit = (schedule: ScheduleItem) => {
    setEditing({ ...schedule });
    setIsNew(false);
    setError('');
  };

  const save = async (input: ScheduleInput) => {
    try {
      await window.shishi.saveSchedule(input);
      setEditing(null);
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  };

  const toggleComplete = async (schedule: ScheduleItem, event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    try {
      const patch: ScheduleInput = { ...schedule };
      if (schedule.repeat === 'none') {
        patch.completed = !schedule.completed;
      } else {
        const dates = new Set(schedule.completedDates ?? []);
        if (dates.has(today)) dates.delete(today);
        else dates.add(today);
        patch.completedDates = [...dates].sort();
      }
      await window.shishi.saveSchedule(patch);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  };

  const remove = async (schedule: ScheduleItem, event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    if (!window.confirm(`删除日程“${schedule.title}”？`)) return;
    try {
      await window.shishi.deleteSchedule(schedule.id);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  };

  const openByKeyboard = (schedule: ScheduleItem, event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openEdit(schedule);
    }
  };

  return (
    <main className={`settings-window overview-window ${glassClassName(data.settings, 'settings')}`} style={style}>
      <GlassFilter strength={data.settings.settingsGlass.refraction} />
      <BackgroundMedia setting={data.settings.appBackground} className="settings-background" />
      <div className="settings-backdrop" />
      <div className="settings-ambient" aria-hidden="true"><span /><span /><span /></div>

      <div className="settings-content overview-content">
        <header className="settings-header overview-header">
          <div className="settings-title">
            <span className="brand-mark overview-brand-mark"><ListChecks size={15} /></span>
            <div><h1>全部日程</h1><p>所有便签共享的完整时间清单</p></div>
          </div>
          <div className="overview-header-actions">
            <span className="overview-today-pill"><CalendarDays size={13} />今天 {counts.today} 项</span>
            <button type="button" className="button button-primary" onClick={openNew}><Plus size={15} />新增日程</button>
          </div>
        </header>

        <div className="overview-layout">
          <aside className="overview-sidebar">
            <section className="settings-card overview-summary">
              <div><span>未来 7 天</span><strong>{counts.week}</strong></div>
              <div><span>重复日程</span><strong>{counts.repeating}</strong></div>
              <div><span>全部日程</span><strong>{counts.total}</strong></div>
            </section>
            <nav className="settings-card overview-filters" aria-label="筛选日程">
              {FILTERS.map((item) => (
                <button key={item.key} type="button" className={filter === item.key ? 'active' : ''} onClick={() => setFilter(item.key)}>
                  <span>{item.label}</span>
                  <b>{item.key === 'all' ? counts.total : item.key === 'today' ? counts.today : item.key === 'week' ? counts.week : item.key === 'repeat' ? counts.repeating : counts.completed}</b>
                </button>
              ))}
            </nav>
            <p className="overview-footnote">勾选只影响当前日期；重复日程不会误改其他日期的完成状态。</p>
          </aside>

          <section className="overview-main">
            <div className="overview-toolbar">
              <label className="overview-search"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索标题、备注或时间…" /></label>
              <span>{filtered.length} 条结果</span>
            </div>
            {error && <p className="overview-error" role="alert">{error}</p>}
            <div className="overview-scroll">
              {groups.length === 0 ? (
                <div className="overview-empty"><ListChecks size={30} /><h2>没有匹配的日程</h2><p>{query ? '换个关键词，或切换到其他筛选。' : '这个范围里还没有安排。'}</p></div>
              ) : groups.map((group) => (
                <section key={group.key} className={`overview-group tone-${group.tone}`}>
                  <div className="overview-group-head"><h2>{group.label}</h2><span>{group.note}</span></div>
                  <div className="overview-items">
                    {group.items.map((schedule) => {
                      const done = isCompletedForOverview(schedule, today);
                      return (
                        <article
                          key={schedule.id}
                          className={`overview-item ${done ? 'is-completed' : ''}`}
                          role="button"
                          tabIndex={0}
                          onClick={() => openEdit(schedule)}
                          onKeyDown={(event) => openByKeyboard(schedule, event)}
                        >
                          <button type="button" className={`overview-check ${done ? 'checked' : ''}`} title={done ? '标记为未完成' : '标记为完成'} aria-label="切换完成状态" onClick={(event) => void toggleComplete(schedule, event)}><Check size={13} /></button>
                          <div className="overview-time"><strong>{schedule.startTime}</strong><span>{schedule.endTime || '—'}</span></div>
                          <div className="overview-item-body">
                            <div className="overview-item-title">{schedule.title}{schedule.repeat !== 'none' && <Repeat2 size={12} />}</div>
                            <div className="overview-item-meta">
                              <span><CalendarDays size={11} />{formatScheduleDate(schedule.date)}</span>
                              {schedule.repeat !== 'none' && <span>{repeatLabel(schedule)}</span>}
                              {schedule.reminderMinutes > 0 && <span><Clock3 size={11} />提前 {schedule.reminderMinutes} 分钟</span>}
                            </div>
                            {schedule.note && <p>{schedule.note}</p>}
                          </div>
                          <div className="overview-item-actions">
                            <button type="button" title="编辑日程" aria-label="编辑日程" onClick={(event) => { event.stopPropagation(); openEdit(schedule); }}><Pencil size={14} /></button>
                            <button type="button" className="danger" title="删除日程" aria-label="删除日程" onClick={(event) => void remove(schedule, event)}><Trash2 size={14} /></button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          </section>
        </div>
      </div>

      {editing && (
        <div className="overview-modal-backdrop">
          <section className="overview-modal" role="dialog" aria-modal="true" aria-label={isNew ? '新增日程' : '编辑日程'}>
            <header><div><span>{isNew ? '新增日程' : '编辑日程'}</span><h2>{isNew ? '把新安排放进总览' : editing.title || '未命名日程'}</h2></div><button type="button" className="icon-button" title="关闭" aria-label="关闭" onMouseDown={(event) => event.preventDefault()} onClick={() => setEditing(null)}><X size={16} /></button></header>
            <ScheduleEditor initial={editing} isNew={isNew} onSave={save} onCancel={() => setEditing(null)} />
          </section>
        </div>
      )}
    </main>
  );
}
