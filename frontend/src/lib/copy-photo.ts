import { Directory, File, Paths } from 'expo-file-system';

/** 앱 전용 사진 폴더에 남겨 둘 최대 장수 (오래된 것부터 지운다) */
const MAX_FILES = 10;

/**
 * 카메라·갤러리가 준 임시 사진을 앱 전용 폴더(cache/recognize)로 복사해 그 주소를 돌려준다.
 *
 * 카메라가 준 임시 파일은 인식 결과 → 기록하기로 넘어가는 사이에 사라질 수 있다
 * (기록 화면에서 사진 칸이 1/5인데 비어 있고, 저장하면 "사진 일부를 올리지 못했어요").
 * 앱이 직접 만든 사본은 다른 기능이 건드리지 않아서 끝까지 같은 파일을 쓸 수 있다.
 * 복사에 실패하면 원래 주소를 그대로 쓴다.
 */
export async function copyPhotoToApp(uri: string): Promise<string> {
  try {
    const dir = new Directory(Paths.cache, 'recognize');
    if (!dir.exists) dir.create({ intermediates: true });
    cleanUp(dir);
    const ext = uri.split(/[?#]/)[0].split('.').pop()?.toLowerCase();
    const name = `${Date.now()}.${ext && /^(jpe?g|png|heic|webp)$/.test(ext) ? ext : 'jpg'}`;
    const copy = new File(dir, name);
    await new File(uri).copy(copy);
    return copy.uri;
  } catch {
    return uri;
  }
}

/** 오래된 사본 정리 (이름이 만든 시각이라 이름순 = 오래된 순) */
function cleanUp(dir: Directory) {
  try {
    const files = dir
      .list()
      .filter((f): f is File => f instanceof File)
      .sort((a, b) => a.name.localeCompare(b.name));
    for (const f of files.slice(0, Math.max(0, files.length - (MAX_FILES - 1)))) f.delete();
  } catch {
    // 정리는 실패해도 괜찮다 (캐시 폴더라 OS가 알아서 비우기도 한다)
  }
}
