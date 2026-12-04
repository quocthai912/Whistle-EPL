import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSession } from '../../shared/http/use-session';
import { HttpFailure } from '../../shared/http/client';

/** Keeps the last successful data for the same query while a refresh is pending or fails. */
export function useAdminList<T, Meta = unknown>(path: string) {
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
  const loading = result?.request !== request;
  return {
    data: result?.request.path === path ? result.data : undefined,
    meta: result?.request.path === path ? result.meta : undefined,
    error: loading ? undefined : result?.error,
    requestId: loading ? undefined : result?.requestId,
    status: loading ? undefined : result?.status,
    reload,
    loading,
  };
}
