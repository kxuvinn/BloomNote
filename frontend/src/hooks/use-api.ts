import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { ApiError } from '@/api';

/**
 * 화면에서 API를 부를 때 쓰는 도우미.
 *   const { data, loading, error, reload } = useApi(() => getFlowers());
 * - loading: 불러오는 중이면 true
 * - error: 실패했을 때 사용자에게 보여줄 문장
 * - reload: 다시 불러오기 (당겨서 새로고침, 다시 시도 버튼 등)
 */
export function useApi<T>(fetcher: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const load = useCallback(fetcher, deps);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await load());
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '알 수 없는 오류가 났어요.');
    } finally {
      setLoading(false);
    }
  }, [load]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { data, loading, error, reload };
}

/**
 * 탭 화면처럼 계속 살아있는 화면에서, 다른 화면 갔다가 돌아올 때마다 다시 불러오기.
 *   useReloadOnFocus(records.reload);
 * (처음 열릴 때는 useApi가 이미 불러오므로 건너뜀)
 */
export function useReloadOnFocus(reload: () => void) {
  const first = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (first.current) {
        first.current = false;
        return;
      }
      reload();
    }, [reload]),
  );
}
