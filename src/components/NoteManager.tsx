import { useEffect, useState } from 'react';
import { CalendarClock, Eye, EyeOff, Plus, Trash2 } from 'lucide-react';
import { formatLocalDate } from '../../shared/date';
import { occursOn } from '../../shared/recurrence';
import type { AppData, NoteConfig } from '../../shared/types';

function NoteNameInput({ note, onRename }: { note: NoteConfig; onRename: (name: string) => void }) {
  const [value, setValue] = useState(note.name);
  useEffect(() => setValue(note.name), [note.name]);
  const commit = () => {
    const name = value.trim();
    if (name && name !== note.name) onRename(name);
    else setValue(note.name);
  };
  return (
    <input
      className="note-name-input"
      value={value}
      maxLength={30}
      aria-label="便签名称"
      onChange={(event) => setValue(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }}
    />
  );
}

export function NoteManager({ data, onCreate, onUpdate, onShow, onDelete }: {
  data: AppData;
  onCreate: () => Promise<void>;
  onUpdate: (id: string, patch: Partial<NoteConfig>) => Promise<void>;
  onShow: (id: string, visible: boolean) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const today = formatLocalDate(new Date());
  const remove = async (note: NoteConfig) => {
    if (!window.confirm(`删除便签“${note.name}”？日程数据不会被删除。`)) return;
    await onDelete(note.id);
  };

  return (
    <section className="settings-card note-manager">
      <div className="card-heading">
        <div><h2>多便签</h2><p>每个便签可独立摆放、显示今日或固定某一天</p></div>
        <button type="button" className="button button-primary small-button" disabled={data.notes.length >= 12} onClick={() => void onCreate()}><Plus size={14} />新建便签</button>
      </div>
      <div className="note-list">
        {data.notes.map((note) => {
          const date = note.dateMode === 'fixed' ? note.fixedDate : today;
          const count = data.schedules.filter((item) => occursOn(item, date)).length;
          return (
            <div className={`managed-note ${note.visible ? '' : 'is-hidden'}`} key={note.id}>
              <div className="managed-note-top">
                <NoteNameInput note={note} onRename={(name) => void onUpdate(note.id, { name })} />
                <button type="button" className="icon-button" title={note.visible ? '隐藏便签' : '显示便签'} onClick={() => void onShow(note.id, !note.visible)}>{note.visible ? <Eye size={15} /> : <EyeOff size={15} />}</button>
                <button type="button" className="icon-button danger-icon" title="删除便签" disabled={data.notes.length <= 1} onClick={() => void remove(note)}><Trash2 size={14} /></button>
              </div>
              <div className="managed-note-controls">
                <CalendarClock size={13} />
                <select value={note.dateMode} onChange={(event) => {
                  const dateMode = event.target.value === 'fixed' ? 'fixed' : 'today';
                  void onUpdate(note.id, { dateMode, fixedDate: note.fixedDate || today });
                }}><option value="today">每天显示今日</option><option value="fixed">固定日期</option></select>
                {note.dateMode === 'fixed' && <input type="date" value={note.fixedDate || today} onChange={(event) => void onUpdate(note.id, { fixedDate: event.target.value })} />}
                <span className="managed-note-count">{count} 项</span>
              </div>
            </div>
          );
        })}
      </div>
      <p className="note-manager-hint">日程由所有便签共享；隐藏便签不会删除内容。也可从托盘菜单快速切换。</p>
    </section>
  );
}
