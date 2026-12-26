import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { HttpFailure, type HttpClient } from '../../shared/http/client';
import { readPage, type ListResult, type ListIntent } from './public-api';
import type { PublicCollection } from './public-model';

export function usePublicRead<K extends PublicCollection>(
  client: HttpClient,
  intent: ListIntent<K>,
  replacePage: (page: number) => void,
) {
  const scope = JSON.stringify([
    intent.collection,
    intent.seasonId,
    { ...intent.query, page: undefined },
  ]);
  const fetchPage = useEffectEvent((signal: AbortSignal, basis?: string) =>
    readPage(client, intent, intent.query.page, signal, basis),
  );
  const page = intent.query.page;
  const reset = useEffectEvent(() => replacePage(1));
  const [generation, bump] = useState(0);
  const [state, setState] = useState<{
    key: string;
    response?: ListResult<K>;
    error?: HttpFailure;
    changed: boolean;
  }>();
  const key = JSON.stringify([scope, page, generation]);
  const token = useRef<{ scope: string; basis: string } | undefined>(undefined);
  const restart = useRef<string | undefined>(undefined);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const basis = token.current?.scope === scope ? token.current.basis : undefined;
    if (!basis) token.current = undefined;
    if (page > 1 && !basis) {
      reset();
      return;
    }

    const changed = restart.current === scope;
    restart.current = undefined;
    setState({ key, changed });
    void fetchPage(signal, basis)
      .then((response) => {
        if (signal.aborted) return;
        token.current = { scope, basis: response.meta.readBasis };
        setState({ key, response, changed });
      })
      .catch((error: HttpFailure) => {
        if (signal.aborted) return;
        if (error.status === 404 || error.status === 409) token.current = undefined;
        if (error.code === 'BASIS_CHANGED' && basis) {
          restart.current = scope;
          if (page !== 1) reset();
          else bump((n) => n + 1);
          return;
        }
        setState({ key, error, changed });
      });
    return () => controller.abort();
  }, [client, scope, page, key]);
  const current = state?.key === key ? state : undefined;
  return {
    response: current?.response,
    error: current?.error,
    changed: current?.changed,
    loading: !current?.response && !current?.error,
    retry: () => {
      token.current = undefined;
      bump((n) => n + 1);
    },
  };
}
