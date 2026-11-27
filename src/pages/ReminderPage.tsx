import { useEffect, useState, type CSSProperties } from 'react';
import { AlarmClock, BellRing, Check, Clock3 } from 'lucide-react';
import type { AppData, ReminderPayload } from '../../shared/types';
import { GlassFilter } from '../components/GlassFilter';
import { buildGlassStyle, glassClassName } from '../lib/appearance';

function playChime() {
  try {
    const context = new AudioContext();
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.12, context.currentTime + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.8);
    gain.connect(context.destination);
    [659.25, 783.99].forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      oscillator.connect(gain);
      oscillator.start(context.currentTime + index * 0.16);
      oscillator.stop(context.currentTime + 0.85);
    });
    setTimeout(() => void context.close(), 1000);
  } catch {
    // A blocked audio device must not prevent the reminder from appearing.
  }
}

export function ReminderPage() {
  const [payload, setPayload] = useState<ReminderPayload | null>(null);
  const [data, setData] = useState<AppData | null>(null);
  const [snoozeMinutes, setSnoozeMinutes] = useState(5);

  useEffect(() => {
    window.shishi.getCurrentReminder().then(setPayload);
    window.shishi.getData().then(setData);
    const unsubscribe = window.shishi.onReminderChanged(setPayload);
    const unsubscribeData = window.shishi.onDataChanged(setData);
    return () => { unsubscribe(); unsubscribeData(); };
  }, []);

  useEffect(() => {
    if (payload && data?.settings.soundEnabled) playChime();
  }, [payload?.key, data?.settings.soundEnabled]);

  if (!payload) return <div className="reminder-loading"><AlarmClock size={25} /></div>;
  const { schedule } = payload;
  const theme = data?.settings.themeColor ?? '#3f7b86';
  const style = (data ? buildGlassStyle(data.settings, 'note') : { '--theme': theme }) as CSSProperties;

  return (
    <main className={`reminder-window ${data ? glassClassName(data.settings, 'note') : ''}`} style={style}>
      {data && <GlassFilter strength={data.settings.noteGlass.refraction} />}
      <div className="reminder-ambient" aria-hidden="true"><span /><span /></div>
      <section className="reminder-card">
        <div className="glass-sheen" aria-hidden="true" />
        <div className="glass-grain" aria-hidden="true" />
        <div className="reminder-accent" />
        <header className="reminder-header"><div className="reminder-icon"><BellRing size={22} /></div><div><span>{payload.isTest ? '功能测试' : payload.isStartup ? '开机提醒' : '日程提醒'}</span><h1>{payload.isStartup ? '开机了，今天的安排在这里' : '时间到了，温柔提醒你'}</h1></div></header>
        <div className="reminder-body">
          <div className="reminder-time"><Clock3 size={15} />{schedule.startTime}{schedule.endTime ? ` — ${schedule.endTime}` : ''}</div>
          <h2>{schedule.title}</h2>
          {schedule.note ? <p>{schedule.note}</p> : <p className="no-note">没有附加备注</p>}
        </div>
        <footer className="reminder-footer">
          <div className="snooze-controls"><select aria-label="稍后提醒时间" value={snoozeMinutes} onChange={(event) => setSnoozeMinutes(Number(event.target.value))}><option value={5}>5 分钟</option><option value={10}>10 分钟</option><option value={15}>15 分钟</option><option value={30}>30 分钟</option></select><button type="button" className="button button-ghost" onClick={() => void window.shishi.snoozeReminder(payload.key, snoozeMinutes)}>稍后提醒</button></div>
          <button type="button" className="button button-primary acknowledge" autoFocus onClick={() => void window.shishi.dismissReminder(payload.key)}><Check size={16} />知道了</button>
        </footer>
      </section>
    </main>
  );
}
