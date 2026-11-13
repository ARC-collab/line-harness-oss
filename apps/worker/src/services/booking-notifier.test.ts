import { describe, expect, test } from 'vitest';
import { renderNotificationText } from './booking-notifier.js';

const ctx = {
  menuName: 'カット',
  staffName: '山田',
  startsAtJst: '2026-05-10 14:00',
  endsAtJst: '2026-05-10 15:00',
  hoursBefore: 2,
};

describe('renderNotificationText', () => {
  test('受付', () => {
    const text = renderNotificationText('requested', ctx);
    expect(text).toContain('シークレット個別セッションにお申込みいただき、ありがとうございます');
    expect(text).toContain('日時: 2026-05-10 14:00〜15:00');
    expect(text).toContain('スケジュール確認をしております');
    expect(text).toContain('返信をお待ちください🙇‍♂️');
  });
  test('承認', () => {
    const text = renderNotificationText('approved', ctx);
    expect(text).toContain('予約が確定しました');
    expect(text).toContain('変更・キャンセルはお店に直接ご連絡ください');
  });
  test('承認通知にGoogle Meet URLを含める', () => {
    const text = renderNotificationText('approved', {
      ...ctx,
      googleMeetUrl: 'https://meet.google.com/abc-defg-hij',
    });
    expect(text).toContain('Google Meet: https://meet.google.com/abc-defg-hij');
  });
  test('保存した通知テンプレートの変数を置換する', () => {
    const text = renderNotificationText('approved', {
      ...ctx,
      googleMeetUrl: 'https://meet.google.com/abc-defg-hij',
      confirmedWithMeetNotificationMessage: '【{menu_name}】 {staff_name} / {datetime} / {google_meet_url}',
    });
    expect(text).toBe('【カット】 山田 / 2026-05-10 14:00〜15:00 / https://meet.google.com/abc-defg-hij');
  });
  test('拒否', () => {
    expect(renderNotificationText('rejected', ctx)).toContain('お取りできませんでした');
  });
  test('期限切れ', () => {
    expect(renderNotificationText('expired', ctx)).toContain('期限切れ');
  });
  test('前日リマインダ', () => {
    expect(renderNotificationText('day_before', ctx)).toContain('明日のご予約');
  });
  test('当日 N 時間前', () => {
    const t = renderNotificationText('hours_before', ctx);
    expect(t).toContain('本日のご予約まであと 2 時間');
  });
});
