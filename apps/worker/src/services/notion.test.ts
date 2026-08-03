import { describe, expect, test, vi } from 'vitest';
import { NotionClient } from './notion.js';

describe('NotionClient', () => {
  test('adds missing booking columns and creates a booking row', async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            properties: {
              氏名: { type: 'title' },
              予約日時: { type: 'date' },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: 'source-1' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: 'page-1', url: 'https://notion.so/page-1' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

    const client = new NotionClient('secret-token', 'source-1', request);
    const result = await client.createBooking({
      bookingId: 'booking-1',
      customerName: '山田太郎',
      lineUserId: 'U123',
      menuName: '個別相談',
      staffName: 'よしー',
      startsAt: '2026-08-10T01:00:00.000Z',
      endsAt: '2026-08-10T02:00:00.000Z',
      customerNote: 'SNS集客について相談したい',
      googleMeetUrl: 'https://meet.google.com/abc-defg-hij',
    });

    expect(result).toEqual({ pageId: 'page-1', url: 'https://notion.so/page-1' });
    expect(request).toHaveBeenCalledTimes(3);

    const schemaRequest = request.mock.calls[1][1];
    const schemaBody = JSON.parse(String(schemaRequest?.body));
    expect(schemaBody.properties).not.toHaveProperty('予約日時');
    expect(schemaBody.properties).toHaveProperty('Google Meet');

    const createRequest = request.mock.calls[2][1];
    const createBody = JSON.parse(String(createRequest?.body));
    expect(createBody.parent).toEqual({ data_source_id: 'source-1' });
    expect(createBody.properties.氏名.title[0].text.content).toBe('山田太郎');
    expect(createBody.properties['Google Meet'].url).toBe('https://meet.google.com/abc-defg-hij');
    expect(createRequest?.headers).toMatchObject({
      Authorization: 'Bearer secret-token',
      'Notion-Version': '2026-03-11',
    });
  });
});
