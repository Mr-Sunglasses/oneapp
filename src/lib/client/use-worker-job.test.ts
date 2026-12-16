import { describe, expect, it, vi } from 'vitest';
import { WorkerJobController, type WorkerClient } from './use-worker-job';

type Deferred<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
};

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function fakeClient<T>(api: T) {
  const terminate = vi.fn();
  const client: WorkerClient<T> = { api, terminate };
  return { client, terminate };
}

describe('WorkerJobController', () => {
  it('creates the worker lazily, only when a job runs', async () => {
    const created = vi.fn();
    const controller = new WorkerJobController(() => {
      created();
      return fakeClient({ work: async () => 'ok' }).client;
    });
    expect(created).not.toHaveBeenCalled();
    await expect(controller.run((api) => api.work())).resolves.toEqual({ status: 'ok', value: 'ok' });
    expect(created).toHaveBeenCalledTimes(1);
  });

  it('reuses the worker for sequential jobs once the first has settled', async () => {
    const created = vi.fn();
    const terminate = vi.fn();
    const controller = new WorkerJobController(() => {
      created();
      return { api: { work: async (value: string) => value }, terminate };
    });
    await expect(controller.run((api) => api.work('one'))).resolves.toEqual({ status: 'ok', value: 'one' });
    await expect(controller.run((api) => api.work('two'))).resolves.toEqual({ status: 'ok', value: 'two' });
    expect(created).toHaveBeenCalledTimes(1);
    expect(terminate).not.toHaveBeenCalled();
  });

  it('cancels a running job, terminates the worker and recreates it on supersede', async () => {
    const gate = deferred<string>();
    const created = vi.fn();
    const terminate = vi.fn();
    const controller = new WorkerJobController(() => {
      created();
      const id = created.mock.calls.length;
      return {
        api: { work: () => (id === 1 ? gate.promise : Promise.resolve('new')) },
        terminate,
      };
    });

    const first = controller.run((api) => api.work());
    const second = controller.run((api) => api.work());

    await expect(first).resolves.toEqual({ status: 'cancelled' });
    await expect(second).resolves.toEqual({ status: 'ok', value: 'new' });
    expect(created).toHaveBeenCalledTimes(2);
    expect(terminate).toHaveBeenCalledTimes(1);

    // A late settlement from the superseded worker must not win.
    gate.resolve('stale');
    await Promise.resolve();
  });

  it('reports the active job cancelled immediately when run supersedes it', async () => {
    const firstGate = deferred<string>();
    const secondGate = deferred<string>();
    let call = 0;
    const controller = new WorkerJobController(() => {
      call += 1;
      const gate = call === 1 ? firstGate : secondGate;
      return fakeClient({ work: () => gate.promise }).client;
    });

    const first = controller.run((api) => api.work());
    const second = controller.run((api) => api.work());
    await expect(first).resolves.toEqual({ status: 'cancelled' });
    secondGate.resolve('done');
    await expect(second).resolves.toEqual({ status: 'ok', value: 'done' });
  });

  it('cancel() stops the in-flight job and terminates the worker; the next run starts fresh', async () => {
    const gate = deferred<string>();
    const terminations = vi.fn();
    let created = 0;
    const controller = new WorkerJobController(() => {
      created += 1;
      const current = created;
      const fake = fakeClient({ work: () => (current === 1 ? gate.promise : Promise.resolve('fresh')) });
      return { ...fake.client, terminate: () => { terminations(); fake.terminate(); } };
    });

    const pending = controller.run((api) => api.work());
    controller.cancel();
    await expect(pending).resolves.toEqual({ status: 'cancelled' });
    expect(terminations).toHaveBeenCalledTimes(1);

    await expect(controller.run((api) => api.work())).resolves.toEqual({ status: 'ok', value: 'fresh' });
    expect(created).toBe(2);
    gate.resolve('late');
  });

  it('turns worker rejections into an error outcome without leaving a job active', async () => {
    const controller = new WorkerJobController(() =>
      fakeClient({ work: () => Promise.reject(new Error('boom')) }).client,
    );
    const outcome = await controller.run((api) => api.work());
    expect(outcome.status).toBe('error');
    if (outcome.status === 'error') {
      expect((outcome.error as Error).message).toBe('boom');
    }
  });

  it('ignores cancelled jobs that reject after termination', async () => {
    const gate = deferred<string>();
    const controller = new WorkerJobController(() => fakeClient({ work: () => gate.promise }).client);
    const pending = controller.run((api) => api.work());
    controller.cancel();
    await expect(pending).resolves.toEqual({ status: 'cancelled' });
    gate.reject(new Error('worker terminated'));
    await Promise.resolve();
  });

  it('returns an error outcome when the worker cannot be created', async () => {
    const controller = new WorkerJobController(() => {
      throw new Error('no worker');
    });
    const outcome = await controller.run(async () => 'never');
    expect(outcome.status).toBe('error');
    if (outcome.status === 'error') {
      expect((outcome.error as Error).message).toBe('no worker');
    }
  });
});
