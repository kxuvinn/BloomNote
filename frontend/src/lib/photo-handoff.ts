/**
 * 찍은 사진을 다음 화면으로 넘길 때 쓰는 임시 보관함 (앱 메모리)
 *
 * 사진 주소를 화면 이동 파라미터(router.push params)로 넘기면 안 된다.
 * Expo Go의 사진 경로에는 "%2540anonymous%252F…"처럼 % 문자가 들어 있는데,
 * Expo Router가 파라미터를 URL처럼 한 번 더 풀어서 경로가 바뀌어 버린다
 * → 결과 화면에서 사진이 안 보이고, 서버로 보낼 파일도 못 읽는다("서버에 연결할 수 없어요").
 *
 *   const id = keepPhoto(photo.uri);               // 보내는 화면
 *   router.push({ pathname: '/x', params: { photo: id } });
 *   const uri = takePhoto(id);                     // 받는 화면 (없으면 undefined)
 *
 * 앱을 새로 불러오면 비워진다 → 받는 화면은 "사진을 다시 찍어 주세요"로 처리한다.
 */
const MAX_KEPT = 10;
const photos = new Map<string, string>();
let seq = 0;

/** 사진 주소를 보관하고, 파라미터로 넘길 짧은 번호를 돌려준다 */
export function keepPhoto(uri: string): string {
  const id = `p${Date.now().toString(36)}${(seq++).toString(36)}`;
  photos.set(id, uri);
  // 오래된 것부터 정리 (뒤로 가기로 다시 볼 수 있게 바로 지우지는 않는다)
  while (photos.size > MAX_KEPT) photos.delete(photos.keys().next().value as string);
  return id;
}

/** 보관한 사진 주소 (번호가 없거나 앱을 새로 불러와 비워졌으면 undefined) */
export function takePhoto(id: string | string[] | undefined): string | undefined {
  return typeof id === 'string' ? photos.get(id) : undefined;
}
