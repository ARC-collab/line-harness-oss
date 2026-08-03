import { afterEach, describe, expect, test, vi } from 'vitest';
import { GoogleCalendarClient } from './google-calendar.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('GoogleCalendarClient.createEvent', () => {
  test('requests and returns a unique Google Meet URL', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          id: 'event-1',
          hangoutLink: 'https://meet.google.com/abc-defg-hij',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const client = new GoogleCalendarClient({ calendarId: 'primary', accessToken: 'token' });
    const result = await client.createEvent({
      summary: '個別相談',
      start: '2026-08-10T01:00:00.000Z',
      end: '2026-08-10T02:00:00.000Z',
      createGoogleMeet: true,
    });

    expect(result).toEqual({
      eventId: 'event-1',
      meetUrl: 'https://meet.google.com/abc-defg-hij',
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('conferenceDataVersion=1');
    const body = JSON.parse(String(init.body));
    expect(body.conferenceData.createRequest.conferenceSolutionKey.type).toBe('hangoutsMeet');
    expect(body.conferenceData.createRequest.requestId).toEqual(expect.any(String));
  });

  test('does not request a conference unless enabled', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: 'event-2' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const client = new GoogleCalendarClient({ calendarId: 'primary', accessToken: 'token' });
    const result = await client.createEvent({
      summary: '通常予約',
      start: '2026-08-10T01:00:00.000Z',
      end: '2026-08-10T02:00:00.000Z',
    });

    expect(result).toEqual({ eventId: 'event-2', meetUrl: null });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).not.toContain('conferenceDataVersion');
    expect(JSON.parse(String(init.body))).not.toHaveProperty('conferenceData');
  });
});
