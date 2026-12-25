import { QueryClient, useMutation, useQuery, type UseQueryOptions } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';

export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the bunk server. Check your connection and try again.');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    // Signed out elsewhere, or a password change is now required: let the shell react.
    if (res.status === 401 || data?.code === 'PASSWORD_CHANGE_REQUIRED') queryClient.invalidateQueries({ queryKey: ['/auth/me'] });
    throw new ApiError(res.status, data?.message ?? `The server answered with an error (${res.status}).`, data?.code);
  }
  return data as T;
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T = unknown>(path: string, body: unknown = {}) => request<T>('POST', path, body),
  put: <T = unknown>(path: string, body: unknown) => request<T>('PUT', path, body),
  patch: <T = unknown>(path: string, body: unknown) => request<T>('PATCH', path, body),
  delete: <T = unknown>(path: string) => request<T>('DELETE', path),
};

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      retry: (count, err) => count < 2 && !(err instanceof ApiError && err.status >= 400 && err.status < 500),
    },
  },
});

/** The API path is the cache key. */
export const useApi = <T>(path: string | null, options: Partial<UseQueryOptions<T, ApiError>> = {}) =>
  useQuery<T, ApiError>({ queryKey: [path], queryFn: () => api.get<T>(path!), enabled: path !== null, ...options });

/**
 * A change to the server. Every open screen refetches afterwards: one bill moves
 * stock, cash, credit and reports, and the data is small.
 */
export function useAction<V = void, T = unknown>(fn: (input: V) => Promise<T>, options: { done?: string | ((result: T) => string); onDone?: (result: T, input: V) => void; quiet?: boolean } = {}) {
  return useMutation<T, ApiError, V>({
    mutationFn: fn,
    onSuccess: async (result, input) => {
      if (options.done) toast.success(typeof options.done === 'function' ? options.done(result) : options.done);
      options.onDone?.(result, input);
      await queryClient.invalidateQueries();
    },
    onError: (err) => { if (!options.quiet) toast.error(err.message); },
  });
}
