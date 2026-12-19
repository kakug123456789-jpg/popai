import { describe, expect, it } from 'vitest';
import { computeFloatingBounds, computeFullBounds } from '../src/main/window/assistantWindow';
import { WINDOW_LIMITS } from '../src/shared/constants/defaults';

describe('computeFloatingBounds', () => {
  const workArea1080p = { x: 0, y: 0, width: 1920, height: 1040 };

  it('sizes window proportionally within min/max limits', () => {
    const bounds = computeFloatingBounds(workArea1080p, { x: 500, y: 300 }, 0.23, 0.56);
    expect(bounds.width).toBeGreaterThanOrEqual(WINDOW_LIMITS.MIN_WIDTH);
    expect(bounds.width).toBeLessThanOrEqual(WINDOW_LIMITS.MAX_WIDTH);
    expect(bounds.height).toBeGreaterThanOrEqual(WINDOW_LIMITS.MIN_HEIGHT);
    expect(bounds.height).toBeLessThanOrEqual(WINDOW_LIMITS.MAX_HEIGHT);
  });

  it('clamps to bottom-right screen boundary when cursor is near corner', () => {
    const bounds = computeFloatingBounds(workArea1080p, { x: 1910, y: 1030 }, 0.23, 0.56);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(
      workArea1080p.width - WINDOW_LIMITS.SCREEN_EDGE_MARGIN
    );
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(
      workArea1080p.height - WINDOW_LIMITS.SCREEN_EDGE_MARGIN
    );
  });

  it('clamps properly on secondary monitors with negative coordinates', () => {
    const leftMonitor = { x: -1920, y: 0, width: 1920, height: 1080 };
    const bounds = computeFloatingBounds(leftMonitor, { x: -1915, y: 5 }, 0.2, 0.45);
    expect(bounds.x).toBeGreaterThanOrEqual(leftMonitor.x + WINDOW_LIMITS.SCREEN_EDGE_MARGIN);
    expect(bounds.y).toBeGreaterThanOrEqual(leftMonitor.y + WINDOW_LIMITS.SCREEN_EDGE_MARGIN);
  });

  it('enforces minimum dimensions on very small screens', () => {
    const tiny = { x: 0, y: 0, width: 1024, height: 768 };
    const bounds = computeFloatingBounds(tiny, { x: 100, y: 100 }, 0.1, 0.1);
    expect(bounds.width).toBe(WINDOW_LIMITS.MIN_WIDTH);
    expect(bounds.height).toBe(WINDOW_LIMITS.MIN_HEIGHT);
  });

  it('centers full ChatGPT-like workspace window cleanly within workArea', () => {
    const full = computeFullBounds(workArea1080p);
    expect(full.width).toBeGreaterThanOrEqual(860);
    expect(full.width).toBeLessThanOrEqual(1220);
    expect(full.x).toBeGreaterThan(0);
    expect(full.y).toBeGreaterThan(0);
  });
});
