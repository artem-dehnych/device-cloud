import { connectWithRetry } from './connect-with-retry.js';

describe('connectWithRetry', () => {
  it('keeps trying until the connection opens, without throwing', async () => {
    let attempts = 0;
    const failures: string[] = [];
    const open = async () => {
      attempts += 1;
      if (attempts < 3) {
        throw new Error(`refused ${attempts}`);
      }
    };

    const connected = await connectWithRetry(open, {
      delayMs: 1,
      onFailure: (error) => failures.push(error.message),
    });

    expect(connected).toBe(true);
    expect(attempts).toBe(3);
    expect(failures).toEqual(['refused 1', 'refused 2']);
  });

  it('stops retrying when aborted and reports that it never connected', async () => {
    const controller = new AbortController();
    let attempts = 0;
    const open = async () => {
      attempts += 1;
      if (attempts === 2) {
        controller.abort();
      }
      throw new Error('refused');
    };

    const connected = await connectWithRetry(open, { delayMs: 1, signal: controller.signal });

    expect(connected).toBe(false);
    expect(attempts).toBe(2);
  });
});
