import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { aggregateVisitorAnalytics } from '@/lib/visitor-analytics';
import { deviceWhere } from '@/lib/visitor-analytics-query';
import { classifyVisitorBot } from '@/lib/visitor-bot';
import { countsAsHumanVisitor } from '@/lib/visitor-monitor-human';
import { buildVisitRecord, hktRangeStartUtc } from '@/lib/visitor-log';

describe('houseasy internal visitor exclusion', () => {
  it('treats Python-urllib stored as human as non-human for monitor counts', () => {
    assert.equal(classifyVisitorBot('Python-urllib/3.13'), 'scraper');
    assert.equal(
      countsAsHumanVisitor({
        userAgent: 'Python-urllib/3.13',
        isBot: false,
        botKind: null,
      }),
      false,
    );
  });

  it('keeps already-marked scraper rows out of human counts', () => {
    assert.equal(
      countsAsHumanVisitor({
        userAgent: 'curl/8.14.1',
        isBot: true,
        botKind: 'scraper',
      }),
      false,
    );
  });

  it('counts a normal Chrome visitor as human', () => {
    const ua =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
    assert.equal(classifyVisitorBot(ua), null);
    assert.equal(countsAsHumanVisitor({ userAgent: ua, isBot: false, botKind: null }), true);
  });

  it('stamps Houseasy-Internal on ingest when flagged', () => {
    const record = buildVisitRecord({
      app: 'search',
      path: '/',
      userAgent: 'Mozilla/5.0 (Macintosh)',
      houseasyInternalVisit: true,
    });
    assert.ok(record);
    assert.match(record!.userAgent || '', /Houseasy-Internal\/1/);
    assert.equal(record!.botKind, 'scraper');
  });
});

describe('visitor analytics SQL filters', () => {
  it('deviceWhere mobile matches phone and tablet hints', () => {
    const clause = deviceWhere('mobile');
    assert.ok(clause?.OR);
    assert.equal(clause?.OR?.length, 2);
  });

  it('deviceWhere desktop includes unknown hints', () => {
    const clause = deviceWhere('desktop');
    assert.ok(clause?.OR?.some((part) => 'deviceHint' in part && part.deviceHint === null));
  });

  it('deviceWhere all is undefined', () => {
    assert.equal(deviceWhere('all'), undefined);
  });
});

describe('visitor analytics totals vs daily trend', () => {
  it('daily trend sums match summary cards for HKT today', () => {
    const rangeStart = hktRangeStartUtc(1);
    const rows = [
      {
        id: 'a',
        visitedAt: new Date(rangeStart.getTime() + 60_000),
        app: 'search',
        path: '/',
        referrer: null,
        deviceHint: 'Desktop · Chrome',
        isBot: false,
        botKind: null,
        utmSource: null,
        utmMedium: null,
        utmCampaign: null,
        visitSessionId: 's1',
        entryChannel: 'direct',
        entrySourceLabel: '直接到訪',
        continuesVisit: false,
        ipHash: 'hash-a',
        userAgent:
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      },
      {
        id: 'b',
        visitedAt: new Date(rangeStart.getTime() + 120_000),
        app: 'search',
        path: '/listings',
        referrer: null,
        deviceHint: 'Desktop · Chrome',
        isBot: false,
        botKind: null,
        utmSource: null,
        utmMedium: null,
        utmCampaign: null,
        visitSessionId: 's1',
        entryChannel: 'direct',
        entrySourceLabel: '直接到訪',
        continuesVisit: true,
        ipHash: 'hash-a',
        userAgent:
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      },
    ];

    const analytics = aggregateVisitorAnalytics(rows, 1, 'all', 'all', rangeStart, new Set());
    const trendViews = analytics.dailyTrend.reduce((sum, d) => sum + d.views, 0);
    const trendUnique = analytics.dailyTrend.reduce((sum, d) => sum + d.uniqueVisitors, 0);

    assert.equal(analytics.totals.views, trendViews);
    assert.equal(analytics.totals.uniqueVisitors, trendUnique);
  });

  it('returning visitors are zero when no ipHash existed before range start', () => {
    const rangeStart = hktRangeStartUtc(7);
    const rows = [
      {
        id: 'a',
        visitedAt: new Date(rangeStart.getTime() + 60_000),
        app: 'search',
        path: '/',
        referrer: null,
        deviceHint: 'Desktop · Chrome',
        isBot: false,
        botKind: null,
        utmSource: null,
        utmMedium: null,
        utmCampaign: null,
        visitSessionId: 's1',
        entryChannel: 'direct',
        entrySourceLabel: '直接到訪',
        continuesVisit: false,
        ipHash: 'hash-a',
        userAgent:
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      },
    ];

    const analytics = aggregateVisitorAnalytics(rows, 7, 'all', 'all', rangeStart, new Set());
    assert.equal(analytics.totals.returningVisitors, 0);
    assert.equal(analytics.totals.newVisitors, 1);
  });
});