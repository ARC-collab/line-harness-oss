import {
  getCalendarConnectionById,
  getLatestNotionSyncedFormSubmissionByFriend,
  setFormSubmissionNotionPageId,
} from '@line-crm/db';
import type { Env } from '../index.js';
import { GoogleCalendarClient } from './google-calendar.js';
import { NotionClient } from './notion.js';

interface ConfirmedBookingRow {
  id: string;
  starts_at: string;
  ends_at: string;
  customer_note: string | null;
  external_event_id: string | null;
  external_calendar_id: string | null;
  google_meet_url: string | null;
  notion_page_id: string | null;
  menu_name: string;
  staff_name: string;
  friend_name: string | null;
  line_user_id: string;
  friend_id: string;
  calendar_connection_id: string | null;
  notion_sync_enabled: number;
  google_meet_enabled: number;
}

async function refreshGoogleAccessToken(
  env: Env['Bindings'],
  connection: Awaited<ReturnType<typeof getCalendarConnectionById>>,
): Promise<string | null> {
  if (!connection) return null;
  if (
    connection.refresh_token &&
    env.GOOGLE_OAUTH_CLIENT_ID &&
    env.GOOGLE_OAUTH_CLIENT_SECRET
  ) {
    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: env.GOOGLE_OAUTH_CLIENT_ID,
        client_secret: env.GOOGLE_OAUTH_CLIENT_SECRET,
        refresh_token: connection.refresh_token,
        grant_type: 'refresh_token',
      }),
    });
    const data = (await response.json().catch(() => ({}))) as {
      access_token?: string;
      error_description?: string;
    };
    if (!response.ok || !data.access_token) {
      throw new Error(`Google OAuth refresh failed: ${data.error_description ?? response.status}`);
    }
    await env.DB
      .prepare(
        `UPDATE google_calendar_connections
            SET access_token = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%f', 'now', '+9 hours')
          WHERE id = ?`,
      )
      .bind(data.access_token, connection.id)
      .run();
    return data.access_token;
  }
  return connection.access_token;
}

async function loadConfirmedBooking(
  db: D1Database,
  bookingId: string,
): Promise<ConfirmedBookingRow | null> {
  return db
    .prepare(
      `SELECT b.id, b.starts_at, b.ends_at, b.customer_note,
              b.external_event_id, b.external_calendar_id,
              b.google_meet_url, b.notion_page_id,
              m.name AS menu_name, m.calendar_connection_id,
              m.notion_sync_enabled, m.google_meet_enabled,
              s.display_name AS staff_name,
              b.friend_id, f.display_name AS friend_name, f.line_user_id
         FROM bookings b
         INNER JOIN menus m ON m.id = b.menu_id
         INNER JOIN staff s ON s.id = b.staff_id
         INNER JOIN friends f ON f.id = b.friend_id
        WHERE b.id = ? AND b.status = 'confirmed'`,
    )
    .bind(bookingId)
    .first<ConfirmedBookingRow>();
}

export async function processBookingConfirmationIntegrations(
  env: Env['Bindings'],
  bookingId: string,
): Promise<void> {
  const booking = await loadConfirmedBooking(env.DB, bookingId);
  if (!booking) return;

  let meetUrl = booking.google_meet_url;
  if (booking.google_meet_enabled && booking.calendar_connection_id) {
    try {
      const connection = await getCalendarConnectionById(env.DB, booking.calendar_connection_id);
      const accessToken = await refreshGoogleAccessToken(env, connection);
      if (!connection || !accessToken) {
        throw new Error('Google Calendar connection has no usable access token');
      }
      const calendar = new GoogleCalendarClient({
        calendarId: connection.calendar_id,
        accessToken,
      });
      if (booking.external_event_id) {
        if (!meetUrl) {
          const existing = await calendar.getEvent(booking.external_event_id);
          meetUrl = existing.meetUrl;
        }
      } else {
        const created = await calendar.createEvent({
          summary: `${booking.menu_name} - ${booking.friend_name ?? 'LINE申込者'}`,
          description: [
            `LINEユーザーID: ${booking.line_user_id}`,
            booking.customer_note ? `相談内容: ${booking.customer_note}` : '',
          ]
            .filter(Boolean)
            .join('\n'),
          start: booking.starts_at,
          end: booking.ends_at,
          createGoogleMeet: true,
        });
        meetUrl = created.meetUrl;
        await env.DB
          .prepare(
            `UPDATE bookings
                SET external_event_id = ?, external_calendar_id = ?, google_meet_url = ?,
                    updated_at = strftime('%Y-%m-%dT%H:%M:%f', 'now', '+9 hours')
              WHERE id = ?`,
          )
          .bind(created.eventId, connection.calendar_id, meetUrl, booking.id)
          .run();
      }
      if (meetUrl && meetUrl !== booking.google_meet_url) {
        await env.DB
          .prepare(
            `UPDATE bookings
                SET google_meet_url = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%f', 'now', '+9 hours')
              WHERE id = ?`,
          )
          .bind(meetUrl, booking.id)
          .run();
      }
    } catch (error) {
      console.error('booking Google Meet integration failed:', error);
    }
  }

  if (
    booking.notion_sync_enabled &&
    !booking.notion_page_id &&
    env.NOTION_API_TOKEN &&
    env.NOTION_DATA_SOURCE_ID
  ) {
    try {
      const notion = new NotionClient(env.NOTION_API_TOKEN, env.NOTION_DATA_SOURCE_ID);
      const input = {
        bookingId: booking.id,
        customerName: booking.friend_name ?? 'LINE申込者',
        lineUserId: booking.line_user_id,
        menuName: booking.menu_name,
        staffName: booking.staff_name,
        startsAt: booking.starts_at,
        endsAt: booking.ends_at,
        customerNote: booking.customer_note,
        googleMeetUrl: meetUrl,
      };
      const formSubmission = await getLatestNotionSyncedFormSubmissionByFriend(
        env.DB,
        booking.friend_id,
      );
      const formPageId = formSubmission
        ? (formSubmission.notion_page_id ?? await notion.findFormSubmissionPage(formSubmission.id))
        : null;
      if (formPageId && formSubmission && !formSubmission.notion_page_id) {
        await setFormSubmissionNotionPageId(env.DB, formSubmission.id, formPageId);
      }
      const page = formPageId
        ? (await notion.updateFormSubmissionWithBooking(formPageId, input), { pageId: formPageId })
        : await notion.createBooking(input);
      await env.DB
        .prepare(
          `UPDATE bookings
              SET notion_page_id = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%f', 'now', '+9 hours')
            WHERE id = ?`,
        )
        .bind(page.pageId, booking.id)
        .run();
    } catch (error) {
      console.error('booking Notion integration failed:', error);
    }
  }
}
