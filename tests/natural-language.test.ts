import { describe, expect, it } from 'vitest';
import { parseQuickSchedule } from '../shared/natural-language';

const now = new Date(2026, 10, 22, 10, 0, 0);
const parse = (sentence: string) => parseQuickSchedule(sentence, {
  now,
  defaultDate: '2026-11-22',
  defaultStartTime: '09:00',
  defaultReminderMinutes: 5,
});

describe('一句话日程解析', () => {
  it('识别明天下午的时间、提醒和标题', () => {
    const result = parse('明天下午3点半开会，提前10分钟提醒');
    expect(result).toMatchObject({
      date: '2026-11-23', startTime: '15:30', title: '开会', reminderMinutes: 10,
    });
    expect(result?.recognized).toMatchObject({ date: true, time: true, reminder: true });
  });

  it('识别今晚和中文时段', () => {
    expect(parse('今晚8点和团队聚餐')).toMatchObject({
      date: '2026-11-22', startTime: '20:00', title: '和团队聚餐',
    });
  });

  it('识别下周一和上午时间', () => {
    expect(parse('下周一上午9点交周报')).toMatchObject({
      date: '2026-11-23', startTime: '09:00', title: '交周报',
    });
  });

  it('识别具体日期、时间范围与备注', () => {
    expect(parse('12月1日下午2点到4点评审，备注：带原型图')).toMatchObject({
      date: '2026-12-01', startTime: '14:00', endTime: '16:00', title: '评审', note: '带原型图',
    });
  });

  it('识别每天重复', () => {
    expect(parse('每天9点喝水')).toMatchObject({
      date: '2026-11-22', startTime: '09:00', title: '喝水', repeat: 'daily',
    });
  });

  it('识别自定义星期和重复截止日期', () => {
    expect(parse('每周一三五早上7:30跑步，持续到12月31日')).toMatchObject({
      date: '2026-11-23', startTime: '07:30', title: '跑步', repeat: 'custom', repeatDays: [1, 3, 5], repeatUntil: '2026-12-31',
    });
  });

  it('工作日重复会从下一个工作日开始', () => {
    expect(parse('每个工作日下午6点打卡')).toMatchObject({
      date: '2026-11-23', startTime: '18:00', title: '打卡', repeat: 'weekdays',
    });
  });

  it('识别后天和中文数字时间', () => {
    expect(parse('后天中午十二点取快递')).toMatchObject({
      date: '2026-11-24', startTime: '12:00', title: '取快递',
    });
  });

  it('每周指定星期从最近一次发生日开始', () => {
    expect(parse('每周五晚上7点看电影')).toMatchObject({
      date: '2026-11-27', startTime: '19:00', title: '看电影', repeat: 'custom', repeatDays: [5],
    });
  });

  it('识别一刻钟和清理提醒措辞', () => {
    expect(parse('上午十点一刻提醒我开会')).toMatchObject({
      startTime: '10:15', title: '开会',
    });
  });

  it('识别前置提醒和后续日期', () => {
    expect(parse('提前半小时提醒 明天9点晨会')).toMatchObject({
      date: '2026-11-23', startTime: '09:00', title: '晨会', reminderMinutes: 30,
    });
  });

  it('识别跨时段并补全结束时间', () => {
    expect(parse('下午3点到5点开会')).toMatchObject({
      startTime: '15:00', endTime: '17:00', title: '开会',
    });
  });

  it('无日期时间时沿用新增表单的默认值', () => {
    expect(parse('写周报')).toMatchObject({
      date: '2026-11-22', startTime: '09:00', title: '写周报', reminderMinutes: 5,
    });
  });

  it('识别截图中的中文月份日期并清理提醒措辞', () => {
    expect(parse('十一月二十五号提醒我做改革开放史的课说作业')).toMatchObject({
      date: '2026-11-25', startTime: '09:00', title: '做改革开放史的课说作业', reminderMinutes: 5,
    });
    expect(parse('十一月二十五号提醒我做改革开放史的课说作业')?.recognized.date).toBe(true);
  });

  it('识别大写中文日期、时间和提醒', () => {
    expect(parse('壹拾贰月贰拾伍号上午拾点叁拾分提前拾分钟提醒我交作业')).toMatchObject({
      date: '2026-12-25', startTime: '10:30', title: '交作业', reminderMinutes: 10,
    });
  });

  it('识别全中文年份', () => {
    expect(parse('二零二六年十二月三十一号晚上八点跨年')).toMatchObject({
      date: '2026-12-31', startTime: '20:00', title: '跨年',
    });
  });

  it('识别大写星期数字', () => {
    expect(parse('星期贰下午三点开会')).toMatchObject({
      date: '2026-11-24', startTime: '15:00', title: '开会',
    });
  });

  it('识别廿五日缩写与中阿混写', () => {
    expect(parse('十一月廿五号交作业')).toMatchObject({
      date: '2026-11-25', title: '交作业',
    });
    expect(parse('十一月25号交作业')).toMatchObject({
      date: '2026-11-25', title: '交作业',
    });
    expect(parse('11月二十五号交作业')).toMatchObject({
      date: '2026-11-25', title: '交作业',
    });
  });

  it('空文本不产生日程', () => {
    expect(parse('   ')).toBeNull();
  });
});
