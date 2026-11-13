import { LineClient } from '@line-crm/line-sdk';

export type NotificationKind =
  | 'requested'
  | 'approved'
  | 'rejected'
  | 'expired'
  | 'day_before'
  | 'hours_before';

export interface NotificationContext {
  menuName: string;
  staffName: string;
  startsAtJst: string; // 例: "2026-05-10 14:00"
  endsAtJst?: string;
  hoursBefore: number;
  googleMeetUrl?: string | null;
  requestedNotificationMessage?: string | null;
  confirmedNotificationMessage?: string | null;
  confirmedWithMeetNotificationMessage?: string | null;
}

const DEFAULT_REQUESTED_NOTIFICATION = `この度は、シークレット個別セッションにお申込みいただき、ありがとうございます。\n日時: {datetime}\nスケジュール確認をしております。\n\n返信をお待ちください🙇‍♂️`;
const DEFAULT_CONFIRMED_NOTIFICATION = `予約が確定しました。\nメニュー: {menu_name}\n担当: {staff_name}\n日時: {datetime}\n\n変更・キャンセルはお店に直接ご連絡ください。`;
const DEFAULT_CONFIRMED_WITH_MEET_NOTIFICATION = `予約が確定しました。\nメニュー: {menu_name}\n担当: {staff_name}\n日時: {datetime}\nGoogle Meet: {google_meet_url}\n\n変更・キャンセルはお店に直接ご連絡ください。`;

function renderTemplate(template: string, ctx: NotificationContext): string {
  const datetime = `${ctx.startsAtJst}${ctx.endsAtJst ? `〜${ctx.endsAtJst.slice(11)}` : ''}`;
  return template
    .replaceAll('{menu_name}', ctx.menuName)
    .replaceAll('{staff_name}', ctx.staffName)
    .replaceAll('{starts_at}', ctx.startsAtJst)
    .replaceAll('{ends_at}', ctx.endsAtJst ?? '')
    .replaceAll('{datetime}', datetime)
    .replaceAll('{google_meet_url}', ctx.googleMeetUrl ?? '');
}

export function renderNotificationText(
  kind: NotificationKind,
  ctx: NotificationContext,
): string {
  const meet = ctx.googleMeetUrl ? `\nGoogle Meet: ${ctx.googleMeetUrl}` : '';
  const detail = `\nメニュー: ${ctx.menuName}\n担当: ${ctx.staffName}\n日時: ${ctx.startsAtJst}${meet}`;
  switch (kind) {
    case 'requested':
      return renderTemplate(ctx.requestedNotificationMessage || DEFAULT_REQUESTED_NOTIFICATION, ctx);
    case 'approved':
      return renderTemplate(
        ctx.googleMeetUrl
          ? (ctx.confirmedWithMeetNotificationMessage || DEFAULT_CONFIRMED_WITH_MEET_NOTIFICATION)
          : (ctx.confirmedNotificationMessage || DEFAULT_CONFIRMED_NOTIFICATION),
        ctx,
      );
    case 'rejected':
      return `申し訳ありません、ご希望の枠でお取りできませんでした。\n別の日時で再度お試しください。`;
    case 'expired':
      return `予約リクエストが 24 時間返信が無かったため、期限切れになりました。${detail}`;
    case 'day_before':
      return `明日のご予約のお知らせです。${detail}`;
    case 'hours_before':
      return `本日のご予約まであと ${ctx.hoursBefore} 時間です。${detail}`;
  }
}

export interface SendNotificationParams {
  channelAccessToken: string;
  toLineUserId: string;
  kind: NotificationKind;
  ctx: NotificationContext;
}

export async function sendBookingNotification(params: SendNotificationParams): Promise<void> {
  const text = renderNotificationText(params.kind, params.ctx);
  const client = new LineClient(params.channelAccessToken);
  await client.pushMessage(params.toLineUserId, [{ type: 'text', text }]);
}

export type BookingNotificationSender = (params: SendNotificationParams) => Promise<void>;
