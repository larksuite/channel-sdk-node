import { startKeepalive } from '../keepalive';

function watch(forceReconnect: () => Promise<void>, onUnrecoverable = vi.fn()) {
  return startKeepalive({
    domain: 'https://example.invalid',
    getConnectionStatus: () => ({ state: 'reconnecting', reconnectAttempts: 1 }),
    forceReconnect,
    onUnrecoverable,
    logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn(), trace: vi.fn() },
  });
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('does not reconnect if stopped during the third HTTP probe', async () => {
  let finish!: () => void;
  const probe = vi.fn().mockResolvedValue({ status: 200 });
  vi.stubGlobal('fetch', probe);
  const reconnect = vi.fn().mockResolvedValue(undefined);
  const handle = watch(reconnect);
  await vi.advanceTimersByTimeAsync(30_000);
  probe.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = () => resolve({ status: 200 });
      }),
  );
  await vi.advanceTimersByTimeAsync(15_000);
  expect(probe).toHaveBeenCalledTimes(3);
  handle.stop();
  finish();
  await vi.advanceTimersByTimeAsync(30_000);
  expect(reconnect).not.toHaveBeenCalled();
  expect(probe).toHaveBeenCalledTimes(3);
});

it.each([true, false])('reports reconnect failure only while active (stop=%s)', async (stop) => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: 200 }));
  let fail!: (error: Error) => void;
  const reconnect = vi.fn(
    () =>
      new Promise<void>((_, reject) => {
        fail = reject;
      }),
  );
  const onUnrecoverable = vi.fn();
  const handle = watch(reconnect, onUnrecoverable);
  await vi.advanceTimersByTimeAsync(45_000);
  expect(reconnect).toHaveBeenCalledTimes(1);
  if (stop) handle.stop();
  fail(new Error('reconnect failed'));
  await vi.advanceTimersByTimeAsync(0);
  expect(onUnrecoverable).toHaveBeenCalledTimes(stop ? 0 : 1);
  handle.stop();
});
