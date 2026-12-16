'use client';

import * as Comlink from 'comlink';
import { useEffect, useState } from 'react';

export type JobOutcome<T> =
  | { status: 'ok'; value: T }
  | { status: 'error'; error: unknown }
  | { status: 'cancelled' };

export type WorkerClient<TApi> = {
  api: TApi;
  /** Release the proxy and stop the worker. Must be safe to call once. */
  terminate: () => void;
};

export type CreateWorkerClient<TApi> = () => WorkerClient<TApi>;

type ActiveJob = {
  cancelled: boolean;
  finish: () => void;
};

/**
 * Owns one worker client at a time and makes sure superseding a running job
 * stops it: the worker is terminated (there is no way to abort a running
 * Comlink call otherwise), its proxy is released, and a fresh worker is
 * created lazily for the next job. Settled jobs keep their worker warm.
 */
export class WorkerJobController<TApi> {
  private client: WorkerClient<TApi> | null = null;
  private active: ActiveJob | null = null;

  constructor(private readonly createClient: CreateWorkerClient<TApi>) {}

  private ensureClient(): WorkerClient<TApi> {
    if (!this.client) this.client = this.createClient();
    return this.client;
  }

  private dropClient(): void {
    const client = this.client;
    this.client = null;
    if (!client) return;
    try {
      client.terminate();
    } catch {
      // The worker may already be gone; nothing else to release.
    }
  }

  /** Stop the in-flight job (if any) and dispose its worker. */
  cancel(): void {
    const active = this.active;
    this.active = null;
    if (active) {
      active.cancelled = true;
      active.finish();
    }
    this.dropClient();
  }

  /**
   * Run a job with a dedicated worker. Any still-running job is cancelled
   * first. The returned promise always resolves (never rejects) so a
   * terminated worker cannot produce an unhandled rejection.
   */
  run<T>(job: (api: TApi) => Promise<T>): Promise<JobOutcome<T>> {
    if (this.active) this.cancel();

    let client: WorkerClient<TApi>;
    try {
      client = this.ensureClient();
    } catch (error) {
      this.dropClient();
      return Promise.resolve({ status: 'error', error });
    }

    let resolveCancelled: () => void = () => undefined;
    const cancelledPromise = new Promise<JobOutcome<T>>((resolve) => {
      resolveCancelled = () => resolve({ status: 'cancelled' });
    });
    const entry: ActiveJob = {
      cancelled: false,
      finish: () => {
        entry.cancelled = true;
        resolveCancelled();
      },
    };
    this.active = entry;

    let pending: Promise<T>;
    try {
      pending = Promise.resolve(job(client.api));
    } catch (error) {
      if (this.active === entry) this.active = null;
      return Promise.resolve({ status: 'error', error });
    }

    const settled = pending.then(
      (value): JobOutcome<T> => {
        if (entry.cancelled || this.active !== entry) return { status: 'cancelled' };
        this.active = null;
        return { status: 'ok', value };
      },
      (error): JobOutcome<T> => {
        if (entry.cancelled || this.active !== entry) return { status: 'cancelled' };
        this.active = null;
        return { status: 'error', error };
      },
    );

    return Promise.race([settled, cancelledPromise]);
  }
}

/** Wrap a Web Worker with Comlink and release both cleanly on terminate. */
export function comlinkWorkerClient<TApi>(worker: Worker): WorkerClient<TApi> {
  const api = Comlink.wrap<TApi>(worker) as TApi;
  return {
    api,
    terminate: () => {
      try {
        const release = (api as unknown as Record<symbol, (() => unknown) | undefined>)[Comlink.releaseProxy];
        if (typeof release === 'function') void release();
      } catch {
        // Proxy already released.
      }
      worker.terminate();
    },
  };
}

/**
 * React binding for {@link WorkerJobController}. The worker is created lazily
 * on the first job and terminated on unmount or when a newer job supersedes
 * a running one. `createClient` is only used when a worker is first needed, so
 * callers can pass a module-level or inline worker factory.
 */
export function useWorkerJob<TApi>(createClient: CreateWorkerClient<TApi>): WorkerJobController<TApi> {
  const [controller] = useState(() => new WorkerJobController<TApi>(createClient));

  useEffect(() => {
    return () => controller.cancel();
  }, [controller]);

  return controller;
}
