// shortcut: 인스턴스 메모리라 서버리스 인스턴스마다 따로 세고 재시작하면 비워진다, 실제로 남용이 보이면 외부 저장소(예: Redis)로 옮긴다.
const windows = new Map<string, { count: number; resetAt: number }>();
const MAX_KEYS = 5_000;

/** 고정 구간 횟수 제한. 허용하면 true. */
export function allow(
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now()
): boolean {
  const current = windows.get(key);

  if (!current || current.resetAt <= now) {
    // 키가 끝없이 쌓이지 않게, 많아지면 끝난 구간을 지운다.
    if (windows.size >= MAX_KEYS) {
      for (const [stale, value] of windows) {
        if (value.resetAt <= now) windows.delete(stale);
      }

      // 끝난 구간이 없어 그대로면 모두 비운다: 제한이 잠깐 풀려도 메모리가 끝없이 늘지는 않는다.
      if (windows.size >= MAX_KEYS) windows.clear();
    }

    windows.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }

  current.count += 1;
  return current.count <= limit;
}

/** 프록시(Vercel)가 붙여 주는 접속 주소. 없으면 모두 한 묶음으로 센다. */
export function clientKey(headers: Headers): string {
  return headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
}

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** 모델을 부르는 요청: 한 주소에서 1분에 8번, 하루 150번까지. */
export function allowChat(headers: Headers, now = Date.now()): boolean {
  const key = clientKey(headers);

  return (
    allow(`chat:m:${key}`, 8, MINUTE, now) &&
    allow(`chat:d:${key}`, 150, DAY, now)
  );
}

/** 모델 없이 한 편 뽑기: 한 주소에서 1분에 20번, 하루 300번까지. 뽑을 때마다 유튜브 조회 한도를 1 쓴다. */
export function allowPick(headers: Headers, now = Date.now()): boolean {
  const key = clientKey(headers);

  return (
    allow(`pick:m:${key}`, 20, MINUTE, now) &&
    allow(`pick:d:${key}`, 300, DAY, now)
  );
}

/** 예전 답변의 영상 조회: 한 주소에서 1분에 30번까지. */
export function allowVideos(headers: Headers, now = Date.now()): boolean {
  return allow(`videos:${clientKey(headers)}`, 30, MINUTE, now);
}
