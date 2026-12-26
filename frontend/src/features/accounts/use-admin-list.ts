import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSession } from '../../shared/http/use-session';
import { HttpFailure } from '../../shared/http/client';

/** Keeps the last successful data for the same query while a refresh is pending or fails. */
export function useAdminList<T, Meta = unknown>(path: string | null) {
  const { client } = useSession();
  const [attempt, setAttempt] = useState(0);
  // A return to the same path starts a new request while retaining any matching data.
  const request = useMemo(() => ({ client, path, attempt }), [client, path, attempt]);
  const [result, setResult] = useState<{
    request: typeof request;
    data?: T;
    meta?: Meta;
    error?: string;
    requestId?: string;
    status?: number;
  }>();
  useEffect(() => {
    if (request.path === null) return;
    let active = true;
    void request.client
      .request<T>(request.path)
      .then(({ data, meta }) => {
        if (active) setResult({ request, data, meta: meta as Meta | undefined });
      })
      .catch((error: unknown) => {
        if (active)
          setResult((previous) => ({
            request,
            data:
              previous?.request.path === request.path &&
              !(error instanceof HttpFailure && [401, 403].includes(error.status))
                ? previous.data
                : undefined,
            meta: previous?.request.path === request.path ? previous.meta : undefined,
            error: error instanceof Error ? error.message : 'Không thể tải dữ liệu.',
            requestId: error instanceof HttpFailure ? error.requestId : undefined,
            status: error instanceof HttpFailure ? error.status : undefined,
          }));
      });
    return () => {
      active = false;
    };
  }, [request]);
  const reload = useCallback(() => setAttempt((value) => value + 1), []);
  const loading = path !== null && result?.request !== request;
  const current = path !== null && result?.request === request ? result : undefined;
  return {
    data: result?.request.path === path ? result.data : undefined,
    meta: result?.request.path === path ? result.meta : undefined,
    error: current?.error,
    requestId: current?.requestId,
    status: current?.status,
    reload,
    loading,
  };
}
